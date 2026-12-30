import { afterEach, describe, expect, test } from 'bun:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../src/router';
import { createRuntime } from '../src/runtime';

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

const MOCK_TGJU_JSON = {
  current: {
    price_dollar_rl: { p: '820,000', h: '825,000', l: '815,000', d: '5,000', dp: '0.61', dt: 'high', ts: '2026-12-29 12:00:00', t: '۱۲:۰۰', t_en: '12:00' },
    price_eur: { p: '890,000', h: '895,000', l: '885,000', d: '2,000', dp: '0.22', dt: 'high', ts: '2026-12-29 12:00:00', t: '۱۲:۰۰', t_en: '12:00' },
    'crypto-bitcoin-irr': { p: '78,000,000,000', h: '78,500,000,000', l: '77,000,000,000', d: '500,000,000', dp: '0.64', dt: 'high', ts: '2026-12-29 12:00:00' },
    'crypto-bitcoin': { p: '95,121.50' },
    geram18: { p: '52,000,000', h: '52,500,000', l: '51,500,000', d: '400,000', dp: '0.78', dt: 'high', ts: '2026-12-29 12:00:00' },
    sekee: { p: '560,000,000', h: '565,000,000', l: '555,000,000', d: '3,000,000', dp: '0.54', dt: 'high', ts: '2026-12-29 12:00:00' },
    ons: { p: '2,650.50', h: '2,660.00', l: '2,640.00', d: '10.50', dp: '0.40', dt: 'high', ts: '2026-12-29 12:00:00' },
  },
};

