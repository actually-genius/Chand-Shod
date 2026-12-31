import crypto from 'node:crypto';
import type {
  ApiKeyPermissions,
  ApiKeyRecord,
  ApiKeyUpdatePatch,
  BackupBundle,
  PasswordRecord,
  PublicApiKey,
  StorageAdapter,
} from '../types';

export const SESSION_COOKIE_NAME = 'chandshod_session';
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export interface IssuedApiKey extends ApiKeyPermissions {
  id: string;
  name: string;
  prefix: string;
  rawKey: string;
  status: 'active';
  createdAt: string;
}

export interface CreateApiKeyOptions {
  rateLimitPerMinute?: number | null;
  expiresAt?: string | null;
  allowStream?: boolean;
  allowArbitrage?: boolean;
  note?: string | null;
}

export class AuthService {
  private readonly storage: StorageAdapter;
  private passwordRecord: PasswordRecord | null = null;
  private readonly signingSecret: string;

  constructor(storage: StorageAdapter) {
    this.storage = storage;
    this.signingSecret =
      process.env.AUTH_SECRET?.trim() ||
      crypto
        .createHash('sha256')
        .update(`chandshod:${process.env.ADMIN_PASSWORD || 'admin'}:${process.env.VERCEL_PROJECT_ID || 'local'}`)
        .digest('hex');
  }

  async init(): Promise<void> {
    const existing = await this.storage.getPassword();
    if (existing?.hash && existing?.salt) {
      this.passwordRecord = existing;
      return;
    }

    const envPassword = process.env.ADMIN_PASSWORD?.trim();
    const initialPassword = envPassword || 'admin';
    const isDefault = !envPassword || envPassword === 'admin';
    const { salt, hash } = this.hashPassword(initialPassword);

    const record: PasswordRecord = {
      hash,
      salt,
      algorithm: 'scrypt',
      isDefault,
      updatedAt: new Date().toISOString(),
    };
    await this.storage.setPassword(record);
    this.passwordRecord = record;
  }

  async reloadPassword(): Promise<void> {
    const existing = await this.storage.getPassword();
    if (existing?.hash && existing?.salt) {
      this.passwordRecord = existing;
    }
  }

  hashPassword(password: string, salt?: string): { salt: string; hash: string } {
    const saltHex = salt || crypto.randomBytes(16).toString('hex');
    const hashBuffer = crypto.scryptSync(password, saltHex, 64);
    return {
      salt: saltHex,
      hash: hashBuffer.toString('hex'),
    };
  }

  sha256Hex(value: string): string {
    return crypto.createHash('sha256').update(value).digest('hex');
  }

  async verifyPassword(candidate: string): Promise<boolean> {
    if (!candidate || typeof candidate !== 'string') return false;
    await this.reloadPassword();
    if (!this.passwordRecord?.hash || !this.passwordRecord?.salt) return false;

    try {
      const candidateHash = crypto.scryptSync(candidate, this.passwordRecord.salt, 64);
      const storedHash = Buffer.from(this.passwordRecord.hash, 'hex');
      if (candidateHash.length !== storedHash.length) return false;
      return crypto.timingSafeEqual(candidateHash, storedHash);
    } catch {
      return false;
    }
  }

  async changePassword(currentPassword: string, newPassword: string): Promise<void> {
    const valid = await this.verifyPassword(currentPassword);
    if (!valid) {
      throw new Error('Current password is incorrect');
    }
    if (!newPassword || typeof newPassword !== 'string' || newPassword.trim().length < 6) {
      throw new Error('New password must be at least 6 characters long');
    }
    await this.setPasswordDirect(newPassword.trim());
  }

  async setPasswordDirect(newPassword: string): Promise<void> {
    if (!newPassword || newPassword.trim().length < 6) {
      throw new Error('Password must be at least 6 characters long');
    }
    const trimmed = newPassword.trim();
    const { salt, hash } = this.hashPassword(trimmed);
    const record: PasswordRecord = {
      hash,
      salt,
      algorithm: 'scrypt',
      isDefault: trimmed === 'admin',
      updatedAt: new Date().toISOString(),
    };
    await this.storage.setPassword(record);
    this.passwordRecord = record;
  }

  isDefaultPassword(): boolean {
    return Boolean(this.passwordRecord?.isDefault);
  }

