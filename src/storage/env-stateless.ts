import { buildDefaultConfig, normalizeConfig } from '../catalog/items';
import type {
  ApiKeyRecord,
  ApiKeyUpdatePatch,
  BackupBundle,
  PasswordRecord,
  RatesSnapshot,
  ScraperConfig,
  SessionRecord,
  StorageAdapter,
  StorageMeta,
} from '../types';

// Stateless adapter for zero-DB Vercel Free Tier deployments.
// Persistent mutations require connecting Upstash Redis (vercel install upstash) or using SQLite locally.
export class EnvStatelessStorageAdapter implements StorageAdapter {
  readonly meta: StorageMeta = {
    driver: 'env-stateless',
    persistent: false,
    writable: false,
    location: 'environment-variables',
  };

  private password: PasswordRecord | null = null;
  private config: ScraperConfig = buildDefaultConfig();
  private snapshot: RatesSnapshot | null = null;
  private readonly sessions = new Map<string, SessionRecord>();

  async init(): Promise<void> {
    this.config = buildDefaultConfig();
  }

  async close(): Promise<void> {}

  async getPassword(): Promise<PasswordRecord | null> {
    return this.password;
  }

  async setPassword(record: PasswordRecord): Promise<void> {
    // Allow bootstrap initialization during startup, reject runtime edits in stateless mode.
    if (this.password !== null) {
      throw new Error(
        'Cannot change password permanently in stateless env mode. Update ADMIN_PASSWORD in Vercel Environment Variables or connect Upstash Redis.',
      );
    }
    this.password = record;
  }

  async listApiKeys(): Promise<ApiKeyRecord[]> {
    return [];
  }

  async getApiKeyByHash(_keyHash: string): Promise<ApiKeyRecord | null> {
    return null;
  }

  async createApiKey(_record: ApiKeyRecord): Promise<void> {
    throw new Error(
      'Dynamic API key issuance requires persistent storage. Add keys to the API_KEYS environment variable or connect free Upstash Redis (vercel install upstash).',
    );
  }

  async updateApiKey(_id: string, _patch: ApiKeyUpdatePatch): Promise<ApiKeyRecord | null> {
    throw new Error('Cannot update API keys in stateless env mode. Connect Upstash Redis or SQLite.');
  }

  async revokeApiKey(_id: string, _revokedAt: string): Promise<boolean> {
    throw new Error('Cannot revoke keys in stateless env mode. Update API_KEYS or connect Upstash Redis.');
  }

  async deleteApiKey(_id: string): Promise<boolean> {
    throw new Error('Cannot delete keys in stateless env mode. Update API_KEYS or connect Upstash Redis.');
  }

  async recordApiKeyUsage(_id: string, _lastUsedAt: string): Promise<void> {}

  async createSession(record: SessionRecord): Promise<void> {
    this.sessions.set(record.tokenHash, record);
  }

  async getSession(tokenHash: string): Promise<SessionRecord | null> {
    return this.sessions.get(tokenHash) ?? null;
  }

  async deleteSession(tokenHash: string): Promise<void> {
    this.sessions.delete(tokenHash);
  }

  async pruneExpiredSessions(nowMs: number): Promise<void> {
    for (const [k, v] of this.sessions.entries()) {
      if (v.expiresAt <= nowMs) this.sessions.delete(k);
    }
  }

  async getConfig(): Promise<ScraperConfig | null> {
    return this.config;
  }

  async saveConfig(config: ScraperConfig): Promise<void> {
    this.config = normalizeConfig(config);
  }

  async getSnapshot(): Promise<RatesSnapshot | null> {
    return this.snapshot;
  }

  async saveSnapshot(snapshot: RatesSnapshot): Promise<void> {
    this.snapshot = snapshot;
  }

  async exportBackup(): Promise<BackupBundle> {
    return {
      format: 'chand-shod-backup',
      version: 3,
      exportedAt: new Date().toISOString(),
      password: this.password,
      apiKeys: [],
      config: this.config,
    };
  }

  async importBackup(_bundle: BackupBundle): Promise<{ importedKeys: number }> {
    throw new Error('Backup restore requires persistent storage (SQLite or Upstash Redis).');
  }
}