function createMockFetch(failPrimaryNode = false): typeof fetch {
  return (async (input: string | URL | Request) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (url.includes('tgju.org/crypto')) {
      return new Response('<html></html>', { status: 200 });
    }
    if (failPrimaryNode && url.includes('call4.tgju.org')) {
      return new Response('Upstream error', { status: 503 });
    }
    if (url.includes('tgju.org/ajax.json')) {
      return new Response(JSON.stringify(MOCK_TGJU_JSON), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response('Not found', { status: 404 });
  }) as typeof fetch;
}

describe('REST API, multi-node failover, converter, and security hardening', () => {
  test('fails over across official TGJU nodes and serves backward-compatible rates, single symbol, and converter', async () => {
    const dataDir = makeTempDir('chandshod-api-');
    const runtime = await createRuntime({
      driver: 'sqlite',
      dataDir,
      fetchImpl: createMockFetch(true),
      rateLimitPerMinute: 100,
    });
    const app = createApp(runtime, { serverless: true });
    const issued = await runtime.authService.generateApiKey('API Test Client');

    // Public health and OpenAPI work without API key
    const healthRes = await app.request('/api/health');
    expect(healthRes.status).toBe(200);
    const health = (await healthRes.json()) as { ok: boolean; storage: string; persistent: boolean };
    expect(health.ok).toBe(true);
    expect(health.storage).toBe('sqlite');
    expect(health.persistent).toBe(true);

    const openapiRes = await app.request('/api/openapi.json');
    expect(openapiRes.status).toBe(200);

    // Unauthenticated /api/rates must reject with 401
    const unauthRes = await app.request('/api/rates');
    expect(unauthRes.status).toBe(401);

    // Authenticated /api/rates triggers serverless on-demand failover scrape (call4 -> call1)
    const ratesRes = await app.request('/api/rates?symbols=USD,BTC,SEKEE&format=full', {
      headers: { 'X-API-Key': issued.rawKey },
    });
    expect(ratesRes.status).toBe(200);
    expect(ratesRes.headers.get('X-RateLimit-Limit')).toBe('100');
    const ratesJson = (await ratesRes.json()) as {
      success: boolean;
      stale: boolean;
      count: number;
      rates: Record<string, { toman: number; usd: number | null; category: string }>;
    };
    expect(ratesJson.success).toBe(true);
    expect(ratesJson.stale).toBe(false);
    expect(ratesJson.count).toBe(3);
    expect(ratesJson.rates.USD.toman).toBe(82000);
    expect(ratesJson.rates.BTC.usd).toBe(95121.5);
    expect(ratesJson.rates.SEKEE.category).toBe('coin');

    // Simple format & category=coin filter
    const coinRes = await app.request(`/api/rates?category=coin&format=simple&api_key=${issued.rawKey}`);
    const coinJson = (await coinRes.json()) as { rates: Record<string, number> };
    expect(coinJson.rates.SEKEE).toBe(56000000);

    // Single symbol endpoint
    const usdRes = await app.request('/api/rates/USD', {
      headers: { Authorization: `Bearer ${issued.rawKey}` },
    });
    expect(usdRes.status).toBe(200);
    const usdJson = (await usdRes.json()) as { rate: { toman: number } };
    expect(usdJson.rate.toman).toBe(82000);

    // Asset converter endpoint (100 USD -> TOMAN = 8,200,000)
    const convRes = await app.request('/api/convert?from=USD&to=TOMAN&amount=100', {
      headers: { 'X-API-Key': issued.rawKey },
    });
    expect(convRes.status).toBe(200);
    const convJson = (await convRes.json()) as { result: number };
    expect(convJson.result).toBe(8200000);

    // USD-denominated asset conversion (1 ONS -> TOMAN = 2650.5 * 82000)
    const onsRes = await app.request('/api/convert?from=ONS&to=TOMAN&amount=1', {
      headers: { 'X-API-Key': issued.rawKey },
    });
    const onsJson = (await onsRes.json()) as { result: number };
    expect(onsJson.result).toBe(217341000);

    await runtime.close();
  });

  test('blocks SSRF on tgjuUrl, locks out login brute-force attempts, and hides default password hints', async () => {
    const dataDir = makeTempDir('chandshod-sec-');
    const runtime = await createRuntime({
      driver: 'sqlite',
      dataDir,
      fetchImpl: createMockFetch(false),
      loginMaxFailures: 3,
      rateLimitPerMinute: 2,
    });
    const app = createApp(runtime, { serverless: false });

    // 3 failed logins return 401 with zero mention of "admin"
    for (let i = 0; i < 3; i++) {
      const badLogin = await app.request('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '203.0.113.9' },
        body: JSON.stringify({ password: 'wrong-password' }),
      });
      expect(badLogin.status).toBe(401);
      const errBody = (await badLogin.json()) as { error: string };
      expect(errBody.error.toLowerCase()).not.toContain('default');
      expect(errBody.error.toLowerCase()).not.toContain('admin');
    }

    // 4th attempt triggers 429 lockout
    const locked = await app.request('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '203.0.113.9' },
      body: JSON.stringify({ password: 'admin' }),
    });
    expect(locked.status).toBe(429);

    // Valid login from a different IP succeeds
    const goodLogin = await app.request('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '198.51.100.4' },
      body: JSON.stringify({ password: 'admin' }),
    });
    expect(goodLogin.status).toBe(200);
    const { sessionToken } = (await goodLogin.json()) as { sessionToken: string };

    // SSRF attempt via POST /api/config must be rejected
    const ssrfRes = await app.request('/api/config', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${sessionToken}`,
      },
      body: JSON.stringify({ tgjuUrl: 'http://169.254.169.254/latest/meta-data/' }),
    });
    expect(ssrfRes.status).toBe(400);

    // Per-API-key rate limit enforced after 2 requests
    const key = await runtime.authService.generateApiKey('Limited Bot');
    expect((await app.request('/api/rates', { headers: { 'X-API-Key': key.rawKey } })).status).toBe(200);
    expect((await app.request('/api/rates', { headers: { 'X-API-Key': key.rawKey } })).status).toBe(200);
    const throttled = await app.request('/api/rates', { headers: { 'X-API-Key': key.rawKey } });
    expect(throttled.status).toBe(429);

    await runtime.close();
  });

  test('disabling and re-enabling a currency via POST /api/config controls GET /api/rates', async () => {
    const dataDir = makeTempDir('chandshod-toggle-');
    const runtime = await createRuntime({
      driver: 'sqlite',
      dataDir,
      fetchImpl: createMockFetch(false),
    });
    const app = createApp(runtime, { serverless: true });
    const sessionToken = await runtime.authService.createSession();
    const authHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${sessionToken}`,
    };

    // Initially USD is enabled and returned by default GET /api/rates
    const before = (await (await app.request('/api/rates', { headers: authHeaders })).json()) as {
      rates: Record<string, unknown>;
    };
    expect('USD' in before.rates).toBe(true);

    // Disable USD via POST /api/config
    const disableRes = await app.request('/api/config', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ itemCode: 'USD', enabled: false }),
    });
    expect(disableRes.status).toBe(200);

    const afterDisable = (await (await app.request('/api/rates', { headers: authHeaders })).json()) as {
      rates: Record<string, unknown>;
    };
    expect('USD' in afterDisable.rates).toBe(false);

    // Re-enable USD via POST /api/config
    const enableRes = await app.request('/api/config', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ itemCode: 'USD', enabled: true }),
    });
    expect(enableRes.status).toBe(200);

    const afterEnable = (await (await app.request('/api/rates', { headers: authHeaders })).json()) as {
      rates: Record<string, unknown>;
    };
    expect('USD' in afterEnable.rates).toBe(true);

    await runtime.close();
  });

  test('enforces BotID on /api/public/* and /api/auth/login without breaking verified bots or API-key routes', async () => {
    const dataDir = makeTempDir('chandshod-botid-');
    const runtime = await createRuntime({
      driver: 'sqlite',
      dataDir,
      fetchImpl: createMockFetch(false),
    });

    let verdict = {
      enabled: true,
      isHuman: false,
      isBot: true,
      isVerifiedBot: false,
      bypassed: false,
    };

    const app = createApp(runtime, {
      serverless: true,
      verifyBotId: async () => verdict,
    });

    // Unverified bot blocked on /api/public/* and /api/auth/login with no-store
    const blockedMarket = await app.request('/api/public/market');
    expect(blockedMarket.status).toBe(403);
    expect(blockedMarket.headers.get('Cache-Control')).toBe('no-store');

    const blockedSources = await app.request('/api/public/sources');
    expect(blockedSources.status).toBe(403);

    const blockedHistory = await app.request('/api/public/history/USD');
    expect(blockedHistory.status).toBe(403);

    const blockedLogin = await app.request('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'admin' }),
    });
    expect(blockedLogin.status).toBe(403);

    // Developer API with API key is unaffected by BotID
    const key = await runtime.authService.generateApiKey('Programmatic Client');
    const apiRates = await app.request('/api/rates', {
      headers: { 'X-API-Key': key.rawKey },
    });
    expect(apiRates.status).toBe(200);

    // Verified search bot is allowed on /api/public/*, still blocked on /api/auth/login
    verdict = {
      enabled: true,
      isHuman: false,
      isBot: true,
      isVerifiedBot: true,
      bypassed: false,
    };
    const verifiedMarket = await app.request('/api/public/market');
    expect(verifiedMarket.status).toBe(200);

    const verifiedLogin = await app.request('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'admin' }),
    });
    expect(verifiedLogin.status).toBe(403);

    // Human request passes both public endpoints and admin login
    verdict = {
      enabled: true,
      isHuman: true,
      isBot: false,
      isVerifiedBot: false,
      bypassed: false,
    };
    const humanLogin = await app.request('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'admin' }),
    });
    expect(humanLogin.status).toBe(200);

    await runtime.close();
  });
});
