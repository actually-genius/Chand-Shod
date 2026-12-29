import { EventEmitter } from 'node:events';
import { ALLOWED_TGJU_URLS, MASTER_ITEMS, MASTER_ITEMS_BY_CODE } from '../catalog/items.ts';
import type { ParsedRate, RatesSnapshot, StorageAdapter } from '../types.ts';
import type { ConfigService } from './config.ts';
import type { LoggerService } from './logger.ts';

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

  private lastRates: Record<string, ParsedRate> = {};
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
  }

  async init(): Promise<void> {
    const cached = await this.storage.getSnapshot();
    if (cached && cached.rates && Object.keys(cached.rates).length > 0) {
      this.lastRates = cached.rates;
      this.stale = cached.stale !== undefined ? cached.stale : true;
      this.lastFetchedAt = cached.fetched_at_utc ? new Date(cached.fetched_at_utc) : null;
      this.lastFetchedAtTehran = cached.fetched_at_tehran || null;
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

  private async fetchCryptoGramTokens(timeoutMs: number): Promise<Partial<Record<'GRAM1' | 'GRAM2' | 'TON', GramTokenQuote>> | null> {
    try {
      const res = await this.fetchImpl('https://www.tgju.org/crypto', {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml',
        },
        signal: AbortSignal.timeout(Math.min(timeoutMs, 8000)),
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

    this.logger.info(`Fetching rates from TGJU (${primaryUrl})`);

    try {
      const cryptoGramPromise = this.fetchCryptoGramTokens(timeoutMs);
      const { current, nodeUrl } = await this.fetchAjaxWithFailover(primaryUrl, timeoutMs);
      this.activeNodeUrl = nodeUrl;

      const liveGrams = await cryptoGramPromise;
      if (liveGrams) {
        if (liveGrams.GRAM1) this.cryptoGramTokens.GRAM1 = liveGrams.GRAM1;
        if (liveGrams.GRAM2) this.cryptoGramTokens.GRAM2 = liveGrams.GRAM2;
        if (liveGrams.TON) this.cryptoGramTokens.TON = liveGrams.TON;
      }

      const now = new Date();
      const tehranStamp = this.logger.getTehranTime(now);
      const parsedRates = this.parseCurrentMap(current, tehranStamp);

      if (!parsedRates.USD) {
        throw new Error('USD rate missing from parsed TGJU response');
      }

      const elapsed = Date.now() - startedAt;
      this.lastRates = parsedRates;
      this.stale = false;
      this.lastFetchedAt = now;
      this.lastFetchedAtTehran = tehranStamp;
      this.lastError = null;
      this.successCount++;

      await this.saveSnapshot();

      const lineSummary = this.formatSummaryLine(this.lastRates, false);
      this.logger.success(
        `Fetch succeeded (${elapsed}ms, ${Object.keys(this.lastRates).length} items via ${new URL(nodeUrl).host}): ${lineSummary}`,
      );

      this.emit('ratesUpdated', {
        rates: this.lastRates,
        stale: false,
        updatedAt: this.lastFetchedAt,
        timeTehran: this.lastFetchedAtTehran,
      });

      return this.lastRates;
    } catch (err) {
      const message = (err as Error).message;
      this.failCount++;
      this.lastError = message;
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
        const parsedH = item.unit === 'usd' ? Number.parseFloat(rawH) : Math.floor(Number.parseInt(rawH, 10) / 10);
        if (Number.isFinite(parsedH)) highVal = parsedH;
      }
      if (node.l) {
        const rawL = String(node.l).replace(/,/g, '').trim();
        const parsedL = item.unit === 'usd' ? Number.parseFloat(rawL) : Math.floor(Number.parseInt(rawL, 10) / 10);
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

  // On-demand stale-while-revalidate for serverless runtimes (Vercel Functions).
  async ensureFreshRates(waitUntil?: (promise: Promise<unknown>) => void): Promise<void> {
    const config = this.configService.getConfig();
    const ttlMs = (config.scrapeIntervalSeconds || 60) * 1000;

    if (Object.keys(this.lastRates).length === 0) {
      await this.init();
    }

    const hasRates = Object.keys(this.lastRates).length > 0;
    const ageMs = this.lastFetchedAt ? Date.now() - this.lastFetchedAt.getTime() : Number.POSITIVE_INFINITY;

    if (hasRates && ageMs < ttlMs && !this.stale) {
      return;
    }

    // Reload shared storage snapshot first in case another serverless instance just refreshed.
    if (this.storage.meta.driver === 'upstash') {
      const shared = await this.storage.getSnapshot();
      if (shared?.fetched_at_utc && shared.rates && Object.keys(shared.rates).length > 0) {
        const sharedAge = Date.now() - new Date(shared.fetched_at_utc).getTime();
        if (sharedAge < ttlMs && !shared.stale) {
          this.lastRates = shared.rates;
          this.stale = false;
          this.lastFetchedAt = new Date(shared.fetched_at_utc);
          this.lastFetchedAtTehran = shared.fetched_at_tehran;
          return;
        }
      }
    }

    if (hasRates && ageMs < ttlMs * 5 && waitUntil) {
      waitUntil(this.fetch());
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
    this.logger.info(`Starting background scraper loop (interval: ${intervalSec}s)`);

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
    const { all = false, category = null, symbols = null, format = 'full' } = options;
    const config = this.configService.getConfig();
    const enabledMap = config.enabledItems || {};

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
      if (format === 'simple') {
        result[item.code] = rate.toman !== null ? rate.toman : rate.usd;
      } else {
        result[item.code] = rate;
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
      const usdToman = this.lastRates.USD?.toman;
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

    // Round cleanly: integer for Toman/Rial, up to 6 decimals for crypto/gold/USD.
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
      scrapeIntervalSeconds: config.scrapeIntervalSeconds,
      autoScrape: config.autoScrape,
      tgjuUrl: config.tgjuUrl,
      storage: this.storage.meta,
    };
  }

  hasCatalogItem(code: string): boolean {
    return MASTER_ITEMS_BY_CODE.has(code.trim().toUpperCase());
  }
}
