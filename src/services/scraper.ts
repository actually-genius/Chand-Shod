import { metric } from '@vercel/functions';
import { EventEmitter } from 'node:events';
import { ALLOWED_TGJU_URLS, MASTER_ITEMS, MASTER_ITEMS_BY_CODE } from '../catalog/items';
import type {
  ArbitrageOpportunity,
  CoinBubbleInfo,
  HistorySeriesResponse,
  ParsedRate,
  ProviderStatus,
  RatesSnapshot,
  StorageAdapter,
} from '../types';
import { MultiSourceAggregator } from './aggregator';
import { computeCoinBubbles } from './bubble';
import type { ConfigService } from './config';
import { HistoryProxyService } from './history';
import type { LoggerService } from './logger';

interface GramTokenQuote {
  usd: number | null;
  rial: number | null;
  toman: number | null;
  rowId: string;
}

const FALLBACK_GRAM_TOKENS: Record<'GRAM1' | 'GRAM2' | 'TON', GramTokenQuote> = {
  GRAM1: { usd: 1.65, rial: 4398900, toman: 439890, rowId: '1764279' },
  GRAM2: { usd: 1.25, rial: 3332500, toman: 333250, rowId: '1764293' },
  TON: { usd: 1.64, rial: 4372200, toman: 437220, rowId: '764637' },
};

export interface GetRatesOptions {
  all?: boolean;
  category?: string | null;
  symbols?: string | null;
  format?: 'full' | 'simple';
  includeSources?: boolean;
  source?: string | null;
}

export interface ConvertResult {
  from: string;
  to: string;
  amount: number;
  result: number;
  unitPriceFromToman: number;
  unitPriceToToman: number;
  rate: number;
  stale: boolean;
  updated_at_utc: string | null;
  updated_at_tehran: string | null;
}

export class ScraperService extends EventEmitter {
  private readonly storage: StorageAdapter;
  private readonly configService: ConfigService;
  private readonly logger: LoggerService;
  private readonly fetchImpl: typeof fetch;
  readonly aggregator: MultiSourceAggregator;
  readonly historyProxy: HistoryProxyService;

  private lastRates: Record<string, ParsedRate> = {};
  private lastBubbles: CoinBubbleInfo[] = [];
  private lastArbitrage: ArbitrageOpportunity[] = [];
  private cryptoGramTokens: Record<'GRAM1' | 'GRAM2' | 'TON', GramTokenQuote> = {
    ...FALLBACK_GRAM_TOKENS,
  };
  private stale = true;
  private lastFetchedAt: Date | null = null;
  private lastFetchedAtTehran: string | null = null;
  private lastError: string | null = null;
  private activeNodeUrl: string = ALLOWED_TGJU_URLS[0];
  private timer: ReturnType<typeof setInterval> | null = null;
  private inflightFetch: Promise<Record<string, ParsedRate>> | null = null;
  private inflightBackgroundRefresh: Promise<void> | null = null;
  private lastSharedSnapshotCheckMs = 0;
  private fetchCount = 0;
  private successCount = 0;
  private failCount = 0;

  constructor(
    storage: StorageAdapter,
    configService: ConfigService,
    logger: LoggerService,
    fetchImpl: typeof fetch = fetch,
  ) {
    super();
    this.storage = storage;
    this.configService = configService;
    this.logger = logger;
    this.fetchImpl = fetchImpl;
    this.aggregator = new MultiSourceAggregator(configService, logger, fetchImpl);
    this.historyProxy = new HistoryProxyService(fetchImpl);
  }

  async init(): Promise<void> {
    const cached = await this.storage.getSnapshot();
    if (cached && cached.rates && Object.keys(cached.rates).length > 0) {
      this.lastRates = cached.rates;
      this.lastBubbles = cached.bubbles ?? computeCoinBubbles(cached.rates);
      this.lastArbitrage = cached.arbitrage ?? [];
      this.stale = cached.stale !== undefined ? cached.stale : true;
      this.lastFetchedAt = cached.fetched_at_utc ? new Date(cached.fetched_at_utc) : null;
      this.lastFetchedAtTehran = cached.fetched_at_tehran || null;
      this.aggregator.hydrateSources(cached.sources);
      this.logger.info(`Loaded cached snapshot with ${Object.keys(this.lastRates).length} items`);
    }
  }