  // Stateless HMAC tokens allow Vercel zero-DB mode to keep sessions valid across cold starts.
  private signStatelessSession(expiresAt: number): string {
    const nonce = crypto.randomBytes(16).toString('hex');
    const payload = `sh2.${expiresAt}.${nonce}`;
    const sig = crypto.createHmac('sha256', this.signingSecret).update(payload).digest('hex');
    return `${payload}.${sig}`;
  }

  private verifyStatelessSession(token: string): boolean {
    const parts = token.split('.');
    if (parts.length !== 4 || parts[0] !== 'sh2') return false;
    const expiresAt = Number.parseInt(parts[1], 10);
    if (!Number.isFinite(expiresAt) || Date.now() > expiresAt) return false;

    const payload = `${parts[0]}.${parts[1]}.${parts[2]}`;
    const expected = crypto.createHmac('sha256', this.signingSecret).update(payload).digest('hex');
    const a = Buffer.from(parts[3], 'hex');
    const b = Buffer.from(expected, 'hex');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  async createSession(): Promise<string> {
    const now = Date.now();
    const expiresAt = now + SESSION_TTL_MS;

    if (!this.storage.meta.persistent) {
      return this.signStatelessSession(expiresAt);
    }

    const token = crypto.randomBytes(32).toString('hex');
    const tokenHash = this.sha256Hex(token);
    await this.storage.createSession({ tokenHash, createdAt: now, expiresAt });
    void this.storage.pruneExpiredSessions(now).catch(() => {});
    return token;
  }

  async isValidSession(token: string | null | undefined): Promise<boolean> {
    if (!token || typeof token !== 'string') return false;
    if (token.startsWith('sh2.')) {
      return this.verifyStatelessSession(token);
    }

    const tokenHash = this.sha256Hex(token);
    const session = await this.storage.getSession(tokenHash);
    if (!session) return false;
    if (Date.now() > session.expiresAt) {
      await this.storage.deleteSession(tokenHash);
      return false;
    }
    return true;
  }

  async destroySession(token: string | null | undefined): Promise<void> {
    if (!token || token.startsWith('sh2.')) return;
    await this.storage.deleteSession(this.sha256Hex(token));
  }

  private getEnvApiKeys(): string[] {
    if (!process.env.API_KEYS) return [];
    return process.env.API_KEYS.split(',')
      .map((k) => k.trim())
      .filter(Boolean);
  }

  async generateApiKey(name: string, opts: CreateApiKeyOptions = {}): Promise<IssuedApiKey> {
    const cleanName = (name && String(name).trim()) || 'Unnamed Key';
    const rawKey = `csk_${crypto.randomBytes(24).toString('hex')}`;
    const keyHash = this.sha256Hex(rawKey);
    const prefix = `${rawKey.slice(0, 8)}...${rawKey.slice(-4)}`;
    const id = `key_${crypto.randomBytes(8).toString('hex')}`;
    const createdAt = new Date().toISOString();

    let rateLimitPerMinute: number | null = null;
    if (opts.rateLimitPerMinute !== undefined && opts.rateLimitPerMinute !== null) {
      const parsed = Number(opts.rateLimitPerMinute);
      if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100000) {
        throw new Error('rateLimitPerMinute must be 0 (unlimited) or between 1 and 100000');
      }
      rateLimitPerMinute = Math.floor(parsed);
    }

    let expiresAt: string | null = null;
    if (opts.expiresAt) {
      const parsedDate = new Date(opts.expiresAt);
      if (Number.isNaN(parsedDate.getTime())) {
        throw new Error('expiresAt must be a valid ISO timestamp');
      }
      expiresAt = parsedDate.toISOString();
    }

    const record: ApiKeyRecord = {
      id,
      name: cleanName,
      prefix,
      keyHash,
      status: 'active',
      createdAt,
      revokedAt: null,
      lastUsedAt: null,
      useCount: 0,
      rateLimitPerMinute,
      expiresAt,
      allowStream: opts.allowStream !== false,
      allowArbitrage: opts.allowArbitrage !== false,
      note: opts.note ? String(opts.note).trim().slice(0, 240) : null,
    };

    await this.storage.createApiKey(record);

    return {
      id: record.id,
      name: record.name,
      prefix: record.prefix,
      rawKey,
      status: 'active',
      createdAt: record.createdAt,
      rateLimitPerMinute: record.rateLimitPerMinute,
      expiresAt: record.expiresAt,
      allowStream: record.allowStream,
      allowArbitrage: record.allowArbitrage,
      note: record.note,
    };
  }

