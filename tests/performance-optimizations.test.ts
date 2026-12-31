import { describe, expect, test } from 'bun:test';
import { createApp } from '../src/router';
import { createRuntime } from '../src/runtime';
import { HistoryProxyService } from '../src/services/history';
import { UpstashRedisStorageAdapter } from '../src/storage/upstash';
import type { RatesSnapshot } from '../src/types';

function createMockUpstashFetch(initialSnapshot?: RatesSnapshot) {
  const kv = new Map<string, string>();
  const hashes = new Map<string, Map<string, string>>();
  let lockCount = 0;

  if (initialSnapshot) {
    kv.set('chandshod:v2:snapshot', JSON.stringify(initialSnapshot));
  }

  const mockFetch = (async (_url: string | URL | Request, init?: RequestInit) => {
    const cmd = JSON.parse(String(init?.body || '[]')) as (string | number)[];
    const op = String(cmd[0]).toUpperCase();
    let result: unknown = 'OK';

    if (op === 'PING') {
      result = 'PONG';
    } else if (op === 'SET') {
      const key = String(cmd[1]);
      const val = String(cmd[2]);
      const hasNx = cmd.some((c) => String(c).toUpperCase() === 'NX');
      if (hasNx && kv.has(key)) {
        result = null;
      } else {
        kv.set(key, val);
        if (key.includes(':lock:')) lockCount++;
        result = 'OK';
      }
    } else if (op === 'GET') {
      result = kv.get(String(cmd[1])) ?? null;
    } else if (op === 'DEL') {
      result = kv.delete(String(cmd[1])) ? 1 : 0;
    } else if (op === 'HSET') {
      const h = hashes.get(String(cmd[1])) ?? new Map<string, string>();
      h.set(String(cmd[2]), String(cmd[3]));
      hashes.set(String(cmd[1]), h);
      result = 1;
    } else if (op === 'HGET') {
      result = hashes.get(String(cmd[1]))?.get(String(cmd[2])) ?? null;
    } else if (op === 'HDEL') {
      result = hashes.get(String(cmd[1]))?.delete(String(cmd[2])) ? 1 : 0;
    } else if (op === 'HGETALL') {
      const h = hashes.get(String(cmd[1]));
      result = h ? Object.fromEntries(h.entries()) : {};
    }

    return new Response(JSON.stringify({ result }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as unknown as typeof fetch;

  return { mockFetch, kv, getLockCount: () => lockCount };
}

function makeStaleSnapshot(): RatesSnapshot {
  const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  return {
    fetched_at_utc: tenMinutesAgo,
    fetched_at_tehran: '14:00:00',
    unit: 'toman',
    stale: false,
    count: 1,
    rates: {
      USD: {
        code: 'USD',
        name: 'دلار',
        name_en: 'US Dollar',
        category: 'fiat',
        subgroup: null,
        unit: 'toman',
        toman: 90000,
        rial: 900000,
        usd: 1,
        change: 100,
        change_percent: 0.11,
        direction: 'high',
        high: 90500,
        low: 89500,
        market_time: '14:00:00',
        market_time_fa: '14:00',
        market_time_en: '14:00',
      },
    },
    bubbles: [],
    arbitrage: [],
  };
}

describe('Vercel performance optimizations', () => {
  test('serverless /api/public/market serves cached snapshot immediately via waitUntil SWR and bundles sources', async () => {
    const { mockFetch, kv } = createMockUpstashFetch(makeStaleSnapshot());
    const storage = new UpstashRedisStorageAdapter({
      restUrl: 'https://perf-test.upstash.io',
      restToken: 'test-token',
      fetchImpl: mockFetch,
    });

    let upstreamCalls = 0;
    const slowUpstreamFetch = (async () => {
      upstreamCalls++;
      await new Promise((r) => setTimeout(r, 80));
      return new Response(
        JSON.stringify({
          current: {
            price_dollar_rl: { p: '910,000', d: '1,000', dp: 0.11, dt: 'high', h: '915,000', l: '905,000', ts: '14:05:00' },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as unknown as typeof fetch;

    const runtime = await createRuntime({ storage, fetchImpl: slowUpstreamFetch });
    const scheduled: Promise<unknown>[] = [];
    const app = createApp(runtime, {
      serverless: true,
      getWaitUntil: () => (p) => {
        scheduled.push(p);
      },
      verifyBotId: async () => ({ enabled: false, isHuman: true, isBot: false, isVerifiedBot: false, bypassed: true }),
    });

    // Simulate another serverless instance already holding the distributed refresh lock
    kv.set('chandshod:v2:lock:market_refresh', String(Date.now()));

    const startedAt = performance.now();
    const res = await app.request('/api/public/market');
    const elapsedMs = performance.now() - startedAt;

    expect(res.status).toBe(200);
    expect(elapsedMs).toBeLessThan(60);
    expect(res.headers.get('server-timing')).toContain('total;dur=');

    const json = (await res.json()) as {
      rates: Record<string, { toman: number }>;
      sources?: Array<{ id: string }>;
    };
    expect(json.rates.USD.toman).toBe(90000);
    expect(Array.isArray(json.sources)).toBe(true);
    expect((json.sources?.length ?? 0) > 0).toBe(true);
    expect(scheduled.length).toBe(1);

    await Promise.all(scheduled);
    // Lock was held by another instance, so zero redundant upstream scrapes ran
    expect(upstreamCalls).toBe(0);

    await runtime.close();
  });

  test('/api/public/history/:symbol does not trigger a blocking spot market scrape', async () => {
    const { mockFetch } = createMockUpstashFetch(makeStaleSnapshot());
    const storage = new UpstashRedisStorageAdapter({
      restUrl: 'https://perf-test.upstash.io',
      restToken: 'test-token',
      fetchImpl: mockFetch,
    });

    let spotScrapes = 0;
    let historyFetches = 0;
    const routedFetch = (async (input: string | URL | Request) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.includes('summary-table-data')) {
        historyFetches++;
        return new Response(
          JSON.stringify({
            data: [
              ['890,000', '885,000', '895,000', '892,000', '2,000', '0.2', '2026/12/28', '1405/10/07'],
              ['892,000', '890,000', '902,000', '900,000', '8,000', '0.9', '2026/12/29', '1405/10/08'],
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      spotScrapes++;
      return new Response('{}', { status: 500 });
    }) as unknown as typeof fetch;

    const runtime = await createRuntime({ storage, fetchImpl: routedFetch });
    const app = createApp(runtime, {
      serverless: true,
      verifyBotId: async () => ({ enabled: false, isHuman: true, isBot: false, isVerifiedBot: false, bypassed: true }),
    });

    const res = await app.request('/api/public/history/USD?range=7D');
    expect(res.status).toBe(200);
    expect(res.headers.get('server-timing')).toContain('total;dur=');
    const body = (await res.json()) as { available: boolean; points: unknown[] };
    expect(body.available).toBe(true);
    expect(body.points.length).toBe(2);
    expect(historyFetches).toBe(1);
    expect(spotScrapes).toBe(0);

    await runtime.close();
  });

  test('HistoryProxyService deduplicates concurrent in-flight requests for the same key', async () => {
    let calls = 0;
    const mockFetch = (async () => {
      calls++;
      await new Promise((r) => setTimeout(r, 25));
      return new Response(
        JSON.stringify({
          data: [
            ['890,000', '885,000', '895,000', '892,000', '2,000', '0.2', '2026/12/28', '1405/10/07'],
            ['892,000', '890,000', '902,000', '900,000', '8,000', '0.9', '2026/12/29', '1405/10/08'],
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as unknown as typeof fetch;

    const svc = new HistoryProxyService(mockFetch);
    const [a, b, c] = await Promise.all([
      svc.getHistory('USD', '7D', {}, 'tgju'),
      svc.getHistory('USD', '7D', {}, 'tgju'),
      svc.getHistory('USD', '7D', {}, 'tgju'),
    ]);

    expect(calls).toBe(1);
    expect(a.points.length).toBe(2);
    expect(b.points.length).toBe(2);
    expect(c.points.length).toBe(2);
  });
});
