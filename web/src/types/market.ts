export type AssetCategory = 'fiat' | 'crypto' | 'gold' | 'coin';
export type AssetUnit = 'toman' | 'usd';
export type DisplayUnit = 'toman' | 'rial' | 'usd';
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
export type Lang = 'en' | 'fa';
export type Theme = 'dark' | 'light';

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

export interface MarketBundle {
  success: boolean;
  stale: boolean;
  unit: 'toman';
  updated_at_utc: string | null;
  updated_at_tehran: string | null;
  sourcesSummary: {
    total: number;
    enabled: number;
    healthy: number;
    degraded: number;
    down: number;
  };
  sources?: ProviderStatus[];
  count: number;
  rates: Record<string, ParsedRate>;
  bubbles: CoinBubbleInfo[];
  arbitrage: ArbitrageOpportunity[];
}

export interface HistoryPoint {
  time: number;
  open?: number;
  high?: number;
  low?: number;
  close: number;
}

export interface HistorySeries {
  success: boolean;
  symbol: string;
  range: HistoryRange;
  unit: AssetUnit;
  granularity?: HistoryGranularity;
  source: string | null;
  sourceId?: string | null;
  availableSources?: HistorySourceOption[];
  available: boolean;
  reason?: string;
  points: HistoryPoint[];
  cachedAtUtc: string;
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
  rateLimitPerMinute: number | null;
  expiresAt: string | null;
  allowStream: boolean;
  allowArbitrage: boolean;
  note?: string | null;
  source?: 'database' | 'env';
}

export interface AdminConfig {
  scrapeIntervalSeconds: number;
  autoScrape: boolean;
  tgjuUrl: string;
  timeoutSeconds: number;
  outlierThresholdPercent: number;
  enabledItems: Record<string, boolean>;
  enabledSources: Record<string, boolean>;
}

export interface CatalogItemWithState {
  code: string;
  name: string;
  nameEn: string;
  category: AssetCategory;
  unit: AssetUnit;
  enabled: boolean;
}

export interface LogEntry {
  id: string;
  timestamp: string;
  timeTehran: string;
  level: 'info' | 'success' | 'warn' | 'error';
  message: string;
}
