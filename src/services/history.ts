import { MASTER_ITEMS_BY_CODE } from '../catalog/items';
import type { HistoryPoint, HistoryRange, HistorySeriesResponse, ParsedRate } from '../types';

interface CacheEntry {
  expiresAtMs: number;
  data: HistorySeriesResponse;
}

const TTL_BY_RANGE_MS: Record<HistoryRange, number> = {
  '24H': 2 * 60 * 1000,
  '7D': 10 * 60 * 1000,
  '30D': 25 * 60 * 1000,
  '1Y': 45 * 60 * 1000,
};

const RANGE_SECONDS: Record<HistoryRange, number> = {
  '24H': 24 * 3600,
  '7D': 7 * 24 * 3600,
  '30D': 30 * 24 * 3600,
  '1Y': 365 * 24 * 3600,
};

const COINGECKO_ID_MAP: Record<string, string> = {
  BTC: 'bitcoin',
  ETH: 'ethereum',
  USDT: 'tether',
  SOL: 'solana',
  TRX: 'tron',
  TRON: 'tron',
  DOGE: 'dogecoin',
  TON: 'the-open-network',
  BNB: 'binancecoin',
  XRP: 'ripple',
  ADA: 'cardano',
  LTC: 'litecoin',
  SHIB: 'shiba-inu',
  DOT: 'polkadot',
  AVAX: 'avalanche-2',
  LINK: 'chainlink',
  PAXG: 'pax-gold',
  XAUT: 'tether-gold',
};

const NOBITEX_UDF_MAP: Record<string, string> = {
  BTC: 'BTCIRT',
  ETH: 'ETHIRT',
  USDT: 'USDTIRT',
  SOL: 'SOLIRT',
  TRX: 'TRXIRT',
  TRON: 'TRXIRT',
  DOGE: 'DOGEIRT',
  TON: 'TONIRT',
  BNB: 'BNBIRT',
  XRP: 'XRPIRT',
  ADA: 'ADAIRT',
  LTC: 'LTCIRT',
  SHIB: 'SHIBIRT',
  DOT: 'DOTIRT',
  AVAX: 'AVAXIRT',
  LINK: 'LINKIRT',
  PAXG: 'PAXGIRT',
};

const DEFAULT_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'application/json, text/plain, */*',
};

export function parseHistoryRange(raw: string | undefined | null): HistoryRange {
  const upper = (raw || '7D').trim().toUpperCase();
  if (upper === '24H' || upper === '1D') return '24H';
  if (upper === '7D' || upper === '1W') return '7D';
  if (upper === '30D' || upper === '1M') return '30D';
  if (upper === '1Y' || upper === '365D') return '1Y';
  return '7D';
}

export class HistoryProxyService {
  private readonly fetchImpl: typeof fetch;
  private readonly cache = new Map<string, CacheEntry>();
  private readonly maxCacheEntries = 200;

  constructor(fetchImpl: typeof fetch = fetch) {
    this.fetchImpl = fetchImpl;
  }

  async getHistory(
    rawSymbol: string,
    rawRange: string | undefined,
    currentRates: Record<string, ParsedRate>,
  ): Promise<HistorySeriesResponse> {
    const symbol = rawSymbol.trim().toUpperCase();
    const range = parseHistoryRange(rawRange);
    const cacheKey = `${symbol}:${range}`;

    const cached = this.cache.get(cacheKey);
    if (cached && cached.expiresAtMs > Date.now()) {
      return cached.data;
    }

    const item = MASTER_ITEMS_BY_CODE.get(symbol);
    const unit = item?.unit ?? 'toman';
    const usdToman = currentRates.USD?.toman ?? currentRates.USDT?.toman ?? null;

    let points: HistoryPoint[] = [];
    let source: string | null = null;

    // 1. Nobitex TradingView UDF (real Toman OHLC candles for Iranian crypto & USDT)
    if (points.length === 0 && NOBITEX_UDF_MAP[symbol]) {
      const res = await this.fetchNobitexUdf(NOBITEX_UDF_MAP[symbol], range);
      if (res.length >= 2) {
        points = res;
        source = 'Nobitex UDF';
      }
    }

    // 2. TGJU historical summary table (real Toman/USD series for USD, EUR, Gold, Coins, Metals)
    if (points.length === 0 && item?.key) {
      const res = await this.fetchTgjuHistory(item.key, unit, range);
      if (res.length >= 2) {
        points = res;
        source = 'TGJU History';
      }
    }

    // 3. CoinGecko market_chart (USD spot scaled by current Tehran USD-Toman for crypto)
    if (points.length === 0 && COINGECKO_ID_MAP[symbol]) {
      const res = await this.fetchCoinGeckoHistory(COINGECKO_ID_MAP[symbol], unit, range, usdToman);
      if (res.length >= 2) {
        points = res;
        source = 'CoinGecko';
      }
    }

    // 4. Frankfurter ECB historical FX cross-rates (for global fiat pairs)
    if (points.length === 0 && item?.category === 'fiat' && symbol !== 'USD' && usdToman) {
      const res = await this.fetchFrankfurterHistory(symbol, range, usdToman);
      if (res.length >= 2) {
        points = res;
        source = 'Frankfurter ECB';
      }
    }

    const response: HistorySeriesResponse = {
      symbol,
      range,
      unit,
      source,
      available: points.length >= 2,
      reason:
        points.length >= 2
          ? undefined
          : `Upstream historical candles are currently unavailable for ${symbol} (${range}).`,
      points,
      cachedAtUtc: new Date().toISOString(),
    };

    this.putCache(cacheKey, response, TTL_BY_RANGE_MS[range]);
    return response;
  }