  isStale(): boolean {
    return this.stale;
  }

  private async saveSnapshot(): Promise<void> {
    try {
      const payload: RatesSnapshot = {
        fetched_at_utc: this.lastFetchedAt ? this.lastFetchedAt.toISOString() : null,
        fetched_at_tehran: this.lastFetchedAtTehran,
        unit: 'toman',
        stale: this.stale,
        count: Object.keys(this.lastRates).length,
        rates: this.lastRates,
        sources: this.aggregator.getSourcesStatus(),
        bubbles: this.lastBubbles,
        arbitrage: this.lastArbitrage,
      };
      await this.storage.saveSnapshot(payload);
    } catch (err) {
      this.logger.error(`Failed to persist rates snapshot: ${(err as Error).message}`);
    }
  }

  private buildNodeCandidates(primaryUrl: string): string[] {
    const ordered = [primaryUrl, ...ALLOWED_TGJU_URLS];
    return Array.from(new Set(ordered));
  }

  private async fetchCryptoGramTokens(
    timeoutMs: number,
  ): Promise<Partial<Record<'GRAM1' | 'GRAM2' | 'TON', GramTokenQuote>> | null> {
    try {
      const res = await this.fetchImpl('https://www.tgju.org/crypto', {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml',
        },
        signal: AbortSignal.timeout(Math.min(timeoutMs, 2500)),
      });
      if (!res.ok) return null;
      const html = await res.text();
      const parsed: Partial<Record<'GRAM1' | 'GRAM2' | 'TON', GramTokenQuote>> = {};
      const rows: Array<{ rowId: string; code: 'GRAM1' | 'GRAM2' | 'TON' }> = [
        { rowId: '1764279', code: 'GRAM1' },
        { rowId: '1764293', code: 'GRAM2' },
        { rowId: '764637', code: 'TON' },
      ];
      for (const r of rows) {
        const idx = html.indexOf(`data-market-row="${r.rowId}"`);
        if (idx === -1) continue;
        const end = html.indexOf('</tr>', idx);
        const rowHtml = end === -1 ? html.slice(idx, idx + 1500) : html.slice(idx, end);
        const pMatch = rowHtml.match(/data-market-name="p">([^<]+)/);
        const irrMatch = rowHtml.match(/data-market-p="[^"]*"\s*>\s*([^<]+)/);
        const usd = pMatch ? Number.parseFloat(pMatch[1].replace(/,/g, '').trim()) : null;
        const rial = irrMatch ? Number.parseInt(irrMatch[1].replace(/,/g, '').trim(), 10) : null;
        const toman = rial !== null && Number.isFinite(rial) ? Math.floor(rial / 10) : null;
        if ((usd !== null && Number.isFinite(usd)) || toman !== null) {
          parsed[r.code] = {
            usd: usd !== null && Number.isFinite(usd) ? usd : null,
            rial: rial !== null && Number.isFinite(rial) ? rial : null,
            toman,
            rowId: r.rowId,
          };
        }
      }
      return parsed;
    } catch {
      return null;
    }
  }

  private async fetchAjaxWithFailover(
    primaryUrl: string,
    timeoutMs: number,
  ): Promise<{ current: Record<string, Record<string, unknown>>; nodeUrl: string }> {
    const candidates = this.buildNodeCandidates(primaryUrl);
    const errors: string[] = [];

    for (const nodeUrl of candidates) {
      try {
        const response = await this.fetchImpl(nodeUrl, {
          method: 'GET',
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
            Accept: 'application/json, text/javascript, */*; q=0.01',
            'X-Requested-With': 'XMLHttpRequest',
            Referer: 'https://www.tgju.org/',
          },
          signal: AbortSignal.timeout(timeoutMs),
        });

        if (!response.ok) {
          throw new Error(`HTTP ${response.status} ${response.statusText}`);
        }

        const json = (await response.json()) as { current?: Record<string, Record<string, unknown>> };
        const current = json?.current;
        if (!current || !current.price_dollar_rl) {
          throw new Error('Missing price_dollar_rl in TGJU response');
        }
        return { current, nodeUrl };
      } catch (err) {
        const msg = (err as Error).message;
        errors.push(`${nodeUrl}: ${msg}`);
        if (nodeUrl === primaryUrl && candidates.length > 1) {
          this.logger.warn(`Primary TGJU node failed (${msg}), failing over to backup nodes`);
        }
      }
    }

    throw new Error(`All TGJU nodes failed (${errors.slice(0, 3).join('; ')})`);
  }

  async fetch(): Promise<Record<string, ParsedRate>> {
    if (this.inflightFetch) {
      return this.inflightFetch;
    }

    this.inflightFetch = this.executeFetch().finally(() => {
      this.inflightFetch = null;
    });
    return this.inflightFetch;
  }

  private async executeFetch(): Promise<Record<string, ParsedRate>> {
    this.fetchCount++;
    const startedAt = Date.now();
    const config = this.configService.getConfig();
    const primaryUrl = config.tgjuUrl || ALLOWED_TGJU_URLS[0];
    const timeoutMs = (config.timeoutSeconds || 15) * 1000;
    const perSourceTimeoutMs = Math.min(4500, timeoutMs);

    this.logger.info(`Fetching multi-source market consensus (TGJU + 24 providers)`);

    try {
      const now = new Date();
      const tehranStamp = this.logger.getTehranTime(now);

      const tgjuEnabled = config.enabledSources.tgju !== false;
      const tgjuStarted = Date.now();

      const [tgjuOutcome, gramOutcome, secondaryRuns] = await Promise.all([
        tgjuEnabled
          ? this.fetchAjaxWithFailover(primaryUrl, timeoutMs)
              .then((res) => ({ ok: true as const, res }))
              .catch((err) => ({ ok: false as const, err: (err as Error).message }))
          : Promise.resolve({ ok: false as const, err: 'TGJU disabled' }),
        tgjuEnabled ? this.fetchCryptoGramTokens(timeoutMs) : Promise.resolve(null),
        this.aggregator.fetchSecondaryProviders(perSourceTimeoutMs),
      ]);

      const tgjuLatencyMs = Math.max(1, Date.now() - tgjuStarted);

      if (gramOutcome) {
        if (gramOutcome.GRAM1) this.cryptoGramTokens.GRAM1 = gramOutcome.GRAM1;
        if (gramOutcome.GRAM2) this.cryptoGramTokens.GRAM2 = gramOutcome.GRAM2;
        if (gramOutcome.TON) this.cryptoGramTokens.TON = gramOutcome.TON;
      }

      let tgjuParsed: Record<string, ParsedRate> = {};
      if (tgjuOutcome.ok) {
        this.activeNodeUrl = tgjuOutcome.res.nodeUrl;
        tgjuParsed = this.parseCurrentMap(tgjuOutcome.res.current, tehranStamp);
        this.aggregator.recordTgjuResult(true, Object.keys(tgjuParsed).length, tgjuLatencyMs);
      } else if (tgjuEnabled) {
        this.aggregator.recordTgjuResult(false, 0, tgjuLatencyMs, tgjuOutcome.err);
      }

      const { rates: mergedRates, bubbles, arbitrage } = this.aggregator.mergeConsensus(
        tgjuParsed,
        secondaryRuns,
        tehranStamp,
        tgjuLatencyMs,
      );

      if (Object.keys(mergedRates).length === 0) {
        throw new Error(tgjuOutcome.ok ? 'No rates returned from active providers' : tgjuOutcome.err);
      }

      const elapsed = Date.now() - startedAt;
      this.lastRates = mergedRates;
      this.lastBubbles = bubbles;
      this.lastArbitrage = arbitrage;
      this.stale = false;
      this.lastFetchedAt = now;
      this.lastFetchedAtTehran = tehranStamp;
      this.lastError = null;
      this.successCount++;
      this.lastSharedSnapshotCheckMs = Date.now();
      metric('market.scrape.completed', 1, { outcome: 'ok' });
      metric('market.scrape.duration_ms', elapsed, { outcome: 'ok' });

      await this.saveSnapshot();

      const lineSummary = this.formatSummaryLine(this.lastRates, false);
      const healthyCount = this.aggregator.getSourcesStatus().filter((s) => s.state === 'healthy' && s.pairCount > 0).length;
      this.logger.success(
        `Consensus updated (${elapsed}ms, ${Object.keys(this.lastRates).length} assets, ${healthyCount} active sources): ${lineSummary}`,
      );

      this.emit('ratesUpdated', {
        rates: this.lastRates,
        bubbles: this.lastBubbles,
        arbitrage: this.lastArbitrage.slice(0, 20),
        sources: this.aggregator.getSourcesStatus(),
        stale: false,
        updatedAt: this.lastFetchedAt,
        timeTehran: this.lastFetchedAtTehran,
      });

      return this.lastRates;
    } catch (err) {
      const message = (err as Error).message;
      this.failCount++;
      this.lastError = message;
      metric('market.scrape.completed', 1, { outcome: 'error' });
      metric('market.scrape.duration_ms', Date.now() - startedAt, { outcome: 'error' });
      this.stale = true;
      this.logger.error(`Fetch failed: ${message}`);

      if (Object.keys(this.lastRates).length > 0) {
        const staleSummary = this.formatSummaryLine(this.lastRates, true);
        this.logger.warn(`Retaining cached rates (marked stale): ${staleSummary}`);
      }

      this.emit('scrapeError', {
        error: message,
        rates: this.lastRates,
        stale: true,
      });

      return this.lastRates;
    }
  }

  parseCurrentMap(
    current: Record<string, Record<string, unknown>>,
    tehranStamp: string,
  ): Record<string, ParsedRate> {
    const parsedRates: Record<string, ParsedRate> = {};

    for (const item of MASTER_ITEMS) {
      if (item.code === 'GRAM1' || item.code === 'GRAM_CRYPTO') {
        const g = this.cryptoGramTokens.GRAM1 || FALLBACK_GRAM_TOKENS.GRAM1;
        parsedRates[item.code] = {
          code: item.code,
          name: item.name,
          name_en: item.nameEn,
          category: item.category,
          subgroup: item.subgroup ?? null,
          unit: item.unit,
          toman: g.toman,
          rial: g.rial,
          usd: g.usd,
          change: 0,
          change_percent: 0,
          direction: '',
          high: null,
          low: null,
          market_time: tehranStamp,
          market_time_fa: 'لحظه‌ای کریپتو',
          market_time_en: 'Live Crypto',
        };
        continue;
      }

      if (item.code === 'GRAM2') {
        const g = this.cryptoGramTokens.GRAM2 || FALLBACK_GRAM_TOKENS.GRAM2;
        parsedRates.GRAM2 = {
          code: 'GRAM2',
          name: item.name,
          name_en: item.nameEn,
          category: item.category,
          subgroup: item.subgroup ?? null,
          unit: item.unit,
          toman: g.toman,
          rial: g.rial,
          usd: g.usd,
          change: 0,
          change_percent: 0,
          direction: '',
          high: null,
          low: null,
          market_time: tehranStamp,
          market_time_fa: 'لحظه‌ای کریپتو',
          market_time_en: 'Live Crypto',
        };
        continue;
      }

      const node = current[item.key];
      if (!node || node.p === undefined || node.p === null) {
        if (item.code === 'TON' && this.cryptoGramTokens.TON) {
          const g = this.cryptoGramTokens.TON;
          parsedRates.TON = {
            code: 'TON',
            name: item.name,
            name_en: item.nameEn,
            category: item.category,
            subgroup: item.subgroup ?? null,
            unit: item.unit,
            toman: g.toman,
            rial: g.rial,
            usd: g.usd,
            change: 0,
            change_percent: 0,
            direction: '',
            high: null,
            low: null,
            market_time: tehranStamp,
            market_time_fa: '',
            market_time_en: '',
          };
        }
        continue;
      }

      const rawP = String(node.p || '').replace(/,/g, '').trim();
      if (!rawP) continue;

      let toman: number | null = null;
      let rial: number | null = null;
      let usd: number | null = null;

      if (item.unit === 'usd') {
        const floatVal = Number.parseFloat(rawP);
        if (Number.isFinite(floatVal)) usd = floatVal;
      } else {
        const num = Number.parseInt(rawP, 10);
        if (Number.isFinite(num)) {
          rial = num;
          toman = Math.floor(num / 10);
        }
      }

      if (item.usdKey && current[item.usdKey]) {
        const rawUsd = String(current[item.usdKey].p || '').replace(/,/g, '').trim();
        const floatUsd = Number.parseFloat(rawUsd);
        if (Number.isFinite(floatUsd)) usd = floatUsd;
      }

      const rawChange = String(node.d || '0').replace(/,/g, '').trim();
      const changeRial = Number.parseInt(rawChange, 10) || 0;
      const changeToman =
        item.unit === 'usd' ? Number.parseFloat(rawChange) || 0 : Math.floor(changeRial / 10);
      const changePercent = Number.parseFloat(String(node.dp ?? '0')) || 0;

      let highVal: number | null = null;
      let lowVal: number | null = null;
      if (node.h) {
        const rawH = String(node.h).replace(/,/g, '').trim();
        const parsedH =
          item.unit === 'usd' ? Number.parseFloat(rawH) : Math.floor(Number.parseInt(rawH, 10) / 10);
        if (Number.isFinite(parsedH)) highVal = parsedH;
      }
      if (node.l) {
        const rawL = String(node.l).replace(/,/g, '').trim();
        const parsedL =
          item.unit === 'usd' ? Number.parseFloat(rawL) : Math.floor(Number.parseInt(rawL, 10) / 10);
        if (Number.isFinite(parsedL)) lowVal = parsedL;
      }

      parsedRates[item.code] = {
        code: item.code,
        name: item.name,
        name_en: item.nameEn,
        category: item.category,
        subgroup: item.subgroup ?? null,
        unit: item.unit,
        toman,
        rial,
        usd,
        change: changeToman,
        change_percent: changePercent,
        direction: String(node.dt || ''),
        high: highVal,
        low: lowVal,
        market_time: String(node.ts || ''),
        market_time_fa: String(node.t || ''),
        market_time_en: String(node.t_en || ''),
      };
    }

    return parsedRates;
  }

  // Fast storage-only hydration for endpoints (like history) that do not need a blocking spot refresh.
  async ensureRatesLoaded(): Promise<void> {
    if (Object.keys(this.lastRates).length === 0) {
      await this.init();
    }
  }

  private async refreshIfUnlocked(): Promise<void> {
    if (this.inflightBackgroundRefresh) {
      return this.inflightBackgroundRefresh;
    }

    this.inflightBackgroundRefresh = (async () => {
      if (this.storage.acquireLock) {
        const acquired = await this.storage.acquireLock('market_refresh', 20);
        if (!acquired) {
          return;
        }
      }
      await this.fetch();
    })().finally(() => {
      this.inflightBackgroundRefresh = null;
    });

    return this.inflightBackgroundRefresh;
  }

  // On-demand stale-while-revalidate for serverless runtimes (Vercel Functions).
  async ensureFreshRates(waitUntil?: (promise: Promise<unknown>) => void): Promise<void> {
    const config = this.configService.getConfig();
    const ttlMs = (config.scrapeIntervalSeconds || 60) * 1000;

    if (Object.keys(this.lastRates).length === 0) {
      await this.init();
    }

    let hasRates = Object.keys(this.lastRates).length > 0;
    let ageMs = this.lastFetchedAt ? Date.now() - this.lastFetchedAt.getTime() : Number.POSITIVE_INFINITY;

    if (hasRates && ageMs < ttlMs && !this.stale) {
      return;
    }

    const now = Date.now();
    if (this.storage.meta.driver === 'upstash' && now - this.lastSharedSnapshotCheckMs >= 5000) {
      this.lastSharedSnapshotCheckMs = now;
      const shared = await this.storage.getSnapshot();
      if (shared?.fetched_at_utc && shared.rates && Object.keys(shared.rates).length > 0) {
        const sharedTimeMs = new Date(shared.fetched_at_utc).getTime();
        const sharedAge = now - sharedTimeMs;
        if (!this.lastFetchedAt || sharedTimeMs > this.lastFetchedAt.getTime()) {
          this.lastRates = shared.rates;
          this.lastBubbles = shared.bubbles ?? computeCoinBubbles(shared.rates);
          this.lastArbitrage = shared.arbitrage ?? [];
          this.stale = Boolean(shared.stale);
          this.lastFetchedAt = new Date(shared.fetched_at_utc);
          this.lastFetchedAtTehran = shared.fetched_at_tehran;
          this.aggregator.hydrateSources(shared.sources);
          hasRates = true;
          ageMs = sharedAge;
        }
        if (sharedAge < ttlMs && !shared.stale) {
          return;
        }
      }
    }

    if (hasRates && waitUntil) {
      waitUntil(this.refreshIfUnlocked());
      return;
    }

    await this.fetch();
  }

  formatSummaryLine(rates: Record<string, ParsedRate>, isStale: boolean): string {
    const stamp = this.lastFetchedAtTehran || this.logger.getTehranTime();
    const codes = ['USD', 'EUR', 'USDT', 'BTC', 'GERAM18', 'SEKEE'];
    const parts: string[] = [];
    for (const code of codes) {
      const r = rates[code];
      if (r && r.toman !== null && r.toman !== undefined) {
        parts.push(`${code} ${r.toman.toLocaleString('en-US')}`);
      }
    }
    return `${stamp}  ${parts.join(' · ')}${isStale ? '  (stale)' : ''}`;
  }

  start(): void {
    if (this.timer) {
      clearInterval(this.timer);
    }
    const config = this.configService.getConfig();
    const intervalSec = config.scrapeIntervalSeconds || 60;
    this.logger.info(`Starting background multi-source aggregator loop (interval: ${intervalSec}s)`);

    void this.fetch();

    this.timer = setInterval(() => {
      const current = this.configService.getConfig();
      if (current.autoScrape !== false) {
        void this.fetch();
      }
    }, intervalSec * 1000);
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
      this.logger.info('Background scraper stopped');
    }
  }

  restart(): void {
    this.stop();
    this.start();
  }

  getRates(options: GetRatesOptions = {}) {
    const {
      all = false,
      category = null,
      symbols = null,
      format = 'full',
      includeSources = false,
      source = null,
    } = options;
    const config = this.configService.getConfig();
    const enabledMap = config.enabledItems || {};
    const sourceFilter = source ? source.trim().toLowerCase() : null;

    let targetItems = MASTER_ITEMS;

    if (symbols) {
      const symbolList = symbols
        .split(',')
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean);
      targetItems = targetItems.filter((i) => symbolList.includes(i.code));
    }

    if (category) {
      const catList = category
        .split(',')
        .map((c) => c.trim().toLowerCase())
        .filter(Boolean);
      targetItems = targetItems.filter((i) => catList.includes(i.category.toLowerCase()));
    }

    if (!all && !symbols) {
      targetItems = targetItems.filter((i) => enabledMap[i.code] === true);
    }

    const result: Record<string, ParsedRate | number | null> = {};
    for (const item of targetItems) {
      const rate = this.lastRates[item.code];
      if (!rate) continue;

      let chosen: ParsedRate = rate;
      if (sourceFilter) {
        const quote = rate.consensus?.quotes.find((q) => q.sourceId === sourceFilter);
        if (!quote) continue;
        chosen = {
          ...rate,
          toman: quote.toman,
          rial: quote.toman !== null ? quote.toman * 10 : null,
          usd: quote.usd,
        };
      }

      if (format === 'simple') {
        result[item.code] = chosen.toman !== null ? chosen.toman : chosen.usd;
      } else if (includeSources) {
        result[item.code] = chosen;
      } else {
        const { consensus: _omit, ...slim } = chosen;
        result[item.code] = slim;
      }
    }

    return {
      success: true,
      stale: this.stale,
      unit: 'toman' as const,
      updated_at_utc: this.lastFetchedAt ? this.lastFetchedAt.toISOString() : null,
      updated_at_tehran: this.lastFetchedAtTehran,
      count: Object.keys(result).length,
      rates: result,
    };
  }

  getRateBySymbol(symbol: string): ParsedRate | null {
    const code = symbol.trim().toUpperCase();
    return this.lastRates[code] ?? null;
  }

  getSourcesStatus(): ProviderStatus[] {
    return this.aggregator.getSourcesStatus();
  }

  getArbitrageOpportunities(): ArbitrageOpportunity[] {
    return this.lastArbitrage;
  }

  getCoinBubbles(): CoinBubbleInfo[] {
    return this.lastBubbles;
  }

  resetSourceCircuit(providerId: string): boolean {
    return this.aggregator.resetCircuit(providerId);
  }

  async getHistory(symbol: string, range?: string, source?: string): Promise<HistorySeriesResponse> {
    return this.historyProxy.getHistory(symbol, range, this.lastRates, source);
  }

  getMarketBundle() {
    const sources = this.getSourcesStatus();
    const healthyCount = sources.filter((s) => s.enabled && s.state === 'healthy').length;
    return {
      success: true,
      stale: this.stale,
      unit: 'toman' as const,
      updated_at_utc: this.lastFetchedAt ? this.lastFetchedAt.toISOString() : null,
      updated_at_tehran: this.lastFetchedAtTehran,
      sourcesSummary: {
        total: sources.length,
        enabled: sources.filter((s) => s.enabled).length,
        healthy: healthyCount,
        degraded: sources.filter((s) => s.enabled && s.state === 'degraded').length,
        down: sources.filter((s) => s.enabled && s.state === 'down').length,
      },
      sources,
      count: Object.keys(this.lastRates).length,
      rates: this.lastRates,
      bubbles: this.lastBubbles,
      arbitrage: this.lastArbitrage,
    };
  }

  private getUnitValueInToman(symbol: string): number {
    const code = symbol.trim().toUpperCase();
    if (code === 'TOMAN' || code === 'IRT' || code === 'TMN') return 1;
    if (code === 'RIAL' || code === 'IRR') return 0.1;

    const rate = this.lastRates[code];
    if (!rate) {
      throw new Error(`Symbol "${code}" is not available in current rates`);
    }
    if (rate.toman !== null && rate.toman > 0) {
      return rate.toman;
    }
    if (rate.usd !== null && rate.usd > 0) {
      const usdToman = this.lastRates.USD?.toman ?? this.lastRates.USDT?.toman;
      if (!usdToman || usdToman <= 0) {
        throw new Error('Cannot convert USD-denominated asset without live USD rate');
      }
      return rate.usd * usdToman;
    }
    throw new Error(`No numeric quote available for "${code}"`);
  }

  convert(from: string, to: string, amount: number): ConvertResult {
    if (!Number.isFinite(amount) || amount < 0) {
      throw new Error('Amount must be a non-negative finite number');
    }
    const fromCode = from.trim().toUpperCase();
    const toCode = to.trim().toUpperCase();
    const fromToman = this.getUnitValueInToman(fromCode);
    const toToman = this.getUnitValueInToman(toCode);
    const rate = fromToman / toToman;
    const rawResult = amount * rate;

    const isIranCurrency = ['TOMAN', 'IRT', 'TMN', 'RIAL', 'IRR'].includes(toCode);
    const result = isIranCurrency ? Math.round(rawResult) : Number(rawResult.toFixed(6));

    return {
      from: fromCode,
      to: toCode,
      amount,
      result,
      unitPriceFromToman: fromToman,
      unitPriceToToman: toToman,
      rate: Number(rate.toFixed(8)),
      stale: this.stale,
      updated_at_utc: this.lastFetchedAt ? this.lastFetchedAt.toISOString() : null,
      updated_at_tehran: this.lastFetchedAtTehran,
    };
  }

  getStatus() {
    const config = this.configService.getConfig();
    const sources = this.getSourcesStatus();
    return {
      isFetching: Boolean(this.inflightFetch),
      stale: this.stale,
      lastFetchedAtUtc: this.lastFetchedAt ? this.lastFetchedAt.toISOString() : null,
      lastFetchedAtTehran: this.lastFetchedAtTehran,
      lastError: this.lastError,
      activeNodeUrl: this.activeNodeUrl,
      fetchCount: this.fetchCount,
      successCount: this.successCount,
      failCount: this.failCount,
      totalRatesCount: Object.keys(this.lastRates).length,
      catalogCount: MASTER_ITEMS.length,
      sourcesTotal: sources.length,
      sourcesHealthy: sources.filter((s) => s.enabled && s.state === 'healthy').length,
      scrapeIntervalSeconds: config.scrapeIntervalSeconds,
      autoScrape: config.autoScrape,
      outlierThresholdPercent: config.outlierThresholdPercent,
      tgjuUrl: config.tgjuUrl,
      storage: this.storage.meta,
    };
  }

  hasCatalogItem(code: string): boolean {
    return MASTER_ITEMS_BY_CODE.has(code.trim().toUpperCase());
  }
}