  async updateApiKey(id: string, patch: ApiKeyUpdatePatch): Promise<PublicApiKey> {
    if (id.startsWith('env_')) {
      throw new Error('Environment API keys must be edited in your API_KEYS environment variable');
    }
    const cleanPatch: ApiKeyUpdatePatch = {};
    if (patch.name !== undefined) {
      const trimmed = String(patch.name).trim();
      if (!trimmed) throw new Error('API key name cannot be empty');
      cleanPatch.name = trimmed;
    }
    if (patch.rateLimitPerMinute !== undefined) {
      if (patch.rateLimitPerMinute === null) {
        cleanPatch.rateLimitPerMinute = null;
      } else {
        const parsed = Number(patch.rateLimitPerMinute);
        if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100000) {
          throw new Error('rateLimitPerMinute must be null, 0 (unlimited), or 1..100000');
        }
        cleanPatch.rateLimitPerMinute = Math.floor(parsed);
      }
    }
    if (patch.expiresAt !== undefined) {
      if (!patch.expiresAt) {
        cleanPatch.expiresAt = null;
      } else {
        const d = new Date(patch.expiresAt);
        if (Number.isNaN(d.getTime())) throw new Error('expiresAt must be a valid ISO timestamp');
        cleanPatch.expiresAt = d.toISOString();
      }
    }
    if (patch.allowStream !== undefined) cleanPatch.allowStream = Boolean(patch.allowStream);
    if (patch.allowArbitrage !== undefined) cleanPatch.allowArbitrage = Boolean(patch.allowArbitrage);
    if (patch.note !== undefined) cleanPatch.note = patch.note ? String(patch.note).trim().slice(0, 240) : null;

    const updated = await this.storage.updateApiKey(id, cleanPatch);
    if (!updated) throw new Error('API key not found');

