import { getCache, metric } from '@vercel/functions';
import { MASTER_ITEMS_BY_CODE } from '../catalog/items';
import type {
  HistoryGranularity,
  HistoryPoint,
  HistoryRange,
  HistorySeriesResponse,
  HistorySourceOption,
  ParsedRate,
} from '../types';

interface SourceCacheEntry {
  expiresAtMs: number;
  points: HistoryPoint[];
  granularity: HistoryGranularity;
  cachedAtUtc: string;
}

const TTL_BY_RANGE_MS: Record<HistoryRange, number> = {
  '24H': 2 * 60 * 1000,
  '7D': 10 * 60 * 1000,
  '1M': 20 * 60 * 1000,
  '6M': 35 * 60 * 1000,
  '1Y': 45 * 60 * 1000,
  ALL: 60 * 60 * 1000,
};

const RANGE_SECONDS: Record<HistoryRange, number> = {
  '24H': 24 * 3600,
  '7D': 7 * 24 * 3600,
  '1M': 30 * 24 * 3600,
  '6M': 180 * 24 * 3600,
  '1Y': 365 * 24 * 3600,
  ALL: 5 * 365 * 24 * 3600,
};

// USDT is intentionally excluded from CoinGecko because multiplying a $1.00 global peg
// by today's static USD/Toman rate produces a misleading flat chart instead of Toman movement.
const COINGECKO_ID_MAP: Record<string, string> = {
  BTC: 'bitcoin',
  ETH: 'ethereum',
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

// Symbols confirmed working on Nobitex UDF (USDTIRT returns 403; TONIRT/SHIBIRT return 400).
const NOBITEX_UDF_MAP: Record<string, string> = {
  BTC: 'BTCIRT',
  ETH: 'ETHIRT',
  SOL: 'SOLIRT',
  TRX: 'TRXIRT',
  TRON: 'TRXIRT',
  DOGE: 'DOGEIRT',
  BNB: 'BNBIRT',
  XRP: 'XRPIRT',
  ADA: 'ADAIRT',
  LTC: 'LTCIRT',
  DOT: 'DOTIRT',
  AVAX: 'AVAXIRT',
  LINK: 'LINKIRT',
  PAXG: 'PAXGIRT',
};

const WALLEX_UDF_MAP: Record<string, string> = {
  USDT: 'USDTTMN',
  BTC: 'BTCTMN',
  ETH: 'ETHTMN',
  SOL: 'SOLTMN',
  TRX: 'TRXTMN',
  TRON: 'TRXTMN',
  DOGE: 'DOGETMN',
  BNB: 'BNBTMN',
  XRP: 'XRPTMN',
  ADA: 'ADATMN',
  LTC: 'LTCTMN',
  SHIB: 'SHIBTMN',
  DOT: 'DOTTMN',
  AVAX: 'AVAXTMN',
  LINK: 'LINKTMN',
};

const SOURCE_META: Record<string, HistorySourceOption> = {
  nobitex: { id: 'nobitex', label: 'Nobitex', labelFa: 'نوبیتکس', granularity: 'intraday' },
  wallex: { id: 'wallex', label: 'Wallex', labelFa: 'والکس', granularity: 'intraday' },
  tgju: { id: 'tgju', label: 'TGJU', labelFa: 'تی‌جی‌جو', granularity: 'daily' },
  coingecko: { id: 'coingecko', label: 'CoinGecko', labelFa: 'کوین‌گکو', granularity: 'intraday' },
  frankfurter: { id: 'frankfurter', label: 'Frankfurter ECB', labelFa: 'فرانکفورتر', granularity: 'daily' },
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
  if (upper === '1M' || upper === '30D') return '1M';
  if (upper === '6M' || upper === '180D') return '6M';
  if (upper === '1Y' || upper === '365D') return '1Y';
  if (upper === 'ALL' || upper === '2Y' || upper === '5Y' || upper === 'MAX') return 'ALL';
  return '7D';
}

export function normalizeHistorySourceId(raw: string | undefined | null): string {
  const cleaned = (raw || 'auto').trim().toLowerCase();
  if (!cleaned || cleaned === 'auto' || cleaned === 'all') return 'auto';
  if (cleaned in SOURCE_META) return cleaned;
  return 'auto';
}

function formatScaledToman(raw: number, divisor: number): number {
  const val = raw / divisor;
  return val < 100 ? Number(val.toFixed(4)) : Math.round(val);
}

function inferGranularity(points: HistoryPoint[], fallback: HistoryGranularity): HistoryGranularity {
  if (points.length < 2) return fallback;
  const diffs: number[] = [];
  for (let i = 1; i < points.length; i++) {
    const dt = points[i].time - points[i - 1].time;
    if (dt > 0) diffs.push(dt);
  }
  if (!diffs.length) return fallback;
  diffs.sort((a, b) => a - b);
  const medianStep = diffs[Math.floor(diffs.length / 2)];
  return medianStep >= 20 * 3600 ? 'daily' : 'intraday';
}

export function trimPointsToRange(
  points: HistoryPoint[],
  range: HistoryRange,
  granularity: HistoryGranularity,
): HistoryPoint[] {
  if (points.length <= 2 || range === 'ALL') return points;
  const latestTime = points[points.length - 1].time;

  let windowSeconds = RANGE_SECONDS[range];
  let toleranceSeconds = 6 * 3600;
  if (range === '24H') {
    if (granularity === 'daily') {
      // Daily-only sources have 1 close per trading day; show the most recent 7 calendar days.
      windowSeconds = 7 * 24 * 3600;
      toleranceSeconds = 6 * 3600;
    } else {
      toleranceSeconds = 3600;
    }
  }

  const cutoff = latestTime - windowSeconds - toleranceSeconds;
  const filtered = points.filter((p) => p.time >= cutoff);
  return filtered.length >= 2 ? filtered : points.slice(-2);
}

export function downsampleOhlcPoints(points: HistoryPoint[], maxPoints = 180): HistoryPoint[] {
  if (points.length <= maxPoints) return points;
  const bucketSize = Math.ceil(points.length / maxPoints);
  const result: HistoryPoint[] = [];

  for (let i = 0; i < points.length; i += bucketSize) {
    const slice = points.slice(i, i + bucketSize);
    if (!slice.length) continue;
    const first = slice[0];
    const last = slice[slice.length - 1];
    const hasOhlc = slice.some((p) => p.open !== undefined && p.high !== undefined && p.low !== undefined);

    if (!hasOhlc) {
      result.push({ time: last.time, close: last.close });
      continue;
    }

    let high = -Infinity;
    let low = Infinity;
    for (const p of slice) {
      const h = p.high ?? p.close;
      const l = p.low ?? p.close;
      if (h > high) high = h;
      if (l < low) low = l;
    }

    result.push({
      time: last.time,
      open: first.open ?? first.close,
      high: Number.isFinite(high) ? high : last.close,
      low: Number.isFinite(low) ? low : last.close,
      close: last.close,
    });
  }

  return result;
}

export class HistoryProxyService {
  private readonly fetchImpl: typeof fetch;
  private readonly sourceCache = new Map<string, SourceCacheEntry>();
  private readonly inflightRequests = new Map<string, Promise<SourceCacheEntry>>();
  private readonly maxCacheEntries = 400;
  private runtimeCache: ReturnType<typeof getCache> | null | undefined = undefined;

  constructor(fetchImpl: typeof fetch = fetch) {
    this.fetchImpl = fetchImpl;
  }

  private getRuntimeCache(): ReturnType<typeof getCache> | null {
    if (this.runtimeCache !== undefined) return this.runtimeCache;
    if (!process.env.VERCEL) {
      this.runtimeCache = null;
      return null;
    }
    try {
      this.runtimeCache = getCache({ namespace: 'chandshod-history' });
    } catch {
      this.runtimeCache = null;
    }
    return this.runtimeCache;
  }

  private getAvailableSourcesForSymbol(symbol: string, usdToman: number | null): HistorySourceOption[] {
    const item = MASTER_ITEMS_BY_CODE.get(symbol);
    const list: HistorySourceOption[] = [];
    if (NOBITEX_UDF_MAP[symbol]) list.push(SOURCE_META.nobitex);
    if (WALLEX_UDF_MAP[symbol]) list.push(SOURCE_META.wallex);
    if (item?.key) list.push(SOURCE_META.tgju);
    if (COINGECKO_ID_MAP[symbol]) list.push(SOURCE_META.coingecko);
    if (item?.category === 'fiat' && symbol !== 'USD' && usdToman) list.push(SOURCE_META.frankfurter);
    return list;
  }

  private buildAutoCandidateOrder(availableSources: HistorySourceOption[], range: HistoryRange): string[] {
    const ids = availableSources.map((s) => s.id);
    // Short/medium ranges prioritize true intraday sources ahead of daily-only feeds.
    const preferIntraday = range === '24H' || range === '7D' || range === '1M';
    if (!preferIntraday) return ids;
    const intraday = availableSources.filter((s) => s.granularity === 'intraday').map((s) => s.id);
    const daily = availableSources.filter((s) => s.granularity !== 'intraday').map((s) => s.id);
    return [...intraday, ...daily];
  }

  async getHistory(
    rawSymbol: string,
    rawRange: string | undefined,
    currentRates: Record<string, ParsedRate>,
    rawSource?: string,
  ): Promise<HistorySeriesResponse> {
    const symbol = rawSymbol.trim().toUpperCase();
    const range = parseHistoryRange(rawRange);
    const requestedSource = normalizeHistorySourceId(rawSource);

    const item = MASTER_ITEMS_BY_CODE.get(symbol);
    const unit = item?.unit ?? 'toman';
    const usdToman = currentRates.USD?.toman ?? currentRates.USDT?.toman ?? null;
    const liveToman = currentRates[symbol]?.toman ?? null;
    const availableSources = this.getAvailableSourcesForSymbol(symbol, usdToman);

    const candidateOrder =
      requestedSource === 'auto'
        ? this.buildAutoCandidateOrder(availableSources, range)
        : availableSources.some((s) => s.id === requestedSource)
          ? [requestedSource]
          : [];

    let points: HistoryPoint[] = [];
    let source: string | null = null;
    let sourceId: string | null = null;
    let granularity: HistoryGranularity | undefined;
    let cachedAtUtc = new Date().toISOString();

    for (const srcId of candidateOrder) {
      const entry = await this.getOrFetchSourceSeries(
        symbol,
        range,
        srcId,
        item?.key ?? null,
        unit,
        liveToman,
        usdToman,
        item?.category ?? null,
      );

      if (entry.points.length >= 2) {
        points = entry.points;
        sourceId = srcId;
        source = SOURCE_META[srcId]?.label ?? srcId;
        granularity = entry.granularity;
        cachedAtUtc = entry.cachedAtUtc;
        break;
      }
    }

    return {
      symbol,
      range,
      unit,
      granularity,
      source,
      sourceId,
      availableSources,
      available: points.length >= 2,
      reason:
        points.length >= 2
          ? undefined
          : `Upstream historical data is currently unavailable for ${symbol} (${range}).`,
      points,
      cachedAtUtc,
    };
  }

  private async getOrFetchSourceSeries(
    symbol: string,
    range: HistoryRange,
    srcId: string,
    itemKey: string | null,
    unit: 'toman' | 'usd',
    liveToman: number | null,
    usdToman: number | null,
    category: string | null,
  ): Promise<SourceCacheEntry> {
    const cacheKey = `${symbol}:${range}:${srcId}`;
    const cached = this.sourceCache.get(cacheKey);
    if (cached && cached.expiresAtMs > Date.now()) {
      metric('history.fetch.completed', 1, { source: srcId, cache: 'hit_memory', outcome: 'ok' });
      return cached;
    }

    const existingInflight = this.inflightRequests.get(cacheKey);
    if (existingInflight) {
      return existingInflight;
    }

    const loader = (async (): Promise<SourceCacheEntry> => {
      const startedAt = performance.now();
      const runtimeCache = this.getRuntimeCache();
      if (runtimeCache) {
        try {
          const remote = (await runtimeCache.get(cacheKey)) as SourceCacheEntry | null;
          if (remote && Array.isArray(remote.points) && remote.points.length >= 2) {
            const hydrated: SourceCacheEntry = {
              ...remote,
              expiresAtMs: Date.now() + TTL_BY_RANGE_MS[range],
            };
            this.putCache(cacheKey, hydrated);
            metric('history.fetch.completed', 1, { source: srcId, cache: 'hit_runtime', outcome: 'ok' });
            metric('history.fetch.duration_ms', performance.now() - startedAt, { source: srcId, cache: 'hit_runtime' });
            return hydrated;
          }
        } catch {
          // Runtime cache is best-effort; fall through to upstream fetch.
        }
      }

      let rawPoints: HistoryPoint[] = [];
      const defaultGranularity: HistoryGranularity = SOURCE_META[srcId]?.granularity ?? 'daily';

      if (srcId === 'nobitex' && NOBITEX_UDF_MAP[symbol]) {
        rawPoints = await this.fetchNobitexUdf(NOBITEX_UDF_MAP[symbol], range, liveToman);
      } else if (srcId === 'wallex' && WALLEX_UDF_MAP[symbol]) {
        rawPoints = await this.fetchWallexUdf(WALLEX_UDF_MAP[symbol], range, liveToman);
      } else if (srcId === 'tgju' && itemKey) {
        rawPoints = await this.fetchTgjuHistory(itemKey, unit, range);
      } else if (srcId === 'coingecko' && COINGECKO_ID_MAP[symbol]) {
        rawPoints = await this.fetchCoinGeckoHistory(COINGECKO_ID_MAP[symbol], unit, range, usdToman);
      } else if (srcId === 'frankfurter' && category === 'fiat' && symbol !== 'USD' && usdToman) {
        rawPoints = await this.fetchFrankfurterHistory(symbol, range, usdToman);
      }

      const granularity = inferGranularity(rawPoints, defaultGranularity);
      const trimmed = trimPointsToRange(rawPoints, range, granularity);
      const points = downsampleOhlcPoints(trimmed, 180);
      const hasData = points.length >= 2;

      const entry: SourceCacheEntry = {
        points,
        granularity: inferGranularity(points, granularity),
        cachedAtUtc: new Date().toISOString(),
        expiresAtMs: Date.now() + (hasData ? TTL_BY_RANGE_MS[range] : 45 * 1000),
      };

      this.putCache(cacheKey, entry);
      if (hasData && runtimeCache) {
        void runtimeCache
          .set(cacheKey, entry, {
            ttl: Math.floor(TTL_BY_RANGE_MS[range] / 1000),
            tags: ['history', `history:${symbol}`],
            name: 'history-series',
          })
          .catch(() => {});
      }

      metric('history.fetch.completed', 1, {
        source: srcId,
        cache: 'miss',
        outcome: hasData ? 'ok' : 'empty',
      });
      metric('history.fetch.duration_ms', performance.now() - startedAt, { source: srcId, cache: 'miss' });
      return entry;
    })().finally(() => {
      this.inflightRequests.delete(cacheKey);
    });

    this.inflightRequests.set(cacheKey, loader);
    return loader;
  }

  private putCache(key: string, entry: SourceCacheEntry): void {
    if (this.sourceCache.size >= this.maxCacheEntries) {
      const oldestKey = this.sourceCache.keys().next().value;
      if (oldestKey) this.sourceCache.delete(oldestKey);
    }
    this.sourceCache.set(key, entry);
  }

  private async fetchNobitexUdf(
    udfSymbol: string,
    range: HistoryRange,
    liveToman: number | null,
  ): Promise<HistoryPoint[]> {
    const to = Math.floor(Date.now() / 1000);
    const from = to - RANGE_SECONDS[range];
    const resolution = range === '24H' ? '15' : range === '7D' ? '60' : range === '1M' ? '240' : 'D';
    const url = `https://apiv2.nobitex.ir/market/udf/history?symbol=${udfSymbol}&resolution=${resolution}&from=${from}&to=${to}`;
    return this.fetchUdfBars(url, liveToman);
  }

  private async fetchWallexUdf(
    udfSymbol: string,
    range: HistoryRange,
    liveToman: number | null,
  ): Promise<HistoryPoint[]> {
    const to = Math.floor(Date.now() / 1000);
    const from = to - RANGE_SECONDS[range];
    const resolution = range === '24H' ? '15' : range === '7D' ? '60' : range === '1M' ? '240' : 'D';
    const url = `https://api.wallex.ir/v1/udf/history?symbol=${udfSymbol}&resolution=${resolution}&from=${from}&to=${to}`;
    return this.fetchUdfBars(url, liveToman);
  }

  private async fetchUdfBars(url: string, liveToman: number | null): Promise<HistoryPoint[]> {
    try {
      const res = await this.fetchImpl(url, {
        headers: DEFAULT_HEADERS,
        signal: AbortSignal.timeout(5500),
      });
      if (!res.ok) return [];
      const json = (await res.json()) as {
        s?: string;
        t?: Array<number | string>;
        o?: Array<number | string>;
        h?: Array<number | string>;
        l?: Array<number | string>;
        c?: Array<number | string>;
      };
      if (json.s !== 'ok' || !Array.isArray(json.t) || !Array.isArray(json.c)) return [];

      // Iranian UDF *IRT/*TMN pairs return Toman; guard against any 10x Rial unit shift.
      let divisor = 1;
      const lastRaw = Number(json.c[json.c.length - 1]);
      if (liveToman && liveToman > 0 && Number.isFinite(lastRaw) && lastRaw > 0) {
        const ratio = lastRaw / liveToman;
        if (ratio > 6 && ratio < 15) {
          divisor = 10;
        }
      }

      const pts: HistoryPoint[] = [];
      for (let i = 0; i < json.t.length; i++) {
        const time = Number(json.t[i]);
        const closeRaw = Number(json.c[i]);
        if (!Number.isFinite(time) || !Number.isFinite(closeRaw) || closeRaw <= 0) continue;
        const openRaw = Number(json.o?.[i]);
        const highRaw = Number(json.h?.[i]);
        const lowRaw = Number(json.l?.[i]);
        pts.push({
          time,
          open: Number.isFinite(openRaw) && openRaw > 0 ? formatScaledToman(openRaw, divisor) : undefined,
          high: Number.isFinite(highRaw) && highRaw > 0 ? formatScaledToman(highRaw, divisor) : undefined,
          low: Number.isFinite(lowRaw) && lowRaw > 0 ? formatScaledToman(lowRaw, divisor) : undefined,
          close: formatScaledToman(closeRaw, divisor),
        });
      }
      return this.dedupeSortPoints(pts);
    } catch {
      return [];
    }
  }

  private async fetchTgjuHistory(itemKey: string, unit: 'toman' | 'usd', range: HistoryRange): Promise<HistoryPoint[]> {
    try {
      // Request slightly more rows than calendar days to absorb Iranian weekends/holidays;
      // trimPointsToRange() clips the sorted output to the requested calendar window.
      const limit =
        range === '24H'
          ? 10
          : range === '7D'
            ? 12
            : range === '1M'
              ? 35
              : range === '6M'
                ? 190
                : range === '1Y'
                  ? 370
                  : 1200;
      const url = `https://api.tgju.org/v1/market/indicator/summary-table-data/${encodeURIComponent(itemKey)}?length=${limit}`;
      const res = await this.fetchImpl(url, {
        headers: { ...DEFAULT_HEADERS, Referer: 'https://www.tgju.org/' },
        signal: AbortSignal.timeout(5500),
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
      const days =
        range === '24H'
          ? '1'
          : range === '7D'
            ? '7'
            : range === '1M'
              ? '30'
              : range === '6M'
                ? '180'
                : '365';
      const url = `https://api.coingecko.com/api/v3/coins/${coinId}/market_chart?vs_currency=usd&days=${days}`;
      const res = await this.fetchImpl(url, {
        headers: DEFAULT_HEADERS,
        signal: AbortSignal.timeout(5500),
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
      const daysBack =
        range === '24H'
          ? 9
          : range === '7D'
            ? 10
            : range === '1M'
              ? 35
              : range === '6M'
                ? 185
                : range === '1Y'
                  ? 365
                  : 1825;
      const start = new Date(end.getTime() - daysBack * 86400 * 1000);
      const startStr = start.toISOString().slice(0, 10);
      const endStr = end.toISOString().slice(0, 10);
      const url = `https://api.frankfurter.dev/v1/${startStr}..${endStr}?base=USD&symbols=${encodeURIComponent(symbol)}`;
      const res = await this.fetchImpl(url, {
        headers: DEFAULT_HEADERS,
        signal: AbortSignal.timeout(5500),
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
