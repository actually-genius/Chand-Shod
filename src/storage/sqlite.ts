import fs from 'node:fs';
import path from 'node:path';
import { Database } from 'bun:sqlite';
import { normalizeConfig } from '../catalog/items';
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
import { ensureWritableDir, resolveDataDir } from '../utils/paths';

interface ApiKeyRow {
  id: string;
  name: string;
  prefix: string;
  key_hash: string;
  status: 'active' | 'revoked';
  created_at: string;
  revoked_at: string | null;
  last_used_at: string | null;
  use_count: number;
  rate_limit_per_min: number | null;
  expires_at: string | null;
  allow_stream: number;
  allow_arbitrage: number;
  note: string | null;
}

function mapApiKeyRow(r: ApiKeyRow): ApiKeyRecord {
  return {
    id: r.id,
    name: r.name,
    prefix: r.prefix,
    keyHash: r.key_hash,
    status: r.status,
    createdAt: r.created_at,
    revokedAt: r.revoked_at,
    lastUsedAt: r.last_used_at,
    useCount: r.use_count,
    rateLimitPerMinute: r.rate_limit_per_min ?? null,
    expiresAt: r.expires_at ?? null,
    allowStream: r.allow_stream !== 0,
    allowArbitrage: r.allow_arbitrage !== 0,
    note: r.note ?? null,
  };
}

export class SqliteStorageAdapter implements StorageAdapter {
  readonly meta: StorageMeta;
  private readonly dataDir: string;
  private readonly dbPath: string;
  private db: Database | null = null;

  constructor(dataDirOverride?: string) {
    this.dataDir = resolveDataDir(dataDirOverride);
    this.dbPath = path.join(this.dataDir, 'chand-shod.db');
    this.meta = {
      driver: 'sqlite',
      persistent: true,
      writable: true,
      location: this.dbPath,
    };
  }

  private getDb(): Database {
    if (!this.db) {
      throw new Error('SqliteStorageAdapter has not been initialized');
    }
    return this.db;
  }

