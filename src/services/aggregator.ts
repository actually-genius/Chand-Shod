import { MASTER_ITEMS, MASTER_ITEMS_BY_CODE } from '../catalog/items';
import {
  ALL_PROVIDER_METADATA,
  PROVIDER_META_BY_ID,
  SECONDARY_PROVIDERS,
  TGJU_PROVIDER_META,
} from '../providers/registry';
import type { PriceProvider, RawProviderQuote } from '../providers/types';
import type {
  ArbitrageOpportunity,
  AssetConsensus,
  CoinBubbleInfo,
  ParsedRate,
  ProviderStatus,
  SourceQuote,
} from '../types';
import { computeCoinBubbles } from './bubble';
import type { ConfigService } from './config';
import type { LoggerService } from './logger';

interface CircuitState {
  consecutiveFailures: number;
  cooldownUntilMs: number;
  latencyMs: number | null;
  pairCount: number;
  lastSuccessAtUtc: string | null;
  lastError: string | null;
}

interface ProviderRunResult {
  providerId: string;
  quotes: RawProviderQuote[];
  latencyMs: number;
  fetchedAtUtc: string;
}

const CIRCUIT_FAILURE_THRESHOLD = 3;
const CIRCUIT_COOLDOWN_MS = 3 * 60 * 1000;
const CONCURRENCY_LIMIT = 18;

