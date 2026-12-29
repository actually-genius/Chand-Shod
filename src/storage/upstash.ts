import { normalizeConfig } from '../catalog/items.ts';
import type {
  ApiKeyRecord,
  BackupBundle,
  PasswordRecord,
  RatesSnapshot,
  ScraperConfig,
  SessionRecord,
  StorageAdapter,
  StorageMeta,
} from '../types.ts';

const PREFIX = 'chandshod:v2';
const PASSWORD_KEY = `${PREFIX}:password`;
const CONFIG_KEY = `${PREFIX}:config`;
const SNAPSHOT_KEY = `${PREFIX}:snapshot`;
const API_KEYS_HASH = `${PREFIX}:api_keys`;
const API_KEY_HASH_INDEX = `${PREFIX}:api_key_hash_idx`;

export interface UpstashOptions {
  restUrl: string;
  restToken: string;
  fetchImpl?: typeof fetch;
}

export class UpstashRedisStorageAdapter implements StorageAdapter {
  readonly meta: StorageMeta;
  private readonly restUrl: string;
  private readonly restToken: string;
  private readonly fetchImpl: typeof fetch;

  constructor(options: UpstashOptions) {
    this.restUrl = options.restUrl.replace(/\/+$/, '');
    this.restToken = options.restToken;
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.meta = {
      driver: 'upstash',
      persistent: true,
      writable: true,
      location: new URL(this.restUrl).host,
    };
  }

  async init(): Promise<void> {
    await this.command(['PING']);
  }

  async close(): Promise<void> {
    // Stateless HTTP REST transport requires no teardown.
  }

  private async command<T = unknown>(args: (string | number)[]): Promise<T> {
    const res = await this.fetchImpl(this.restUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.restToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(args),
    });

    if (!res.ok) {
      const text = await res.text().catch(() => res.statusText);
      throw new Error(`Upstash REST error (${res.status}): ${text}`);
    }