    return {
      id: updated.id,
      name: updated.name,
      prefix: updated.prefix,
      status: updated.status,
      createdAt: updated.createdAt,
      revokedAt: updated.revokedAt ?? null,
      lastUsedAt: updated.lastUsedAt,
      useCount: updated.useCount || 0,
      rateLimitPerMinute: updated.rateLimitPerMinute ?? null,
      expiresAt: updated.expiresAt ?? null,
      allowStream: updated.allowStream !== false,
      allowArbitrage: updated.allowArbitrage !== false,
      note: updated.note ?? null,
      source: 'database',
    };
  }

  async listApiKeys(): Promise<PublicApiKey[]> {
    const dbKeys = await this.storage.listApiKeys();
    const mapped: PublicApiKey[] = dbKeys.map((k) => ({
      id: k.id,
      name: k.name,
      prefix: k.prefix,
      status: k.status,
      createdAt: k.createdAt,
      revokedAt: k.revokedAt ?? null,
      lastUsedAt: k.lastUsedAt,
      useCount: k.useCount || 0,
      rateLimitPerMinute: k.rateLimitPerMinute ?? null,
      expiresAt: k.expiresAt ?? null,
      allowStream: k.allowStream !== false,
      allowArbitrage: k.allowArbitrage !== false,
      note: k.note ?? null,
      source: 'database',
    }));

    const envKeys = this.getEnvApiKeys();
    envKeys.forEach((raw, idx) => {
      mapped.push({
        id: `env_${idx + 1}`,
        name: `Environment Key #${idx + 1}`,
        prefix: raw.length > 12 ? `${raw.slice(0, 8)}...${raw.slice(-4)}` : `${raw.slice(0, 4)}...`,
        status: 'active',
        createdAt: '',
        revokedAt: null,
        lastUsedAt: null,
        useCount: 0,
        rateLimitPerMinute: null,
        expiresAt: null,
        allowStream: true,
        allowArbitrage: true,
        note: null,
        source: 'env',
      });
    });

    return mapped;
  }

  async revokeApiKey(id: string): Promise<void> {
    if (id.startsWith('env_')) {
      throw new Error('Environment API keys must be edited in your API_KEYS environment variable');
    }
    const ok = await this.storage.revokeApiKey(id, new Date().toISOString());
    if (!ok) {
      throw new Error('API key not found');
    }
  }

  async deleteApiKey(id: string): Promise<void> {
    if (id.startsWith('env_')) {
      throw new Error('Environment API keys must be removed from your API_KEYS environment variable');
    }
    const ok = await this.storage.deleteApiKey(id);
    if (!ok) {
      throw new Error('API key not found');
    }
  }

  async verifyApiKey(
    candidateRawKey: string,
    waitUntil?: (promise: Promise<unknown>) => void,
  ): Promise<PublicApiKey | null> {
    if (!candidateRawKey || typeof candidateRawKey !== 'string') return null;
    const cleanKey = candidateRawKey.trim();
    if (!cleanKey.startsWith('csk_') && cleanKey.length < 16) return null;

    const candidateHash = this.sha256Hex(cleanKey);
    const candidateBuffer = Buffer.from(candidateHash, 'hex');

    const stored = await this.storage.getApiKeyByHash(candidateHash);
    if (stored && stored.status === 'active') {
      if (stored.expiresAt && Date.now() > new Date(stored.expiresAt).getTime()) {
        return null;
      }
      const storedBuffer = Buffer.from(stored.keyHash, 'hex');
      if (candidateBuffer.length === storedBuffer.length && crypto.timingSafeEqual(candidateBuffer, storedBuffer)) {
        const now = new Date().toISOString();
        const usageUpdate = this.storage.recordApiKeyUsage(stored.id, now).catch(() => {});
        if (waitUntil) {
          waitUntil(usageUpdate);
        } else {
          await usageUpdate;
        }
        return {
          id: stored.id,
          name: stored.name,
          prefix: stored.prefix,
          status: stored.status,
          createdAt: stored.createdAt,
          revokedAt: stored.revokedAt ?? null,
          lastUsedAt: now,
          useCount: (stored.useCount || 0) + 1,
          rateLimitPerMinute: stored.rateLimitPerMinute ?? null,
          expiresAt: stored.expiresAt ?? null,
          allowStream: stored.allowStream !== false,
          allowArbitrage: stored.allowArbitrage !== false,
          note: stored.note ?? null,
          source: 'database',
        };
      }
    }

    const envKeys = this.getEnvApiKeys();
    for (let i = 0; i < envKeys.length; i++) {
      const envKey = envKeys[i];
      const envBuffer = Buffer.from(this.sha256Hex(envKey), 'hex');
      if (candidateBuffer.length === envBuffer.length && crypto.timingSafeEqual(candidateBuffer, envBuffer)) {
        return {
          id: `env_${i + 1}`,
          name: `Environment Key #${i + 1}`,
          prefix: envKey.length > 12 ? `${envKey.slice(0, 8)}...${envKey.slice(-4)}` : `${envKey.slice(0, 4)}...`,
          status: 'active',
          createdAt: '',
          revokedAt: null,
          lastUsedAt: new Date().toISOString(),
          useCount: 0,
          rateLimitPerMinute: null,
          expiresAt: null,
          allowStream: true,
          allowArbitrage: true,
          note: null,
          source: 'env',
        };
      }
    }

    return null;
  }

  async exportBackup(): Promise<BackupBundle> {
    return this.storage.exportBackup();
  }

  async importBackup(bundle: unknown): Promise<{ importedKeys: number }> {
    if (!bundle || typeof bundle !== 'object') {
      throw new Error('Invalid backup payload');
    }
    const candidate = bundle as Partial<BackupBundle>;
    if (candidate.format !== 'chand-shod-backup' || (candidate.version !== 2 && candidate.version !== 3)) {
      throw new Error('Unsupported backup format. Expected chand-shod-backup version 2 or 3.');
    }
    const result = await this.storage.importBackup(candidate as BackupBundle);
    await this.reloadPassword();
    return result;
  }
}

export function parseCookieHeader(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;

  for (const part of cookieHeader.split(';')) {
    const eqIndex = part.indexOf('=');
    if (eqIndex === -1) continue;
    const key = part.slice(0, eqIndex).trim();
    const rawVal = part.slice(eqIndex + 1).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(rawVal);
    } catch {
      result[key] = rawVal;
    }
  }
  return result;
}

export function buildSessionCookieHeader(token: string, isSecure: boolean): string {
  const maxAgeSec = Math.floor(SESSION_TTL_MS / 1000);
  const securePart = isSecure ? '; Secure' : '';
  return `${SESSION_COOKIE_NAME}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}${securePart}`;
}

export function buildClearSessionCookieHeader(isSecure: boolean): string {
  const securePart = isSecure ? '; Secure' : '';
  return `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT${securePart}`;
}