export function computeMedian(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function filterOutliersAndMedian(
  values: number[],
  thresholdPercent = 15,
): { median: number; inlierMask: boolean[] } {
  if (values.length === 0) return { median: 0, inlierMask: [] };
  if (values.length <= 2) {
    return { median: computeMedian(values), inlierMask: values.map(() => true) };
  }

  const rawMedian = computeMedian(values);
  const absDevs = values.map((v) => Math.abs(v - rawMedian));
  const mad = computeMedian(absDevs);
  const maxRelDev = Math.max(0.01, thresholdPercent / 100);

  const mask = values.map((v) => {
    const relDev = rawMedian > 0 ? Math.abs(v - rawMedian) / rawMedian : 0;
    if (relDev > maxRelDev) return false;
    if (mad > 0 && Math.abs(v - rawMedian) > 3.5 * mad && relDev > 0.03) return false;
    return true;
  });

  const inliers = values.filter((_, i) => mask[i]);
  if (inliers.length === 0) {
    return { median: rawMedian, inlierMask: values.map(() => true) };
  }
  return { median: computeMedian(inliers), inlierMask: mask };
}

export class MultiSourceAggregator {
  private readonly configService: ConfigService;
  private readonly logger: LoggerService;
  private readonly fetchImpl: typeof fetch;
  private readonly providers: PriceProvider[];
  private readonly circuits = new Map<string, CircuitState>();

  private lastBubbles: CoinBubbleInfo[] = [];
  private lastArbitrage: ArbitrageOpportunity[] = [];

  constructor(
    configService: ConfigService,
    logger: LoggerService,
    fetchImpl: typeof fetch = fetch,
    providers: PriceProvider[] = SECONDARY_PROVIDERS,
  ) {
    this.configService = configService;
    this.logger = logger;
    this.fetchImpl = fetchImpl;
    this.providers = providers;

    for (const meta of ALL_PROVIDER_METADATA) {
      this.circuits.set(meta.id, {
        consecutiveFailures: 0,
        cooldownUntilMs: 0,
        latencyMs: null,
        pairCount: 0,
        lastSuccessAtUtc: null,
        lastError: null,
      });
    }
  }

  recordTgjuResult(ok: boolean, pairCount: number, latencyMs: number, errorMessage?: string): void {
    const c = this.circuits.get('tgju');
    if (!c) return;
    if (ok) {
      c.consecutiveFailures = 0;
      c.cooldownUntilMs = 0;
      c.latencyMs = latencyMs;
      c.pairCount = pairCount;
      c.lastSuccessAtUtc = new Date().toISOString();
      c.lastError = null;
    } else {
      c.consecutiveFailures++;
      c.lastError = (errorMessage || 'TGJU fetch failed').split('For more information, pass')[0].trim();
    }
  }

  resetCircuit(providerId: string): boolean {
    const id = providerId.trim().toLowerCase();
    const state = this.circuits.get(id);
    if (!state) return false;
    state.consecutiveFailures = 0;
    state.cooldownUntilMs = 0;
    state.lastError = null;
    return true;
  }

  hydrateSources(sources?: ProviderStatus[]): void {
    if (!Array.isArray(sources) || sources.length === 0) return;
    for (const s of sources) {
      const c = this.circuits.get(s.id);
      if (!c) continue;
      // Only hydrate if local circuit has no fresher result yet.
      if (c.lastSuccessAtUtc && s.lastSuccessAtUtc && c.lastSuccessAtUtc >= s.lastSuccessAtUtc) continue;
      if (c.pairCount > 0 && s.pairCount === 0) continue;
      c.consecutiveFailures = s.consecutiveFailures ?? 0;
      c.cooldownUntilMs = s.cooldownUntilUtc ? new Date(s.cooldownUntilUtc).getTime() : 0;
      c.latencyMs = s.latencyMs ?? null;
      c.pairCount = s.pairCount ?? 0;
      c.lastSuccessAtUtc = s.lastSuccessAtUtc ?? null;
      c.lastError = s.lastError ?? null;
    }
  }

  getSourcesStatus(): ProviderStatus[] {
    const enabledSources = this.configService.getConfig().enabledSources;
    const now = Date.now();

    return ALL_PROVIDER_METADATA.map((meta) => {
      const enabled = enabledSources[meta.id] !== false;
      const c = this.circuits.get(meta.id);
      let state: ProviderStatus['state'] = 'healthy';
      if (!enabled) {
        state = 'disabled';
      } else if (c && c.cooldownUntilMs > now) {
        state = 'down';
      } else if (c && c.consecutiveFailures > 0) {
        state = 'degraded';
      } else if (!c?.lastSuccessAtUtc) {
        state = c?.lastError ? 'degraded' : 'healthy';
      }

      return {
        id: meta.id,
        name: meta.name,
        nameFa: meta.nameFa,
        category: meta.category,
        websiteUrl: meta.websiteUrl,
        enabled,
        state,
        latencyMs: c?.latencyMs ?? null,
        pairCount: c?.pairCount ?? 0,
        lastSuccessAtUtc: c?.lastSuccessAtUtc ?? null,
        lastError: c?.lastError ?? null,
        consecutiveFailures: c?.consecutiveFailures ?? 0,
        cooldownUntilUtc: c && c.cooldownUntilMs > now ? new Date(c.cooldownUntilMs).toISOString() : null,
      };
    });
  }

  getLastBubbles(): CoinBubbleInfo[] {
    return this.lastBubbles;
  }

  getLastArbitrage(): ArbitrageOpportunity[] {
    return this.lastArbitrage;
  }

  async fetchSecondaryProviders(perSourceTimeoutMs = 4500): Promise<ProviderRunResult[]> {
    const enabledSources = this.configService.getConfig().enabledSources;
    const now = Date.now();

    const active = this.providers.filter((p) => {
      if (enabledSources[p.id] === false) return false;
      const circuit = this.circuits.get(p.id);
      if (circuit && circuit.cooldownUntilMs > now) return false;
      return true;
    });

    const results: ProviderRunResult[] = [];
    let cursor = 0;

    const worker = async () => {
      while (cursor < active.length) {
        const idx = cursor++;
        const provider = active[idx];
        const started = Date.now();
        const circuit = this.circuits.get(provider.id)!;

        try {
          const quotes = await provider.fetchQuotes({
            fetchImpl: this.fetchImpl,
            timeoutMs: perSourceTimeoutMs,
          });
          const latencyMs = Math.max(1, Date.now() - started);
          const fetchedAtUtc = new Date().toISOString();

          if (quotes.length === 0) {
            throw new Error('Provider returned 0 recognized pairs');
          }

          circuit.consecutiveFailures = 0;
          circuit.cooldownUntilMs = 0;
          circuit.latencyMs = latencyMs;
          circuit.pairCount = quotes.length;
          circuit.lastSuccessAtUtc = fetchedAtUtc;
          circuit.lastError = null;

          results.push({ providerId: provider.id, quotes, latencyMs, fetchedAtUtc });
        } catch (err) {
          const msg = (err as Error).message || 'Fetch error';
          circuit.consecutiveFailures++;
          circuit.lastError = msg.split('For more information, pass')[0].trim();
          circuit.latencyMs = Date.now() - started;
          if (circuit.consecutiveFailures >= CIRCUIT_FAILURE_THRESHOLD) {
            circuit.cooldownUntilMs = Date.now() + CIRCUIT_COOLDOWN_MS;
          }
        }
      }
    };

    const workers = Array.from({ length: Math.min(CONCURRENCY_LIMIT, active.length) }, () => worker());
    await Promise.all(workers);
    return results;
  }

  mergeConsensus(
    tgjuRates: Record<string, ParsedRate>,
    secondaryRuns: ProviderRunResult[],
    tehranStamp: string,
    tgjuLatencyMs: number,
  ): {
    rates: Record<string, ParsedRate>;
    bubbles: CoinBubbleInfo[];
    arbitrage: ArbitrageOpportunity[];
  } {
    const config = this.configService.getConfig();
    const threshold = config.outlierThresholdPercent || 15;
    const nowIso = new Date().toISOString();

    // Collect raw quotes per symbol across TGJU + secondary providers
    const quotesByCode = new Map<
      string,
      Array<{
        sourceId: string;
        toman: number | null;
        buyToman: number | null;
        sellToman: number | null;
        usd: number | null;
        changePercent: number | null;
        fetchedAtUtc: string;
        latencyMs: number;
      }>
    >();

    const pushQuote = (
      code: string,
      entry: {
        sourceId: string;
        toman: number | null;
        buyToman: number | null;
        sellToman: number | null;
        usd: number | null;
        changePercent: number | null;
        fetchedAtUtc: string;
        latencyMs: number;
      },
    ) => {
      const list = quotesByCode.get(code) ?? [];
      list.push(entry);
      quotesByCode.set(code, list);
    };

    // Add TGJU quotes first when enabled
    if (config.enabledSources.tgju !== false) {
      for (const [code, rate] of Object.entries(tgjuRates)) {
        if (rate.toman !== null || rate.usd !== null) {
          pushQuote(code, {
            sourceId: TGJU_PROVIDER_META.id,
            toman: rate.toman,
            buyToman: null,
            sellToman: null,
            usd: rate.usd,
            changePercent: rate.change_percent,
            fetchedAtUtc: nowIso,
            latencyMs: tgjuLatencyMs,
          });
        }
      }
    }

    // Add secondary provider quotes
    for (const run of secondaryRuns) {
      for (const q of run.quotes) {
        if (!MASTER_ITEMS_BY_CODE.has(q.code)) continue;
        pushQuote(q.code, {
          sourceId: run.providerId,
          toman: q.toman ?? null,
          buyToman: q.buyToman ?? null,
          sellToman: q.sellToman ?? null,
          usd: q.usd ?? null,
          changePercent: q.changePercent ?? null,
          fetchedAtUtc: run.fetchedAtUtc,
          latencyMs: run.latencyMs,
        });
      }
    }

    // Pass 1: Determine Tehran USD/USDT benchmark Toman rate for normalizing global USD-only feeds
    const usdtTomanQuotes = (quotesByCode.get('USDT') ?? [])
      .map((q) => q.toman)
      .filter((v): v is number => v !== null && v > 0);
    const usdTomanQuotes = (quotesByCode.get('USD') ?? [])
      .map((q) => q.toman)
      .filter((v): v is number => v !== null && v > 0);

    const tehranUsdBenchmark =
      usdTomanQuotes.length > 0
        ? Math.round(filterOutliersAndMedian(usdTomanQuotes, threshold).median)
        : usdtTomanQuotes.length > 0
          ? Math.round(filterOutliersAndMedian(usdtTomanQuotes, threshold).median)
          : null;

    const mergedRates: Record<string, ParsedRate> = {};
    const arbitrageList: ArbitrageOpportunity[] = [];

    for (const item of MASTER_ITEMS) {
      const baseTgju = tgjuRates[item.code];
      const rawList = quotesByCode.get(item.code) ?? [];

      // Normalize USD-only global quotes into Toman for Toman-unit assets using Tehran USD benchmark
      const normalized = rawList.map((q) => {
        let toman = q.toman;
        if (item.unit === 'toman' && (toman === null || toman <= 0) && q.usd && q.usd > 0 && tehranUsdBenchmark) {
          toman = Math.round(q.usd * tehranUsdBenchmark);
        }
        return { ...q, toman };
      });

      const validTomanEntries = normalized.filter((q) => q.toman !== null && q.toman > 0);
      const validUsdEntries = normalized.filter((q) => q.usd !== null && q.usd > 0);

      if (validTomanEntries.length === 0 && validUsdEntries.length === 0 && !baseTgju) {
        continue;
      }

      let finalToman: number | null = baseTgju?.toman ?? null;
      let finalUsd: number | null = baseTgju?.usd ?? null;
      let consensus: AssetConsensus | undefined;

      if (item.unit === 'toman' && validTomanEntries.length > 0) {
        const vals = validTomanEntries.map((e) => e.toman as number);
        const { median, inlierMask } = filterOutliersAndMedian(vals, threshold);
        finalToman = Math.round(median);

        const inliers = validTomanEntries.filter((_, i) => inlierMask[i]);
        const minEntry = inliers.reduce((m, e) => ((e.toman as number) < (m.toman as number) ? e : m), inliers[0]);
        const maxEntry = inliers.reduce((m, e) => ((e.toman as number) > (m.toman as number) ? e : m), inliers[0]);
        const minVal = minEntry.toman as number;
        const maxVal = maxEntry.toman as number;
        const spreadPercent = finalToman > 0 ? Number((((maxVal - minVal) / finalToman) * 100).toFixed(3)) : 0;

        const sourceQuotes: SourceQuote[] = validTomanEntries
          .map((e, i) => {
            const meta = PROVIDER_META_BY_ID.get(e.sourceId);
            const dev = finalToman && finalToman > 0 ? Number(((((e.toman as number) - finalToman) / finalToman) * 100).toFixed(3)) : 0;
            return {
              sourceId: e.sourceId,
              sourceName: meta?.name ?? e.sourceId,
              sourceNameFa: meta?.nameFa ?? e.sourceId,
              category: meta?.category ?? 'iran_market',
              toman: e.toman,
              buyToman: e.buyToman,
              sellToman: e.sellToman,
              usd: e.usd,
              deviationPercent: dev,
              isOutlier: !inlierMask[i],
              fetchedAtUtc: e.fetchedAtUtc,
              latencyMs: e.latencyMs,
            };
          })
          .sort((a, b) => (a.toman ?? 0) - (b.toman ?? 0));

        const minMeta = PROVIDER_META_BY_ID.get(minEntry.sourceId);
        const maxMeta = PROVIDER_META_BY_ID.get(maxEntry.sourceId);

        consensus = {
          medianToman: finalToman,
          minToman: minVal,
          maxToman: maxVal,
          spreadPercent,
          activeSourcesCount: inliers.length,
          bestBuySource: minMeta
            ? { id: minMeta.id, name: minMeta.name, nameFa: minMeta.nameFa, toman: minVal }
            : null,
          bestSellSource: maxMeta
            ? { id: maxMeta.id, name: maxMeta.name, nameFa: maxMeta.nameFa, toman: maxVal }
            : null,
          quotes: sourceQuotes,
        };

        // Record real cross-exchange arbitrage for Iranian crypto & gold assets with >= 2 local sources
        const localQuotes = sourceQuotes.filter(
          (q) => !q.isOutlier && q.toman && (q.category === 'crypto_exchange' || q.category === 'gold_platform' || q.category === 'iran_market'),
        );
        if (localQuotes.length >= 2) {
          const cheapest = localQuotes[0];
          const priciest = localQuotes[localQuotes.length - 1];
          const spreadToman = (priciest.toman as number) - (cheapest.toman as number);
          const localSpreadPct =
            finalToman > 0 ? Number(((spreadToman / finalToman) * 100).toFixed(3)) : 0;
          if (spreadToman > 0 && localSpreadPct > 0) {
            arbitrageList.push({
              code: item.code,
              name: item.name,
              nameEn: item.nameEn,
              category: item.category,
              medianToman: finalToman,
              buySource: {
                id: cheapest.sourceId,
                name: cheapest.sourceName,
                nameFa: cheapest.sourceNameFa,
                toman: cheapest.toman as number,
              },
              sellSource: {
                id: priciest.sourceId,
                name: priciest.sourceName,
                nameFa: priciest.sourceNameFa,
                toman: priciest.toman as number,
              },
              spreadToman,
              spreadPercent: localSpreadPct,
              activeSourcesCount: localQuotes.length,
            });
          }
        }
      }

      if (validUsdEntries.length > 0) {
        const usdVals = validUsdEntries.map((e) => e.usd as number);
        const { median, inlierMask } = filterOutliersAndMedian(usdVals, threshold);
        finalUsd = Number(median.toFixed(median >= 100 ? 2 : 4));

        if (item.unit === 'usd') {
          const sourceQuotes: SourceQuote[] = validUsdEntries.map((e, i) => {
            const meta = PROVIDER_META_BY_ID.get(e.sourceId);
            const dev = finalUsd && finalUsd > 0 ? Number(((((e.usd as number) - finalUsd) / finalUsd) * 100).toFixed(3)) : 0;
            return {
              sourceId: e.sourceId,
              sourceName: meta?.name ?? e.sourceId,
              sourceNameFa: meta?.nameFa ?? e.sourceId,
              category: meta?.category ?? 'global_api',
              toman: null,
              usd: e.usd,
              deviationPercent: dev,
              isOutlier: !inlierMask[i],
              fetchedAtUtc: e.fetchedAtUtc,
              latencyMs: e.latencyMs,
            };
          });
          consensus = {
            medianToman: null,
            minToman: null,
            maxToman: null,
            spreadPercent: 0,
            activeSourcesCount: sourceQuotes.filter((q) => !q.isOutlier).length,
            bestBuySource: null,
            bestSellSource: null,
            quotes: sourceQuotes,
          };
        }
      }

      const fallbackChangePct =
        baseTgju?.change_percent ??
        normalized.find((q) => typeof q.changePercent === 'number')?.changePercent ??
        0;

      mergedRates[item.code] = {
        code: item.code,
        name: item.name,
        name_en: item.nameEn,
        category: item.category,
        subgroup: item.subgroup ?? null,
        unit: item.unit,
        toman: finalToman,
        rial: finalToman !== null ? finalToman * 10 : (baseTgju?.rial ?? null),
        usd: finalUsd,
        change: baseTgju?.change ?? 0,
        change_percent: Number(Number(fallbackChangePct || 0).toFixed(2)),
        direction:
          baseTgju?.direction ||
          (fallbackChangePct > 0 ? 'high' : fallbackChangePct < 0 ? 'low' : ''),
        high: baseTgju?.high ?? consensus?.maxToman ?? null,
        low: baseTgju?.low ?? consensus?.minToman ?? null,
        market_time: baseTgju?.market_time || tehranStamp,
        market_time_fa: baseTgju?.market_time_fa || 'میانه لحظه‌ای',
        market_time_en: baseTgju?.market_time_en || 'Live Median',
        sources_count: consensus?.activeSourcesCount ?? (baseTgju ? 1 : 0),
        spread_percent: consensus?.spreadPercent ?? 0,
        min_toman: consensus?.minToman ?? null,
        max_toman: consensus?.maxToman ?? null,
        consensus,
      };
    }

    arbitrageList.sort((a, b) => b.spreadPercent - a.spreadPercent);
    const bubbles = computeCoinBubbles(mergedRates);

    this.lastBubbles = bubbles;
    this.lastArbitrage = arbitrageList;

    this.logger.info(
      `Consensus merged: ${Object.keys(mergedRates).length} assets across ${secondaryRuns.length + (Object.keys(tgjuRates).length > 0 ? 1 : 0)} active sources (${arbitrageList.length} arbitrage pairs)`,
    );

    return { rates: mergedRates, bubbles, arbitrage: arbitrageList };
  }
}
