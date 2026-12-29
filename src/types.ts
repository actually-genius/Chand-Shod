export type AssetCategory = 'fiat' | 'crypto' | 'gold' | 'coin';
export type AssetUnit = 'toman' | 'usd';
export type StorageDriverName = 'sqlite' | 'upstash' | 'env-stateless';
export type LogLevel = 'info' | 'success' | 'warn' | 'error';

export interface MasterItem {
  code: string;
  key: string;
  usdKey?: string;
  rowId?: string;
  name: string;
  nameEn: string;
  category: AssetCategory;
  subgroup?: string;
  unit: AssetUnit;
  defaultEnabled: boolean;
  description: string;
}

export interface MasterItemWithState extends MasterItem {
  enabled: boolean;
}

export interface ParsedRate {
  code: string;
  name: string;
  name_en: string;
  category: AssetCategory;
  subgroup: string | null;
  unit: AssetUnit;
  toman: number | null;
  rial: number | null;
  usd: number | null;
  change: number;
  change_percent: number;
  direction: string;
  high: number | null;
  low: number | null;
  market_time: string;
  market_time_fa: string;
  market_time_en: string;
}

export interface RatesSnapshot {
  fetched_at_utc: string | null;
  fetched_at_tehran: string | null;
  unit: 'toman';
  stale: boolean;
  count: number;
  rates: Record<string, ParsedRate>;
}

export interface ScraperConfig {
  scrapeIntervalSeconds: number;
  autoScrape: boolean;
  tgjuUrl: string;
  timeoutSeconds: number;
  enabledItems: Record<string, boolean>;
}

export interface PasswordRecord {
  hash: string;
  salt: string;
  algorithm: 'scrypt';
  isDefault: boolean;
  updatedAt: string;
}

export interface ApiKeyRecord {
  id: string;
  name: string;
  prefix: string;
  keyHash: string;
  status: 'active' | 'revoked';
  createdAt: string;
  revokedAt?: string | null;
  lastUsedAt: string | null;
  useCount: number;
}

export interface PublicApiKey {
  id: string;
  name: string;
  prefix: string;
  status: 'active' | 'revoked';
  createdAt: string;
  revokedAt?: string | null;
  lastUsedAt: string | null;
  useCount: number;
  source?: 'database' | 'env';
}

export interface SessionRecord {
  tokenHash: string;
  createdAt: number;
  expiresAt: number;
}

export interface LogEntry {
  id: string;
  timestamp: string;
  timeTehran: string;
  level: LogLevel;
  message: string;
  meta: unknown;
}

export interface BackupBundle {
  format: 'chand-shod-backup';
  version: 2;
  exportedAt: string;
  password: PasswordRecord | null;
  apiKeys: ApiKeyRecord[];
  config: ScraperConfig;
}

export interface StorageMeta {
  driver: StorageDriverName;
  persistent: boolean;
  writable: boolean;
  location: string;
}

export interface StorageAdapter {
  readonly meta: StorageMeta;
  init(): Promise<void>;
  close(): Promise<void>;

  getPassword(): Promise<PasswordRecord | null>;
  setPassword(record: PasswordRecord): Promise<void>;

  listApiKeys(): Promise<ApiKeyRecord[]>;
  getApiKeyByHash(keyHash: string): Promise<ApiKeyRecord | null>;
  createApiKey(record: ApiKeyRecord): Promise<void>;
  revokeApiKey(id: string, revokedAt: string): Promise<boolean>;
  deleteApiKey(id: string): Promise<boolean>;
  recordApiKeyUsage(id: string, lastUsedAt: string): Promise<void>;

  createSession(record: SessionRecord): Promise<void>;
  getSession(tokenHash: string): Promise<SessionRecord | null>;
  deleteSession(tokenHash: string): Promise<void>;
  pruneExpiredSessions(nowMs: number): Promise<void>;

  getConfig(): Promise<ScraperConfig | null>;
  saveConfig(config: ScraperConfig): Promise<void>;

  getSnapshot(): Promise<RatesSnapshot | null>;
  saveSnapshot(snapshot: RatesSnapshot): Promise<void>;

  exportBackup(): Promise<BackupBundle>;
  importBackup(bundle: BackupBundle): Promise<{ importedKeys: number }>;
}