  private putCache(key: string, data: HistorySeriesResponse, ttlMs: number): void {
    if (this.cache.size >= this.maxCacheEntries) {
      const oldestKey = this.cache.keys().next().value;
      if (oldestKey) this.cache.delete(oldestKey);
    }
    this.cache.set(key, {
      data,
      expiresAtMs: Date.now() + (data.available ? ttlMs : 45 * 1000),
    });
  }

  private async fetchNobitexUdf(udfSymbol: string, range: HistoryRange): Promise<HistoryPoint[]> {
    try {
      const to = Math.floor(Date.now() / 1000);
      const from = to - RANGE_SECONDS[range];
      const resolution = range === '24H' ? '60' : range === '7D' ? '240' : 'D';
      const url = `https://apiv2.nobitex.ir/market/udf/history?symbol=${udfSymbol}&resolution=${resolution}&from=${from}&to=${to}`;
      const res = await this.fetchImpl(url, {
        headers: DEFAULT_HEADERS,
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) return [];
      const json = (await res.json()) as {
        s?: string;
        t?: number[];
        o?: number[];
        h?: number[];
        l?: number[];
        c?: number[];
      };
      if (json.s !== 'ok' || !Array.isArray(json.t) || !Array.isArray(json.c)) return [];

      const pts: HistoryPoint[] = [];
      for (let i = 0; i < json.t.length; i++) {
        const time = Number(json.t[i]);
        const closeRial = Number(json.c[i]);
        if (!Number.isFinite(time) || !Number.isFinite(closeRial) || closeRial <= 0) continue;
        // Nobitex UDF *IRT returns Rial values; divide by 10 to normalize to Toman.
        const openRial = Number(json.o?.[i]);
        const highRial = Number(json.h?.[i]);
        const lowRial = Number(json.l?.[i]);
        pts.push({
          time,
          open: Number.isFinite(openRial) && openRial > 0 ? Math.round(openRial / 10) : undefined,
          high: Number.isFinite(highRial) && highRial > 0 ? Math.round(highRial / 10) : undefined,
          low: Number.isFinite(lowRial) && lowRial > 0 ? Math.round(lowRial / 10) : undefined,
          close: Math.round(closeRial / 10),
        });
      }
      return this.dedupeSortPoints(pts);
    } catch {
      return [];
    }
  }

  private async fetchTgjuHistory(itemKey: string, unit: 'toman' | 'usd', range: HistoryRange): Promise<HistoryPoint[]> {
    try {
      const limit = range === '24H' ? 14 : range === '7D' ? 14 : range === '30D' ? 40 : 365;
      const url = `https://api.tgju.org/v1/market/indicator/summary-table-data/${encodeURIComponent(itemKey)}?length=${limit}`;
      const res = await this.fetchImpl(url, {
        headers: { ...DEFAULT_HEADERS, Referer: 'https://www.tgju.org/' },
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) return [];
      const json = (await res.json()) as { data?: Array<Array<string | number>> };
      if (!Array.isArray(json?.data)) return [];

      const parseNum = (v: string | number | undefined): number | null => {
        if (v === undefined || v === null) return null;
        const n = Number.parseFloat(String(v).replace(/<[^>]*>/g, '').replace(/,/g, '').trim());
        if (!Number.isFinite(n) || n <= 0) return null;
        return unit === 'usd' ? n : Math.round(n / 10);
      };

      const pts: HistoryPoint[] = [];
      for (const row of json.data) {
        if (!Array.isArray(row) || row.length < 7) continue;
        // TGJU summary table columns: [open, low, high, close, diff, diff%, gregorianDate, jalaliDate]
        const gregorian = String(row[6] || '').replace(/\//g, '-').trim();
        const tsMs = Date.parse(`${gregorian}T12:00:00Z`);
        const close = parseNum(row[3]);
        if (!Number.isFinite(tsMs) || !close) continue;
        pts.push({
          time: Math.floor(tsMs / 1000),
          open: parseNum(row[0]) ?? undefined,
          low: parseNum(row[1]) ?? undefined,
          high: parseNum(row[2]) ?? undefined,
          close,
        });
      }
      return this.dedupeSortPoints(pts);
    } catch {
      return [];
    }
  }

  private async fetchCoinGeckoHistory(
    coinId: string,
    unit: 'toman' | 'usd',
    range: HistoryRange,
    usdToman: number | null,
  ): Promise<HistoryPoint[]> {
    try {
      const days = range === '24H' ? '1' : range === '7D' ? '7' : range === '30D' ? '30' : '365';
      const url = `https://api.coingecko.com/api/v3/coins/${coinId}/market_chart?vs_currency=usd&days=${days}`;
      const res = await this.fetchImpl(url, {
        headers: DEFAULT_HEADERS,
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) return [];
      const json = (await res.json()) as { prices?: Array<[number, number]> };
      if (!Array.isArray(json?.prices)) return [];

      const scale = unit === 'usd' ? 1 : (usdToman ?? 0);
      if (scale <= 0) return [];

      const pts: HistoryPoint[] = [];
      for (const [ms, priceUsd] of json.prices) {
        if (!Number.isFinite(ms) || !Number.isFinite(priceUsd) || priceUsd <= 0) continue;
        const val = unit === 'usd' ? Number(priceUsd.toFixed(4)) : Math.round(priceUsd * scale);
        pts.push({ time: Math.floor(ms / 1000), close: val });
      }
      return this.dedupeSortPoints(pts);
    } catch {
      return [];
    }
  }

  private async fetchFrankfurterHistory(
    symbol: string,
    range: HistoryRange,
    usdToman: number,
  ): Promise<HistoryPoint[]> {
    try {
      const end = new Date();
      const daysBack = range === '24H' ? 7 : range === '7D' ? 10 : range === '30D' ? 35 : 365;
      const start = new Date(end.getTime() - daysBack * 86400 * 1000);
      const startStr = start.toISOString().slice(0, 10);
      const endStr = end.toISOString().slice(0, 10);
      const url = `https://api.frankfurter.dev/v1/${startStr}..${endStr}?base=USD&symbols=${encodeURIComponent(symbol)}`;
      const res = await this.fetchImpl(url, {
        headers: DEFAULT_HEADERS,
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) return [];
      const json = (await res.json()) as { rates?: Record<string, Record<string, number>> };
      if (!json?.rates) return [];

      const mult = symbol === 'JPY' || symbol === 'IQD' ? 100 : 1;
      const pts: HistoryPoint[] = [];
      for (const [dateStr, map] of Object.entries(json.rates)) {
        const perUsd = map?.[symbol];
        const tsMs = Date.parse(`${dateStr}T12:00:00Z`);
        if (!perUsd || perUsd <= 0 || !Number.isFinite(tsMs)) continue;
        const toman = Math.round((mult / perUsd) * usdToman);
        pts.push({ time: Math.floor(tsMs / 1000), close: toman });
      }
      return this.dedupeSortPoints(pts);
    } catch {
      return [];
    }
  }

  private dedupeSortPoints(points: HistoryPoint[]): HistoryPoint[] {
    const byTime = new Map<number, HistoryPoint>();
    for (const p of points) {
      byTime.set(p.time, p);
    }
    return Array.from(byTime.values()).sort((a, b) => a.time - b.time);
  }
}
