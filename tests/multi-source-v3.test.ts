import { afterEach, describe, expect, test } from 'bun:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../src/router';
import { createRuntime } from '../src/runtime';
import { filterOutliersAndMedian } from '../src/services/aggregator';
import { computeCoinBubbles } from '../src/services/bubble';
import {
  downsampleOhlcPoints,
  HistoryProxyService,
  parseHistoryRange,
  trimPointsToRange,
} from '../src/services/history';
import {
  abanTetherProvider,
  bit24Provider,
  bitpinProvider,
  okExchangeProvider,
  ramzinexProvider,
  sarmayexProvider,
  tetherLandProvider,
} from '../src/providers/iran-crypto';
import { daricProvider, goldikaProvider, melliGoldProvider } from '../src/providers/iran-gold';
import type { ParsedRate } from '../src/types';

const tempDirs: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir && fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

function createMultiSourceMockFetch(): typeof fetch {
  return (async (input: string | URL | Request) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;

    if (url.includes('tgju.org/ajax.json')) {
      return new Response(
        JSON.stringify({
          current: {
            price_dollar_rl: { p: '850,000', d: '5,000', dp: '0.59', dt: 'high', ts: '2026-12-29 12:00:00' },
            'crypto-tether-irr': { p: '851,000', d: '4,000', dp: '0.47', dt: 'high' },
            geram18: { p: '64,800,000', d: '200,000', dp: '0.31', dt: 'high' },
            sekee: { p: '748,000,000', d: '1,000,000', dp: '0.13', dt: 'high' },
            ons: { p: '2,700.00', d: '10', dp: '0.37', dt: 'high' },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }

    if (url.includes('apiv2.nobitex.ir/market/stats')) {
      return new Response(
        JSON.stringify({
          status: 'ok',
          stats: {
            'usdt-rls': { latest: '850000', bestBuy: '849500', bestSell: '850500', dayChange: '0.50' },
            'btc-rls': { latest: '81000000000', dayChange: '2.10' },
            'btc-usdt': { latest: '95200' },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }

    if (url.includes('api.wallex.ir/v1/markets')) {
      return new Response(
        JSON.stringify({
          result: {
            symbols: {
              USDTTMN: { baseAsset: 'USDT', quoteAsset: 'TMN', stats: { lastPrice: '85500', '24h_ch': 0.7 } },
              BTCTMN: { baseAsset: 'BTC', quoteAsset: 'TMN', stats: { lastPrice: '8150000000', '24h_ch': 2.2 } },
            },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }

    if (url.includes('service.tetherland.ir/api/v5/currencies')) {
      // Inject a wild outlier (999,999 Toman) to confirm MAD outlier filter drops it cleanly.
      return new Response(
        JSON.stringify({
          data: [{ symbol: 'USDT', toman_amount: 999999, price: '1', changes_24h: 0.1 }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }

    if (url.includes('milli.gold')) {
      return new Response(JSON.stringify({ price18: 6495000 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (url.includes('api.wallex.ir/v1/udf/history') || url.includes('apiv2.nobitex.ir/market/udf/history')) {
      return new Response(
        JSON.stringify({
          s: 'ok',
          t: [1735000000, 1735003600, 1735007200],
          o: [840000, 845000, 848000],
          h: [846000, 850000, 852000],
          l: [838000, 843000, 847000],
          c: [845000, 848000, 851000],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }

    return new Response('Unavailable in mock', { status: 503 });
  }) as typeof fetch;
}

describe('Chand Shod? v3.0 Multi-Source Consensus, Quotas, Arbitrage, History & Scalar Docs', () => {
  test('MAD outlier filter drops corrupted spike quotes and computes accurate median', () => {
    const { median, inlierMask } = filterOutliersAndMedian([85000, 85100, 85250, 85500, 999999], 15);
    expect(median).toBe(85175);
    expect(inlierMask).toEqual([true, true, true, true, false]);
  });

  test('computes real Iranian Emami coin intrinsic value and bubble from ONS + USD', () => {
    const bubbles = computeCoinBubbles({
      ONS: {
        code: 'ONS',
        name: 'انس جهانی طلا',
        name_en: 'Gold Ounce',
        category: 'gold',
        subgroup: null,
        unit: 'usd',
        toman: null,
        rial: null,
        usd: 2700,
        change: 0,
        change_percent: 0,
        direction: '',
        high: null,
        low: null,
        market_time: '',
        market_time_fa: '',
        market_time_en: '',
      },
      USD: {
        code: 'USD',
        name: 'دلار',
        name_en: 'US Dollar',
        category: 'fiat',
        subgroup: null,
        unit: 'toman',
        toman: 85000,
        rial: 850000,
        usd: null,
        change: 0,
        change_percent: 0,
        direction: '',
        high: null,
        low: null,
        market_time: '',
        market_time_fa: '',
        market_time_en: '',
      },
      SEKEE: {
        code: 'SEKEE',
        name: 'سکه امامی',
        name_en: 'Emami Coin',
        category: 'coin',
        subgroup: null,
        unit: 'toman',
        toman: 74800000,
        rial: 748000000,
        usd: null,
        change: 0,
        change_percent: 0,
        direction: '',
        high: null,
        low: null,
        market_time: '',
        market_time_fa: '',
        market_time_en: '',
      },
    });
    expect(bubbles.length).toBe(1);
    expect(bubbles[0].code).toBe('SEKEE');
    // 2700 * 85000 / 31.1034768 * 7.3197 ≈ 54,016,287 Toman intrinsic
    expect(bubbles[0].intrinsicToman).toBeGreaterThan(53_000_000);
    expect(bubbles[0].intrinsicToman).toBeLessThan(55_000_000);
    expect(bubbles[0].bubbleToman).toBeGreaterThan(19_000_000);
  });

  test('aggregates multiple mocked providers, flags outlier, ranks arbitrage, serves public endpoints & Scalar /docs', async () => {
    const dataDir = makeTempDir('chandshod-v3-');
    const runtime = await createRuntime({
      driver: 'sqlite',
      dataDir,
      fetchImpl: createMultiSourceMockFetch(),
      rateLimitPerMinute: 100,
      publicRateLimitPerMinute: 50,
    });
    const app = createApp(runtime, { serverless: true });

    // Public market endpoint works without any API key
    const pubRes = await app.request('/api/public/market');
    expect(pubRes.status).toBe(200);
    const pubData = (await pubRes.json()) as {
      rates: Record<string, { toman: number; consensus?: { quotes: Array<{ sourceId: string; isOutlier: boolean }> } }>;
      arbitrage: Array<{ code: string; buySource: { id: string }; sellSource: { id: string }; spreadToman: number }>;
      bubbles: Array<{ code: string }>;
    };

    // USDT median should be 85,100 (median of 85,000 Nobitex, 85,100 TGJU, 85,500 Wallex; 999,999 TetherLand filtered as outlier)
    expect(pubData.rates.USDT.toman).toBe(85100);
    const tlQuote = pubData.rates.USDT.consensus?.quotes.find((q) => q.sourceId === 'tetherland');
    expect(tlQuote?.isOutlier).toBe(true);

    // Arbitrage detects Nobitex (85,000) -> Wallex (85,500)
    const usdtArb = pubData.arbitrage.find((a) => a.code === 'USDT');
    expect(usdtArb?.buySource.id).toBe('nobitex');
    expect(usdtArb?.sellSource.id).toBe('wallex');
    expect(usdtArb?.spreadToman).toBe(500);

    // Public history proxy normalizes Wallex UDF for USDT and exposes accurate availableSources
    const histRes = await app.request('/api/public/history/USDT?range=24H');
    expect(histRes.status).toBe(200);
    const histJson = (await histRes.json()) as {
      available: boolean;
      granularity: string;
      source: string;
      sourceId: string;
      availableSources: Array<{ id: string }>;
      points: Array<{ close: number }>;
    };
    expect(histJson.available).toBe(true);
    expect(histJson.granularity).toBe('intraday');
    expect(histJson.source).toBe('Wallex');
    expect(histJson.sourceId).toBe('wallex');
    expect(histJson.availableSources.map((s) => s.id)).toEqual(['wallex', 'tgju']);
    expect(histJson.points[2].close).toBe(85100);

    // Scalar /docs returns HTML referencing /api/openapi.json, and OpenAPI omits /api/admin & /api/auth
    const docsRes = await app.request('/docs');
    expect(docsRes.status).toBe(200);
    const docsHtml = await docsRes.text();
    expect(docsHtml).toContain('/api/openapi.json');

    const openapiRes = await app.request('/api/openapi.json');
    const spec = (await openapiRes.json()) as { paths: Record<string, unknown> };
    expect('/api/rates' in spec.paths).toBe(true);
    expect('/api/arbitrage' in spec.paths).toBe(true);
    expect('/api/stream' in spec.paths).toBe(true);
    expect('/api/auth/login' in spec.paths).toBe(false);
    expect('/api/admin/backup' in spec.paths).toBe(false);

    await runtime.close();
  });

  test('enforces per-key custom rate limits, expiration, and stream/arbitrage permissions', async () => {
    const dataDir = makeTempDir('chandshod-v3-quotas-');
    const runtime = await createRuntime({
      driver: 'sqlite',
      dataDir,
      fetchImpl: createMultiSourceMockFetch(),
      rateLimitPerMinute: 100,
    });
    const app = createApp(runtime, { serverless: true });

    // Issue key with custom 1 req/min limit and arbitrage disabled
    const limitedKey = await runtime.authService.generateApiKey('Strict Client', {
      rateLimitPerMinute: 1,
      allowArbitrage: false,
      allowStream: false,
    });

    const first = await app.request('/api/rates', { headers: { 'X-API-Key': limitedKey.rawKey } });
    expect(first.status).toBe(200);
    expect(first.headers.get('X-RateLimit-Limit')).toBe('1');

    const second = await app.request('/api/rates', { headers: { 'X-API-Key': limitedKey.rawKey } });
    expect(second.status).toBe(429);

    // Issue key with unlimited quota (0) and no arbitrage/stream access
    const restrictedPermsKey = await runtime.authService.generateApiKey('No Arb Key', {
      rateLimitPerMinute: 0,
      allowArbitrage: false,
      allowStream: false,
    });
    expect(
      (await app.request('/api/arbitrage', { headers: { 'X-API-Key': restrictedPermsKey.rawKey } })).status,
    ).toBe(403);
    expect(
      (await app.request('/api/stream', { headers: { 'X-API-Key': restrictedPermsKey.rawKey } })).status,
    ).toBe(403);

    // Expired key must be rejected with 401
    const expiredKey = await runtime.authService.generateApiKey('Expired Bot', {
      expiresAt: '2020-01-01T00:00:00.000Z',
    });
    expect((await app.request('/api/rates', { headers: { 'X-API-Key': expiredKey.rawKey } })).status).toBe(401);

    await runtime.close();
  });

  test('preserves Nobitex UDF Toman values without 10x shrink and supports 6 ranges + source filtering', async () => {
    expect(parseHistoryRange('24H')).toBe('24H');
    expect(parseHistoryRange('7D')).toBe('7D');
    expect(parseHistoryRange('30D')).toBe('1M');
    expect(parseHistoryRange('1M')).toBe('1M');
    expect(parseHistoryRange('6M')).toBe('6M');
    expect(parseHistoryRange('1Y')).toBe('1Y');
    expect(parseHistoryRange('ALL')).toBe('ALL');

    const mockFetch = (async (input: string | URL | Request) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.includes('apiv2.nobitex.ir/market/udf/history')) {
        return new Response(
          JSON.stringify({
            s: 'ok',
            t: [1798500000, 1798510000],
            o: [14200000000, 14300000000],
            h: [14350000000, 14400000000],
            l: [14150000000, 14250000000],
            c: [14300000000, 14364500015],
          }),
          { status: 200 },
        );
      }
      if (url.includes('api.coingecko.com/api/v3/coins/bitcoin/market_chart')) {
        return new Response(
          JSON.stringify({
            prices: [
              [1798500000000, 49000],
              [1798510000000, 49500],
            ],
          }),
          { status: 200 },
        );
      }
      return new Response('not found', { status: 404 });
    }) as typeof fetch;

    const historyService = new HistoryProxyService(mockFetch);
    const mockRates = {
      USD: { code: 'USD', toman: 290700 } as ParsedRate,
      BTC: { code: 'BTC', toman: 14250000000 } as ParsedRate,
    };

    const nobitexSeries = await historyService.getHistory('BTC', '7D', mockRates, 'nobitex');
    expect(nobitexSeries.available).toBe(true);
    expect(nobitexSeries.sourceId).toBe('nobitex');
    expect(nobitexSeries.points[1].close).toBe(14364500015);
    expect(nobitexSeries.availableSources.map((s) => s.id)).toContain('coingecko');

    const cgSeries = await historyService.getHistory('BTC', '6M', mockRates, 'coingecko');
    expect(cgSeries.available).toBe(true);
    expect(cgSeries.sourceId).toBe('coingecko');
    expect(cgSeries.range).toBe('6M');
    expect(cgSeries.points[1].close).toBe(Math.round(49500 * 290700));
  });

  test('trims daily TGJU history to requested range, shares per-source cache with Auto, and downsamples dense OHLC', async () => {
    let tgjuCalls = 0;
    const baseDay = Date.parse('2026-12-29T12:00:00Z');
    const tgjuRows = Array.from({ length: 16 }, (_, idx) => {
      const dateStr = new Date(baseDay - idx * 86400 * 1000).toISOString().slice(0, 10).replace(/-/g, '/');
      const rial = (2900000 - idx * 10000).toLocaleString('en-US');
      return [rial, rial, rial, rial, '0', '0%', dateStr, '1405/10/08'];
    });

    const mockFetch = (async (input: string | URL | Request) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.includes('api.tgju.org/v1/market/indicator/summary-table-data/')) {
        tgjuCalls += 1;
        return new Response(JSON.stringify({ data: tgjuRows }), { status: 200 });
      }
      return new Response('not found', { status: 404 });
    }) as typeof fetch;

    const historyService = new HistoryProxyService(mockFetch);
    const mockRates = { USD: { code: 'USD', toman: 290000 } as ParsedRate };

    const auto7d = await historyService.getHistory('USD', '7D', mockRates, 'auto');
    const explicit7d = await historyService.getHistory('USD', '7D', mockRates, 'tgju');
    expect(tgjuCalls).toBe(1);
    expect(auto7d.available).toBe(true);
    expect(auto7d.granularity).toBe('daily');
    expect(auto7d.points).toEqual(explicit7d.points);
    expect(auto7d.cachedAtUtc).toBe(explicit7d.cachedAtUtc);

    const spanDays =
      (auto7d.points[auto7d.points.length - 1].time - auto7d.points[0].time) / 86400;
    expect(spanDays).toBeLessThanOrEqual(7.5);
    expect(auto7d.points.length).toBeLessThanOrEqual(8);

    // Downsampling preserves exact min low, max high, first open, and last close
    const dense = Array.from({ length: 1440 }, (_, i) => ({
      time: 1798500000 + i * 60,
      open: 295000 + i,
      high: i === 500 ? 310000 : 296000 + i,
      low: i === 250 ? 280000 : 294000 + i,
      close: 295500 + i,
    }));
    const compact = downsampleOhlcPoints(dense, 180);
    expect(compact.length).toBeLessThanOrEqual(180);
    expect(compact[0].open).toBe(dense[0].open);
    expect(compact[compact.length - 1].close).toBe(dense[dense.length - 1].close);
    expect(Math.max(...compact.map((p) => p.high ?? p.close))).toBe(310000);
    expect(Math.min(...compact.map((p) => p.low ?? p.close))).toBe(280000);

    // Daily 24H fallback keeps recent 7 calendar days rather than 16 days
    const dailyPts = Array.from({ length: 16 }, (_, i) => ({
      time: Math.floor(baseDay / 1000) - (15 - i) * 86400,
      close: 290000 + i * 100,
    }));
    const daily24h = trimPointsToRange(dailyPts, '24H', 'daily');
    expect(daily24h.length).toBe(8);
  });

  test('parses updated schemas, cookie redirects, and host fallbacks for fixed providers', async () => {
    let melliHits = 0;
    const mockFetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      const headers = new Headers(init?.headers);

      if (url === 'https://api.bitpin.ir/api/v1/mkt/tickers/') {
        return new Response('down', { status: 503 });
      }
      if (url === 'https://api.bitpin.org/api/v1/mkt/tickers/') {
        return Response.json([{ symbol: 'USDT_IRT', price: '296851', daily_change_price: 0.83 }]);
      }
      if (url === 'https://api.ramzinex.ir/exchange/api/v1.0/exchange/pairs') {
        return Response.json({
          data: [
            {
              base_currency_symbol: { en: 'usdt' },
              quote_currency_symbol: { en: 'irr' },
              buy: 2969000,
              sell: 2971000,
              is_delist: 0,
              financial: { last24h: { close: 2970000, change_percent: 0.4 } },
            },
          ],
        });
      }
      if (url === 'https://azapi.ok-ex.io/api/v1/asset/otc/tickers') {
        return Response.json([
          { asset: 'USDT', allowBuy: true, allowSell: true, buyAmt: '297000', sellAmt: '296500', priceDollar: '296750', priceChange: '0.2' },
          { asset: 'BTC', allowBuy: true, allowSell: true, buyAmt: '14200000000', sellAmt: '14300000000', priceDollar: '48000', priceChange: '-1.2' },
        ]);
      }
      if (url === 'https://api.abantether.ir/api/v2/manager/coins') {
        return Response.json({
          data: [
            { symbol: 'USDT', coin_type: 'COIN', is_active: true, price_buy: '297400', price_sell: '296000', tether_price: '1', percent_change_24h: '0.5' },
            { symbol: 'AST_BOX', coin_type: 'FUND', is_active: true, price_buy: '100', price_sell: '100' },
          ],
        });
      }
      if (url === 'https://service.tetherland.ir/api/v5/currencies') {
        return new Response('unavailable', { status: 503 });
      }
      if (url === 'https://api.tetherland.ir/currencies') {
        return Response.json({ data: { currencies: { USDT: { price: 296950, diff24d: '0.71' } } } });
      }
      if (url.startsWith('https://pro.bit24.cash/api/v3/markets')) {
        return Response.json({
          data: {
            results: [
              { base_coin: { symbol: 'USDT' }, quote_coin: { symbol: 'IRT' }, each_price: '0', market_24h_information: { last_price: '0', change_percent: '0' } },
              { base_coin: { symbol: 'BTC' }, quote_coin: { symbol: 'IRT' }, each_price: '14250000000', market_24h_information: { last_price: '14250000000', change_percent: '-1.5' } },
            ],
          },
        });
      }
      if (url === 'https://api.bit24.cash/api/v3/mega-menu-coins') {
        return Response.json({
          data: { coins: [{ symbol: 'USDT', price_irt: '296990', price_usd: '1', change: '0.64' }] },
        });
      }
      if (url === 'https://api.sarmayex.com/api/v1/public/currencies') {
        return Response.json({
          data: {
            currencies: [{ symbol: 'USDT', buy_price: '293,541', sell_price: '298,275', sell_price_usd: '1.0000', percent_change_24h: 0.03 }],
          },
        });
      }
      if (url === 'https://api.goldika.ir/api/public/price') {
        return Response.json({ data: { price: { buy: 254345540, sell: 248313630 } } });
      }
      if (url === 'https://apisc.daric.gold/loan/api/v1/User/Collateral/GetGoldlPrice') {
        return Response.json({ Data: { BestBuyPrice: '24938760', BestSellPrice: '25075052' } });
      }
      if (url.startsWith('https://melligold.com/api/v1/exchange/buy-sell-price/')) {
        melliHits += 1;
        if (!headers.get('cookie')?.includes('ar_test=1')) {
          return new Response('', {
            status: 307,
            headers: { Location: url, 'Set-Cookie': 'ar_test=1; Path=/; HttpOnly' },
          });
        }
        return Response.json({ data: { price_buy: 25118856, price_sell: 25118856 } });
      }
      return new Response('not found', { status: 404 });
    }) as typeof fetch;

    const ctx = { fetchImpl: mockFetch, timeoutMs: 3000 };

    const bitpin = await bitpinProvider.fetchQuotes(ctx);
    expect(bitpin[0]).toMatchObject({ code: 'USDT', toman: 296851, changePercent: 0.83 });

    const ramz = await ramzinexProvider.fetchQuotes(ctx);
    expect(ramz[0]).toMatchObject({ code: 'USDT', toman: 297000, buyToman: 296900, sellToman: 297100 });

    const okex = await okExchangeProvider.fetchQuotes(ctx);
    expect(okex.find((q) => q.code === 'USDT')).toMatchObject({ toman: 296750, buyToman: 296500, sellToman: 297000, usd: 1 });
    expect(okex.find((q) => q.code === 'BTC')).toMatchObject({ toman: 14250000000, buyToman: 14200000000, sellToman: 14300000000, usd: 48000 });

    const aban = await abanTetherProvider.fetchQuotes(ctx);
    expect(aban.length).toBe(1);
    expect(aban[0]).toMatchObject({ code: 'USDT', toman: 296700, buyToman: 296000, sellToman: 297400, usd: 1 });

    const tl = await tetherLandProvider.fetchQuotes(ctx);
    expect(tl[0]).toMatchObject({ code: 'USDT', toman: 296950, usd: 1, changePercent: 0.71 });

    const b24 = await bit24Provider.fetchQuotes(ctx);
    expect(b24.find((q) => q.code === 'USDT')).toMatchObject({ toman: 296990, usd: 1, changePercent: 0.64 });
    expect(b24.find((q) => q.code === 'BTC')).toMatchObject({ toman: 14250000000, changePercent: -1.5 });

    const sx = await sarmayexProvider.fetchQuotes(ctx);
    expect(sx[0]).toMatchObject({ code: 'USDT', buyToman: 293541, sellToman: 298275, toman: 295908, usd: 1 });

    const goldika = await goldikaProvider.fetchQuotes(ctx);
    expect(goldika[0]).toMatchObject({ code: 'GERAM18', buyToman: 24831363, sellToman: 25434554, toman: 25132959 });

    const daric = await daricProvider.fetchQuotes(ctx);
    expect(daric[0]).toMatchObject({ code: 'GERAM18', buyToman: 24938760, sellToman: 25075052, toman: 25006906 });

    const melli = await melliGoldProvider.fetchQuotes(ctx);
    expect(melliHits).toBe(2);
    expect(melli[0]).toMatchObject({ code: 'GERAM18', toman: 25118856, buyToman: 25118856, sellToman: 25118856 });
  });
});
