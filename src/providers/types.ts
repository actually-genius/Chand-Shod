import type { SourceCategory } from '../types';

export interface RawProviderQuote {
  code: string;
  toman?: number | null;
  buyToman?: number | null;
  sellToman?: number | null;
  usd?: number | null;
  changePercent?: number | null;
  highToman?: number | null;
  lowToman?: number | null;
}

export interface ProviderFetchContext {
  fetchImpl: typeof fetch;
  timeoutMs: number;
}

export interface PriceProvider {
  readonly id: string;
  readonly name: string;
  readonly nameFa: string;
  readonly category: SourceCategory;
  readonly websiteUrl: string;
  fetchQuotes(ctx: ProviderFetchContext): Promise<RawProviderQuote[]>;
}

export const DEFAULT_HEADERS: Record<string, string> = {
  'User-Agent':
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'application/json, text/plain, */*',
};

export async function fetchJsonSafe<T = unknown>(
  url: string,
  ctx: ProviderFetchContext,
  extraHeaders?: Record<string, string>,
): Promise<T> {
  const res = await ctx.fetchImpl(url, {
    method: 'GET',
    headers: { ...DEFAULT_HEADERS, ...extraHeaders },
    signal: AbortSignal.timeout(ctx.timeoutMs),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} ${res.statusText}`);
  }
  return (await res.json()) as T;
}

export function toPositiveNumber(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) && value > 0 ? value : null;
  }
  if (typeof value === 'string') {
    const cleaned = value.replace(/,/g, '').trim();
    if (!cleaned) return null;
    const n = Number.parseFloat(cleaned);
    return Number.isFinite(n) && n > 0 ? n : null;
  }
  return null;
}

export function rialToToman(rial: number | null): number | null {
  return rial !== null && rial > 0 ? Math.round(rial / 10) : null;
}

export const TRACKED_CRYPTO_CODES = new Set([
  'BTC',
  'ETH',
  'USDT',
  'SOL',
  'TRX',
  'TRON',
  'DOGE',
  'TON',
  'BNB',
  'XRP',
  'ADA',
  'LTC',
  'SHIB',
  'DOT',
  'AVAX',
  'LINK',
  'PAXG',
  'XAUT',
]);

export function mapCryptoAlias(symbol: string): string[] {
  const upper = symbol.trim().toUpperCase();
  if (upper === 'TRX' || upper === 'TRON') return ['TRX', 'TRON'];
  if (TRACKED_CRYPTO_CODES.has(upper)) return [upper];
  return [];
}