    const payload = (await res.json()) as { result?: T; error?: string };
    if (payload.error) {
      throw new Error(`Upstash command failed: ${payload.error}`);
    }
    return payload.result as T;
  }

  async getPassword(): Promise<PasswordRecord | null> {
    const raw = await this.command<string | null>(['GET', PASSWORD_KEY]);
    return raw ? (JSON.parse(raw) as PasswordRecord) : null;
  }

  async setPassword(record: PasswordRecord): Promise<void> {
    await this.command(['SET', PASSWORD_KEY, JSON.stringify(record)]);
  }

  async listApiKeys(): Promise<ApiKeyRecord[]> {
    const raw = await this.command<Record<string, string> | string[] | null>(['HGETALL', API_KEYS_HASH]);
    if (!raw) return [];

    const records: ApiKeyRecord[] = [];
    if (Array.isArray(raw)) {
      for (let i = 0; i < raw.length; i += 2) {
        const val = raw[i + 1];
        if (val) records.push(JSON.parse(val) as ApiKeyRecord);
      }
    } else {
      for (const val of Object.values(raw)) {
        records.push(JSON.parse(val) as ApiKeyRecord);
      }
    }

    return records.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }

  async getApiKeyByHash(keyHash: string): Promise<ApiKeyRecord | null> {
    const id = await this.command<string | null>(['HGET', API_KEY_HASH_INDEX, keyHash]);
    if (!id) return null;
    const raw = await this.command<string | null>(['HGET', API_KEYS_HASH, id]);
    return raw ? (JSON.parse(raw) as ApiKeyRecord) : null;
  }

  async createApiKey(record: ApiKeyRecord): Promise<void> {
    await Promise.all([
      this.command(['HSET', API_KEYS_HASH, record.id, JSON.stringify(record)]),
      this.command(['HSET', API_KEY_HASH_INDEX, record.keyHash, record.id]),
    ]);
  }

  async revokeApiKey(id: string, revokedAt: string): Promise<boolean> {
    const raw = await this.command<string | null>(['HGET', API_KEYS_HASH, id]);
    if (!raw) return false;
    const record = JSON.parse(raw) as ApiKeyRecord;
    record.status = 'revoked';
    record.revokedAt = revokedAt;
    await this.command(['HSET', API_KEYS_HASH, id, JSON.stringify(record)]);
    return true;
  }

  async deleteApiKey(id: string): Promise<boolean> {
    const raw = await this.command<string | null>(['HGET', API_KEYS_HASH, id]);
    if (!raw) return false;
    const record = JSON.parse(raw) as ApiKeyRecord;
    await Promise.all([
      this.command(['HDEL', API_KEYS_HASH, id]),
      this.command(['HDEL', API_KEY_HASH_INDEX, record.keyHash]),
    ]);
    return true;
  }

  async recordApiKeyUsage(id: string, lastUsedAt: string): Promise<void> {
    const raw = await this.command<string | null>(['HGET', API_KEYS_HASH, id]);
    if (!raw) return;
    const record = JSON.parse(raw) as ApiKeyRecord;
    record.lastUsedAt = lastUsedAt;
    record.useCount = (record.useCount || 0) + 1;
    await this.command(['HSET', API_KEYS_HASH, id, JSON.stringify(record)]);
  }

  async createSession(record: SessionRecord): Promise<void> {
    const ttlSeconds = Math.max(60, Math.ceil((record.expiresAt - Date.now()) / 1000));
    await this.command(['SET', `${PREFIX}:session:${record.tokenHash}`, JSON.stringify(record), 'EX', ttlSeconds]);
  }

  async getSession(tokenHash: string): Promise<SessionRecord | null> {
    const raw = await this.command<string | null>(['GET', `${PREFIX}:session:${tokenHash}`]);
    return raw ? (JSON.parse(raw) as SessionRecord) : null;
  }

  async deleteSession(tokenHash: string): Promise<void> {
    await this.command(['DEL', `${PREFIX}:session:${tokenHash}`]);
  }

  async pruneExpiredSessions(_nowMs: number): Promise<void> {
    // Redis EX handles session expiration automatically.
  }

  async getConfig(): Promise<ScraperConfig | null> {
    const raw = await this.command<string | null>(['GET', CONFIG_KEY]);
    return raw ? normalizeConfig(JSON.parse(raw)) : null;
  }

  async saveConfig(config: ScraperConfig): Promise<void> {
    await this.command(['SET', CONFIG_KEY, JSON.stringify(config)]);
  }

  async getSnapshot(): Promise<RatesSnapshot | null> {
    const raw = await this.command<string | null>(['GET', SNAPSHOT_KEY]);
    return raw ? (JSON.parse(raw) as RatesSnapshot) : null;
  }

  async saveSnapshot(snapshot: RatesSnapshot): Promise<void> {
    await this.command(['SET', SNAPSHOT_KEY, JSON.stringify(snapshot)]);
  }

  async exportBackup(): Promise<BackupBundle> {
    const [password, apiKeys, config] = await Promise.all([
      this.getPassword(),
      this.listApiKeys(),
      this.getConfig(),
    ]);
    return {
      format: 'chand-shod-backup',
      version: 2,
      exportedAt: new Date().toISOString(),
      password,
      apiKeys,
      config: normalizeConfig(config),
    };
  }

  async importBackup(bundle: BackupBundle): Promise<{ importedKeys: number }> {
    if (bundle.password?.hash && bundle.password?.salt) {
      await this.setPassword(bundle.password);
    }
    if (bundle.config) {
      await this.saveConfig(normalizeConfig(bundle.config));
    }
    let importedKeys = 0;
    if (Array.isArray(bundle.apiKeys)) {
      for (const k of bundle.apiKeys) {
        if (!k?.id || !k?.keyHash) continue;
        await this.createApiKey({
          id: k.id,
          name: k.name || 'Imported Key',
          prefix: k.prefix || 'csk_...',
          keyHash: k.keyHash,
          status: k.status === 'revoked' ? 'revoked' : 'active',
          createdAt: k.createdAt || new Date().toISOString(),
          revokedAt: k.revokedAt ?? null,
          lastUsedAt: k.lastUsedAt ?? null,
          useCount: Number(k.useCount || 0),
        });
        importedKeys++;
      }
    }
    return { importedKeys };
  }
}
