export type AssetCategory = 'fiat' | 'crypto' | 'gold' | 'coin';
export type AssetUnit = 'toman' | 'usd';
export type StorageDriverName = 'sqlite' | 'upstash' | 'env-stateless';
export type LogLevel = 'info' | 'success' | 'warn' | 'error';

export type SourceCategory = 'crypto_exchange' | 'gold_platform' | 'iran_market' | 'global_api';
export type SourceHealthState = 'healthy' | 'degraded' | 'down' | 'disabled';
export type HistoryRange = '24H' | '7D' | '1M' | '6M' | '1Y' | 'ALL';
export type HistoryGranularity = 'intraday' | 'daily';

export interface HistorySourceOption {
  id: string;
  label: string;
  labelFa: string;
  granularity?: HistoryGranularity;
}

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

export interface SourceQuote {
  sourceId: string;
  sourceName: string;
  sourceNameFa: string;
  category: SourceCategory;
  toman: number | null;
  buyToman?: number | null;
  sellToman?: number | null;
  usd: number | null;
  deviationPercent: number;
  isOutlier: boolean;
  fetchedAtUtc: string;
  latencyMs: number;
}

export interface AssetConsensus {
  medianToman: number | null;
  minToman: number | null;
  maxToman: number | null;
  spreadPercent: number;
  activeSourcesCount: number;
  bestBuySource: { id: string; name: string; nameFa: string; toman: number } | null;
  bestSellSource: { id: string; name: string; nameFa: string; toman: number } | null;
  quotes: SourceQuote[];
}

export interface CoinBubbleInfo {
  code: string;
  name: string;
  nameEn: string;
  grossGrams: number;
  purity: number;
  pureGoldGrams: number;
  intrinsicToman: number;
  marketToman: number;
  bubbleToman: number;
  bubblePercent: number;
}

export interface ArbitrageOpportunity {
  code: string;
  name: string;
  nameEn: string;
  category: AssetCategory;
  medianToman: number;
  buySource: { id: string; name: string; nameFa: string; toman: number };
  sellSource: { id: string; name: string; nameFa: string; toman: number };
  spreadToman: number;
  spreadPercent: number;
  activeSourcesCount: number;
}

export interface ProviderStatus {
  id: string;
  name: string;
  nameFa: string;
  category: SourceCategory;
  websiteUrl: string;
  enabled: boolean;
  state: SourceHealthState;
  latencyMs: number | null;
  pairCount: number;
  lastSuccessAtUtc: string | null;
  lastError: string | null;
  consecutiveFailures: number;
  cooldownUntilUtc: string | null;
}

export interface HistoryPoint {
  time: number; // Unix timestamp in seconds
  open?: number;
  high?: number;
  low?: number;
  close: number;
}

export interface HistorySeriesResponse {
  symbol: string;
  range: HistoryRange;
  unit: AssetUnit;
  granularity?: HistoryGranularity;
  source: string | null;
  sourceId: string | null;
  availableSources: HistorySourceOption[];
  available: boolean;
  reason?: string;
  points: HistoryPoint[];
  cachedAtUtc: string;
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
  sources_count?: number;
  spread_percent?: number;
  min_toman?: number | null;
  max_toman?: number | null;
  consensus?: AssetConsensus;
}

export interface RatesSnapshot {
  fetched_at_utc: string | null;
  fetched_at_tehran: string | null;
  unit: 'toman';
  stale: boolean;
  count: number;
  rates: Record<string, ParsedRate>;
  sources?: ProviderStatus[];
  bubbles?: CoinBubbleInfo[];
  arbitrage?: ArbitrageOpportunity[];
}

export interface ScraperConfig {
  scrapeIntervalSeconds: number;
  autoScrape: boolean;
  tgjuUrl: string;
  timeoutSeconds: number;
  outlierThresholdPercent: number;
  enabledItems: Record<string, boolean>;
  enabledSources: Record<string, boolean>;
}

export interface PasswordRecord {
  hash: string;
  salt: string;
  algorithm: 'scrypt';
  isDefault: boolean;
  updatedAt: string;
}

export interface ApiKeyPermissions {
  rateLimitPerMinute: number | null;
  expiresAt: string | null;
  allowStream: boolean;
  allowArbitrage: boolean;
  note?: string | null;
}

export interface ApiKeyRecord extends ApiKeyPermissions {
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

export interface PublicApiKey extends ApiKeyPermissions {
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

export interface ApiKeyUpdatePatch {
  name?: string;
  rateLimitPerMinute?: number | null;
  expiresAt?: string | null;
  allowStream?: boolean;
  allowArbitrage?: boolean;
  note?: string | null;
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
  version: 2 | 3;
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
  updateApiKey(id: string, patch: ApiKeyUpdatePatch): Promise<ApiKeyRecord | null>;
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

  acquireLock?(key: string, ttlSeconds: number): Promise<boolean>;

  exportBackup(): Promise<BackupBundle>;
  importBackup(bundle: BackupBundle): Promise<{ importedKeys: number }>;
}