  async init(): Promise<void> {
    if (this.db) return;
    ensureWritableDir(this.dataDir);

    const db = new Database(this.dbPath, { create: true });
    // WAL + synchronous=FULL prevents corruption and key loss on hard OS reboots or power loss.
    db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = FULL;
      PRAGMA foreign_keys = ON;
      PRAGMA busy_timeout = 5000;

      CREATE TABLE IF NOT EXISTS kv_store (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS api_keys (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        prefix TEXT NOT NULL,
        key_hash TEXT NOT NULL UNIQUE,
        status TEXT NOT NULL CHECK(status IN ('active', 'revoked')),
        created_at TEXT NOT NULL,
        revoked_at TEXT,
        last_used_at TEXT,
        use_count INTEGER NOT NULL DEFAULT 0,
        rate_limit_per_min INTEGER,
        expires_at TEXT,
        allow_stream INTEGER NOT NULL DEFAULT 1,
        allow_arbitrage INTEGER NOT NULL DEFAULT 1,
        note TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_api_keys_hash ON api_keys(key_hash);

      CREATE TABLE IF NOT EXISTS sessions (
        token_hash TEXT PRIMARY KEY,
        created_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);
    `);

    this.db = db;
    this.ensureV3Columns();
    this.migrateLegacyJsonFiles();
  }

  // Upgrade existing v2 SQLite api_keys tables in place without losing keys.
  private ensureV3Columns(): void {
    const db = this.getDb();
    const cols = db.query<{ name: string }, []>('PRAGMA table_info(api_keys)').all();
    const existing = new Set(cols.map((c) => c.name));

    const additions: Array<[string, string]> = [
      ['rate_limit_per_min', 'ALTER TABLE api_keys ADD COLUMN rate_limit_per_min INTEGER'],
      ['expires_at', 'ALTER TABLE api_keys ADD COLUMN expires_at TEXT'],
      ['allow_stream', 'ALTER TABLE api_keys ADD COLUMN allow_stream INTEGER NOT NULL DEFAULT 1'],
      ['allow_arbitrage', 'ALTER TABLE api_keys ADD COLUMN allow_arbitrage INTEGER NOT NULL DEFAULT 1'],
      ['note', 'ALTER TABLE api_keys ADD COLUMN note TEXT'],
    ];

    for (const [col, sql] of additions) {
      if (!existing.has(col)) {
        db.exec(sql);
      }
    }
  }

  async close(): Promise<void> {
    if (this.db) {
      try {
        this.db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
      } catch {
        // Ignore checkpoint error on closing
      }
      this.db.close();
      this.db = null;
    }
  }

  private migrateLegacyJsonFiles(): void {
    const db = this.getDb();
    const migratedFlag = db.query<{ value: string }, [string]>('SELECT value FROM kv_store WHERE key = ?').get('legacy_v1_migrated');
    if (migratedFlag) return;

    const legacyAuthPath = path.join(this.dataDir, 'auth.json');
    const legacyConfigPath = path.join(this.dataDir, 'config.json');
    const legacyRatesPath = path.join(this.dataDir, 'latest-rates.json');

    const now = new Date().toISOString();
    const hasExistingKeys =
      (db.query<{ cnt: number }, []>('SELECT COUNT(*) AS cnt FROM api_keys').get()?.cnt ?? 0) > 0;
    const hasExistingPassword = Boolean(
      db.query<{ value: string }, [string]>('SELECT value FROM kv_store WHERE key = ?').get('auth_password'),
    );

    const runMigration = db.transaction(() => {
      if (!hasExistingPassword && !hasExistingKeys && fs.existsSync(legacyAuthPath)) {
        try {
          const raw = JSON.parse(fs.readFileSync(legacyAuthPath, 'utf-8'));
          if (raw?.password?.hash && raw?.password?.salt) {
            const pwd: PasswordRecord = {
              hash: String(raw.password.hash),
              salt: String(raw.password.salt),
              algorithm: 'scrypt',
              isDefault: Boolean(raw.password.isDefault),
              updatedAt: raw.password.updatedAt || now,
            };
            db.query('INSERT OR REPLACE INTO kv_store (key, value, updated_at) VALUES (?, ?, ?)').run(
              'auth_password',
              JSON.stringify(pwd),
              now,
            );
          }

          if (Array.isArray(raw?.apiKeys)) {
            const insertKey = db.query(`
              INSERT OR IGNORE INTO api_keys (id, name, prefix, key_hash, status, created_at, revoked_at, last_used_at, use_count, rate_limit_per_min, expires_at, allow_stream, allow_arbitrage, note)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `);
            for (const k of raw.apiKeys) {
              if (!k?.id || !k?.keyHash) continue;
              insertKey.run(
                String(k.id),
                String(k.name || 'Migrated Key'),
                String(k.prefix || 'csk_...'),
                String(k.keyHash),
                k.status === 'revoked' ? 'revoked' : 'active',
                String(k.createdAt || now),
                k.revokedAt ? String(k.revokedAt) : null,
                k.lastUsedAt ? String(k.lastUsedAt) : null,
                Number(k.useCount || 0),
                k.rateLimitPerMinute ?? null,
                k.expiresAt ?? null,
                k.allowStream === false ? 0 : 1,
                k.allowArbitrage === false ? 0 : 1,
                k.note ?? null,
              );
            }
          }
          this.safeBackupLegacyFile(legacyAuthPath);
        } catch (err) {
          console.error('[SqliteStorage] Legacy auth.json migration skipped:', (err as Error).message);
        }
      }

      const hasExistingConfig = Boolean(
        db.query<{ value: string }, [string]>('SELECT value FROM kv_store WHERE key = ?').get('scraper_config'),
      );
      if (!hasExistingConfig && fs.existsSync(legacyConfigPath)) {
        try {
          const raw = JSON.parse(fs.readFileSync(legacyConfigPath, 'utf-8'));
          const normalized = normalizeConfig(raw);
          db.query('INSERT OR REPLACE INTO kv_store (key, value, updated_at) VALUES (?, ?, ?)').run(
            'scraper_config',
            JSON.stringify(normalized),
            now,
          );
          this.safeBackupLegacyFile(legacyConfigPath);
        } catch (err) {
          console.error('[SqliteStorage] Legacy config.json migration skipped:', (err as Error).message);
        }
      }

      const hasExistingRates = Boolean(
        db.query<{ value: string }, [string]>('SELECT value FROM kv_store WHERE key = ?').get('rates_snapshot'),
      );
      if (!hasExistingRates && fs.existsSync(legacyRatesPath)) {
        try {
          const raw = JSON.parse(fs.readFileSync(legacyRatesPath, 'utf-8'));
          if (raw && typeof raw.rates === 'object') {
            db.query('INSERT OR REPLACE INTO kv_store (key, value, updated_at) VALUES (?, ?, ?)').run(
              'rates_snapshot',
              JSON.stringify(raw),
              now,
            );
          }
          this.safeBackupLegacyFile(legacyRatesPath);
        } catch {
          // Non-critical cache file
        }
      }

      db.query('INSERT OR REPLACE INTO kv_store (key, value, updated_at) VALUES (?, ?, ?)').run(
        'legacy_v1_migrated',
        '1',
        now,
      );
    });

    runMigration();
  }

  private safeBackupLegacyFile(filePath: string): void {
    try {
      const target = `${filePath}.migrated.bak`;
      if (!fs.existsSync(target)) {
        fs.renameSync(filePath, target);
      }
    } catch {
      // Keep original file in place if rename is blocked
    }
  }

  async getPassword(): Promise<PasswordRecord | null> {
    const row = this.getDb()
      .query<{ value: string }, [string]>('SELECT value FROM kv_store WHERE key = ?')
      .get('auth_password');
    return row ? (JSON.parse(row.value) as PasswordRecord) : null;
  }

  async setPassword(record: PasswordRecord): Promise<void> {
    this.getDb()
      .query('INSERT OR REPLACE INTO kv_store (key, value, updated_at) VALUES (?, ?, ?)')
      .run('auth_password', JSON.stringify(record), new Date().toISOString());
  }

  async listApiKeys(): Promise<ApiKeyRecord[]> {
    const rows = this.getDb()
      .query<ApiKeyRow, []>(
        'SELECT id, name, prefix, key_hash, status, created_at, revoked_at, last_used_at, use_count, rate_limit_per_min, expires_at, allow_stream, allow_arbitrage, note FROM api_keys ORDER BY created_at DESC',
      )
      .all();
    return rows.map(mapApiKeyRow);
  }

  async getApiKeyByHash(keyHash: string): Promise<ApiKeyRecord | null> {
    const row = this.getDb()
      .query<ApiKeyRow, [string]>(
        'SELECT id, name, prefix, key_hash, status, created_at, revoked_at, last_used_at, use_count, rate_limit_per_min, expires_at, allow_stream, allow_arbitrage, note FROM api_keys WHERE key_hash = ?',
      )
      .get(keyHash);
    return row ? mapApiKeyRow(row) : null;
  }

  async createApiKey(record: ApiKeyRecord): Promise<void> {
    this.getDb()
      .query(`
        INSERT INTO api_keys (id, name, prefix, key_hash, status, created_at, revoked_at, last_used_at, use_count, rate_limit_per_min, expires_at, allow_stream, allow_arbitrage, note)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        record.id,
        record.name,
        record.prefix,
        record.keyHash,
        record.status,
        record.createdAt,
        record.revokedAt ?? null,
        record.lastUsedAt ?? null,
        record.useCount ?? 0,
        record.rateLimitPerMinute ?? null,
        record.expiresAt ?? null,
        record.allowStream === false ? 0 : 1,
        record.allowArbitrage === false ? 0 : 1,
        record.note ?? null,
      );
  }

  async updateApiKey(id: string, patch: ApiKeyUpdatePatch): Promise<ApiKeyRecord | null> {
    const db = this.getDb();
    const existing = db
      .query<ApiKeyRow, [string]>(
        'SELECT id, name, prefix, key_hash, status, created_at, revoked_at, last_used_at, use_count, rate_limit_per_min, expires_at, allow_stream, allow_arbitrage, note FROM api_keys WHERE id = ?',
      )
      .get(id);
    if (!existing) return null;

    const nextName = patch.name !== undefined ? patch.name : existing.name;
    const nextRate = patch.rateLimitPerMinute !== undefined ? patch.rateLimitPerMinute : existing.rate_limit_per_min;
    const nextExpires = patch.expiresAt !== undefined ? patch.expiresAt : existing.expires_at;
    const nextStream = patch.allowStream !== undefined ? (patch.allowStream ? 1 : 0) : existing.allow_stream;
    const nextArbitrage =
      patch.allowArbitrage !== undefined ? (patch.allowArbitrage ? 1 : 0) : existing.allow_arbitrage;
    const nextNote = patch.note !== undefined ? patch.note : existing.note;

    db.query(`
      UPDATE api_keys
      SET name = ?, rate_limit_per_min = ?, expires_at = ?, allow_stream = ?, allow_arbitrage = ?, note = ?
      WHERE id = ?
    `).run(nextName, nextRate, nextExpires, nextStream, nextArbitrage, nextNote, id);

    const updated = db
      .query<ApiKeyRow, [string]>(
        'SELECT id, name, prefix, key_hash, status, created_at, revoked_at, last_used_at, use_count, rate_limit_per_min, expires_at, allow_stream, allow_arbitrage, note FROM api_keys WHERE id = ?',
      )
      .get(id);
    return updated ? mapApiKeyRow(updated) : null;
  }

  async revokeApiKey(id: string, revokedAt: string): Promise<boolean> {
    const result = this.getDb()
      .query("UPDATE api_keys SET status = 'revoked', revoked_at = ? WHERE id = ?")
      .run(revokedAt, id);
    return result.changes > 0;
  }

  async deleteApiKey(id: string): Promise<boolean> {
    const result = this.getDb().query('DELETE FROM api_keys WHERE id = ?').run(id);
    return result.changes > 0;
  }

  async recordApiKeyUsage(id: string, lastUsedAt: string): Promise<void> {
    this.getDb()
      .query('UPDATE api_keys SET last_used_at = ?, use_count = use_count + 1 WHERE id = ?')
      .run(lastUsedAt, id);
  }

  async createSession(record: SessionRecord): Promise<void> {
    this.getDb()
      .query('INSERT OR REPLACE INTO sessions (token_hash, created_at, expires_at) VALUES (?, ?, ?)')
      .run(record.tokenHash, record.createdAt, record.expiresAt);
  }

  async getSession(tokenHash: string): Promise<SessionRecord | null> {
    const row = this.getDb()
      .query<{ token_hash: string; created_at: number; expires_at: number }, [string]>(
        'SELECT token_hash, created_at, expires_at FROM sessions WHERE token_hash = ?',
      )
      .get(tokenHash);
    if (!row) return null;
    return {
      tokenHash: row.token_hash,
      createdAt: row.created_at,
      expiresAt: row.expires_at,
    };
  }

  async deleteSession(tokenHash: string): Promise<void> {
    this.getDb().query('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
  }

  async pruneExpiredSessions(nowMs: number): Promise<void> {
    this.getDb().query('DELETE FROM sessions WHERE expires_at <= ?').run(nowMs);
  }

  async getConfig(): Promise<ScraperConfig | null> {
    const row = this.getDb()
      .query<{ value: string }, [string]>('SELECT value FROM kv_store WHERE key = ?')
      .get('scraper_config');
    return row ? normalizeConfig(JSON.parse(row.value)) : null;
  }

  async saveConfig(config: ScraperConfig): Promise<void> {
    this.getDb()
      .query('INSERT OR REPLACE INTO kv_store (key, value, updated_at) VALUES (?, ?, ?)')
      .run('scraper_config', JSON.stringify(config), new Date().toISOString());
  }

  async getSnapshot(): Promise<RatesSnapshot | null> {
    const row = this.getDb()
      .query<{ value: string }, [string]>('SELECT value FROM kv_store WHERE key = ?')
      .get('rates_snapshot');
    return row ? (JSON.parse(row.value) as RatesSnapshot) : null;
  }

  async saveSnapshot(snapshot: RatesSnapshot): Promise<void> {
    this.getDb()
      .query('INSERT OR REPLACE INTO kv_store (key, value, updated_at) VALUES (?, ?, ?)')
      .run('rates_snapshot', JSON.stringify(snapshot), new Date().toISOString());
  }

  async exportBackup(): Promise<BackupBundle> {
    const [password, apiKeys, config] = await Promise.all([
      this.getPassword(),
      this.listApiKeys(),
      this.getConfig(),
    ]);
    return {
      format: 'chand-shod-backup',
      version: 3,
      exportedAt: new Date().toISOString(),
      password,
      apiKeys,
      config: normalizeConfig(config),
    };
  }

  async importBackup(bundle: BackupBundle): Promise<{ importedKeys: number }> {
    const db = this.getDb();
    const now = new Date().toISOString();
    let importedKeys = 0;

    const tx = db.transaction(() => {
      if (bundle.password?.hash && bundle.password?.salt) {
        db.query('INSERT OR REPLACE INTO kv_store (key, value, updated_at) VALUES (?, ?, ?)').run(
          'auth_password',
          JSON.stringify(bundle.password),
          now,
        );
      }

      if (bundle.config) {
        db.query('INSERT OR REPLACE INTO kv_store (key, value, updated_at) VALUES (?, ?, ?)').run(
          'scraper_config',
          JSON.stringify(normalizeConfig(bundle.config)),
          now,
        );
      }

      if (Array.isArray(bundle.apiKeys)) {
        const upsert = db.query(`
          INSERT INTO api_keys (id, name, prefix, key_hash, status, created_at, revoked_at, last_used_at, use_count, rate_limit_per_min, expires_at, allow_stream, allow_arbitrage, note)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(key_hash) DO UPDATE SET
            name = excluded.name,
            status = excluded.status,
            revoked_at = excluded.revoked_at,
            last_used_at = COALESCE(excluded.last_used_at, api_keys.last_used_at),
            use_count = MAX(api_keys.use_count, excluded.use_count),
            rate_limit_per_min = COALESCE(excluded.rate_limit_per_min, api_keys.rate_limit_per_min),
            expires_at = COALESCE(excluded.expires_at, api_keys.expires_at),
            allow_stream = excluded.allow_stream,
            allow_arbitrage = excluded.allow_arbitrage,
            note = COALESCE(excluded.note, api_keys.note)
        `);
        for (const k of bundle.apiKeys) {
          if (!k?.id || !k?.keyHash) continue;
          upsert.run(
            k.id,
            k.name || 'Imported Key',
            k.prefix || 'csk_...',
            k.keyHash,
            k.status === 'revoked' ? 'revoked' : 'active',
            k.createdAt || now,
            k.revokedAt ?? null,
            k.lastUsedAt ?? null,
            Number(k.useCount || 0),
            k.rateLimitPerMinute ?? null,
            k.expiresAt ?? null,
            k.allowStream === false ? 0 : 1,
            k.allowArbitrage === false ? 0 : 1,
            k.note ?? null,
          );
          importedKeys++;
        }
      }
    });

    tx();
    return { importedKeys };
  }
}
