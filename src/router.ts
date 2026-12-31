import { Scalar } from '@scalar/hono-api-reference';
import { Hono, type Context } from 'hono';
import { cors } from 'hono/cors';
import { streamSSE } from 'hono/streaming';
import { ALLOWED_TGJU_URLS } from './catalog/items';
import { buildOpenApiSpec } from './openapi';
import type { AppRuntime } from './runtime';
import {
  SESSION_COOKIE_NAME,
  buildClearSessionCookieHeader,
  buildSessionCookieHeader,
  parseCookieHeader,
} from './services/auth';
import { createBotIdVerifier, type BotIdVerifier } from './services/botid';
import type { PublicApiKey } from './types';
import { isServerlessRuntime } from './utils/paths';

export interface CreateAppOptions {
  serverless?: boolean;
  onConfigUpdated?: () => void;
  getWaitUntil?: (c: Context) => ((promise: Promise<unknown>) => void) | undefined;
  verifyBotId?: BotIdVerifier;
}

const DIRECTION_A_SCALAR_CSS = `
  .dark-mode {
    --scalar-color-1: #f4f4f6;
    --scalar-color-2: #a1a1aa;
    --scalar-color-3: #71717a;
    --scalar-color-accent: #eab308;
    --scalar-background-1: #0a0a0c;
    --scalar-background-2: #121317;
    --scalar-background-3: #181a20;
    --scalar-background-accent: rgba(234, 179, 8, 0.12);
    --scalar-border-color: #242731;
  }
  .light-mode {
    --scalar-color-1: #121214;
    --scalar-color-2: #57534e;
    --scalar-color-3: #78716c;
    --scalar-color-accent: #9a5b04;
    --scalar-background-1: #f8f7f4;
    --scalar-background-2: #ffffff;
    --scalar-background-3: #f1efea;
    --scalar-background-accent: rgba(154, 91, 4, 0.1);
    --scalar-border-color: #e2dfd7;
  }
  :root {
    --scalar-font: 'Outfit', 'Vazirmatn', system-ui, -apple-system, sans-serif;
    --scalar-font-code: 'JetBrains Mono', 'Vazirmatn', ui-monospace, monospace;
  }
`;

function getClientIp(c: Context): string {
  const cf = c.req.header('cf-connecting-ip');
  if (cf) return cf.trim();
  const forwarded = c.req.header('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  const real = c.req.header('x-real-ip');
  if (real) return real.trim();
  return 'local';
}

function isSecureRequest(c: Context): boolean {
  const proto = c.req.header('x-forwarded-proto');
  if (proto) return proto.split(',')[0].trim() === 'https';
  return c.req.url.startsWith('https://');
}

function extractSessionToken(c: Context): string | null {
  const cookies = parseCookieHeader(c.req.header('cookie'));
  if (cookies[SESSION_COOKIE_NAME]) {
    return cookies[SESSION_COOKIE_NAME];
  }
  const authHeader = c.req.header('authorization')?.trim();
  // Never confuse Bearer csk_... API keys with WebUI session tokens.
  if (authHeader?.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token && !token.startsWith('csk_')) {
      return token;
    }
  }
  return null;
}

function extractApiKeyCandidate(c: Context): string | null {
  const headerKey = c.req.header('x-api-key')?.trim();
  if (headerKey) return headerKey;

  const authHeader = c.req.header('authorization')?.trim();
  if (authHeader?.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }

  return c.req.query('api_key') || c.req.query('key') || c.req.query('apiKey') || null;
}

export function createApp(runtime: AppRuntime, options: CreateAppOptions = {}) {
  const app = new Hono();
  const serverlessMode = options.serverless ?? isServerlessRuntime();
  const verifyBotId = options.verifyBotId ?? createBotIdVerifier(runtime.logger);

  const corsOriginsRaw = process.env.CORS_ORIGINS?.trim() || '*';
  const allowedOrigins =
    corsOriginsRaw === '*'
      ? '*'
      : corsOriginsRaw
          .split(',')
          .map((o) => o.trim())
          .filter(Boolean);

  app.use(
    '/api/*',
    cors({
      origin: (origin) => {
        if (allowedOrigins === '*') return origin || '*';
        return allowedOrigins.includes(origin) ? origin : '';
      },
      allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'],
      allowHeaders: ['Content-Type', 'Authorization', 'X-API-Key'],
      exposeHeaders: ['X-RateLimit-Limit', 'X-RateLimit-Remaining', 'X-RateLimit-Reset'],
      credentials: allowedOrigins !== '*',
    }),
  );

  app.use('*', async (c, next) => {
    await next();
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('Referrer-Policy', 'no-referrer');
    if (!c.req.path.startsWith('/embed')) {
      c.header('X-Frame-Options', 'DENY');
    }
  });

  // Track active SSE subscribers separately for admin console, developer stream, and public live ticker.
  const adminSseSubscribers = new Set<(event: string, data: unknown) => void>();
  const marketSseSubscribers = new Set<(event: string, data: unknown) => void>();

  const broadcastAdminSSE = (event: string, data: unknown) => {
    for (const send of adminSseSubscribers) {
      try {
        send(event, data);
      } catch {
        adminSseSubscribers.delete(send);
      }
    }
  };

  const broadcastMarketSSE = (event: string, data: unknown) => {
    for (const send of marketSseSubscribers) {
      try {
        send(event, data);
      } catch {
        marketSseSubscribers.delete(send);
      }
    }
  };

  runtime.logger.on('log', (entry) => broadcastAdminSSE('log', entry));
  runtime.logger.on('cleared', () => broadcastAdminSSE('logs_cleared', {}));
  runtime.scraperService.on('ratesUpdated', (payload) => {
    broadcastAdminSSE('rates_updated', payload);
    broadcastMarketSSE('rates_updated', payload);
  });
  runtime.scraperService.on('scrapeError', (payload) => broadcastAdminSSE('scrape_error', payload));

  async function requireWebAuth(c: Context): Promise<Response | null> {
    const token = extractSessionToken(c);
    const valid = await runtime.authService.isValidSession(token);
    if (!valid) {
      return c.json(
        {
          success: false,
          error: 'Authentication required. Please sign in to access the admin console.',
        },
        401,
      );
    }
    return null;
  }

  async function requireApiOrSession(
    c: Context,
  ): Promise<{ errorResponse: Response | null; actorId: string; apiKey: PublicApiKey | null }> {
    const token = extractSessionToken(c);
    if (await runtime.authService.isValidSession(token)) {
      return { errorResponse: null, actorId: 'session', apiKey: null };
    }

    const candidate = extractApiKeyCandidate(c);
    if (candidate) {
      const validKey = await runtime.authService.verifyApiKey(candidate, options.getWaitUntil?.(c));
      if (validKey) {
        const limitCheck = runtime.apiKeyLimiter.check(
          validKey.id,
          true,
          Date.now(),
          validKey.rateLimitPerMinute,
        );
        if (limitCheck.limit > 0) {
          c.header('X-RateLimit-Limit', String(limitCheck.limit));
          c.header('X-RateLimit-Remaining', String(limitCheck.remaining));
          c.header('X-RateLimit-Reset', String(limitCheck.resetAtSeconds));
        }
        if (!limitCheck.allowed) {
          c.header('Retry-After', String(limitCheck.retryAfterSeconds));
          return {
            errorResponse: c.json(
              {
                success: false,
                error: `Rate limit exceeded. Retry in ${limitCheck.retryAfterSeconds} seconds.`,
              },
              429,
            ),
            actorId: validKey.id,
            apiKey: validKey,
          };
        }
        return { errorResponse: null, actorId: validKey.id, apiKey: validKey };
      }
    }

    return {
      errorResponse: c.json(
        {
          success: false,
          error:
            "API key required, expired, or invalid. Provide a valid key via 'X-API-Key' header, 'Authorization: Bearer <key>', or '?api_key=<key>' query parameter.",
        },
        401,
      ),
      actorId: 'anonymous',
      apiKey: null,
    };
  }

  function checkPublicIpLimit(c: Context): Response | null {
    const ip = getClientIp(c);
    const check = runtime.publicIpLimiter.check(`pub:${ip}`, true);
    if (check.limit > 0) {
      c.header('X-RateLimit-Limit', String(check.limit));
      c.header('X-RateLimit-Remaining', String(check.remaining));
      c.header('X-RateLimit-Reset', String(check.resetAtSeconds));
    }
    if (!check.allowed) {
      c.header('Retry-After', String(check.retryAfterSeconds));
      return c.json(
        {
          success: false,
          error: `Public rate limit reached. Retry in ${check.retryAfterSeconds} seconds or request a dedicated API key.`,
        },
        429,
      );
    }
    return null;
  }

  async function enforceBotId(
    c: Context,
    opts: { allowVerifiedBots: boolean; errorMessage: string },
  ): Promise<Response | null> {
    const verdict = await verifyBotId();
    if (!verdict.isBot) return null;
    if (opts.allowVerifiedBots && verdict.isVerifiedBot) return null;

    c.header('Cache-Control', 'no-store');
    return c.json(
      {
        success: false,
        error: opts.errorMessage,
      },
      403,
    );
  }

  let lastConfigSyncMs = Date.now();
  const CONFIG_SYNC_TTL_MS = 30_000;

  async function syncSharedConfig(force = false) {
    if (serverlessMode && runtime.storage.meta.driver === 'upstash') {
      const now = Date.now();
      if (!force && now - lastConfigSyncMs < CONFIG_SYNC_TTL_MS) {
        return;
      }
      lastConfigSyncMs = now;
      await runtime.configService.reload();
    }
  }

  // Scalar interactive API documentation page (/docs) themed in Direction A
  app.get(
    '/docs',
    Scalar({
      url: '/api/openapi.json',
      pageTitle: 'Chand Shod? API Documentation',
      favicon: '/favicon.svg',
      darkMode: true,
      showDeveloperTools: 'never',
      theme: 'none',
      customCss: DIRECTION_A_SCALAR_CSS,
      hideClientButton: false,
      defaultHttpClient: {
        targetKey: 'shell',
        clientKey: 'curl',
      },
    }),
  );

  // Public healthcheck for Docker HEALTHCHECK, uptime monitors, and Vercel
  app.get('/api/health', (c) => {
    const status = runtime.scraperService.getStatus();
    return c.json({
      ok: true,
      status: status.stale && status.totalRatesCount === 0 ? 'warming' : 'healthy',
      version: '3.0.0',
      runtime: serverlessMode ? 'serverless' : 'daemon',
      storage: runtime.storage.meta.driver,
      persistent: runtime.storage.meta.persistent,
      stale: status.stale,
      ratesCount: status.totalRatesCount,
      sourcesTotal: status.sourcesTotal,
      sourcesHealthy: status.sourcesHealthy,
      lastFetchedAtUtc: status.lastFetchedAtUtc,
      uptimeSeconds: Math.floor((Date.now() - runtime.startedAtMs) / 1000),
    });
  });

  app.get('/api/openapi.json', (c) => {
    const origin = new URL(c.req.url).origin;
    return c.json(buildOpenApiSpec(origin));
  });

  // =========================================================================
  // Public Website Endpoints (IP rate-limited, BotID protected on Vercel, zero API key)
  // =========================================================================
  app.get('/api/public/market', async (c) => {
    const botErr = await enforceBotId(c, {
      allowVerifiedBots: true,
      errorMessage: 'Automated access denied. For programmatic access, use /api/rates with an API key.',
    });
    if (botErr) return botErr;

    const limitErr = checkPublicIpLimit(c);
    if (limitErr) return limitErr;

    const startedAt = performance.now();
    try {
      if (serverlessMode) {
        await Promise.all([
          syncSharedConfig(),
          runtime.scraperService.ensureFreshRates(options.getWaitUntil?.(c)),
        ]);
      } else {
        await syncSharedConfig();
      }
      c.header('Cache-Control', 'public, max-age=10, stale-while-revalidate=30');
      c.header('Server-Timing', `total;dur=${(performance.now() - startedAt).toFixed(1)}`);
      return c.json(runtime.scraperService.getMarketBundle());
    } catch (err) {
      return c.json({ success: false, error: (err as Error).message }, 500);
    }
  });

  app.get('/api/public/sources', async (c) => {
    const botErr = await enforceBotId(c, {
      allowVerifiedBots: true,
      errorMessage: 'Automated access denied. For programmatic access, use /api/sources with an API key.',
    });
    if (botErr) return botErr;

    const limitErr = checkPublicIpLimit(c);
    if (limitErr) return limitErr;

    const startedAt = performance.now();
    if (serverlessMode) {
      await Promise.all([
        syncSharedConfig(),
        runtime.scraperService.ensureFreshRates(options.getWaitUntil?.(c)),
      ]);
    } else {
      await syncSharedConfig();
    }
    const sources = runtime.scraperService.getSourcesStatus();
    c.header('Cache-Control', 'public, max-age=10, stale-while-revalidate=30');
    c.header('Server-Timing', `total;dur=${(performance.now() - startedAt).toFixed(1)}`);
    return c.json({
      success: true,
      total: sources.length,
      healthy: sources.filter((s) => s.enabled && s.state === 'healthy').length,
      sources,
    });
  });

  app.get('/api/public/history/:symbol', async (c) => {
    const botErr = await enforceBotId(c, {
      allowVerifiedBots: true,
      errorMessage: 'Automated access denied. For programmatic access, use /api/history/:symbol with an API key.',
    });
    if (botErr) return botErr;

    const limitErr = checkPublicIpLimit(c);
    if (limitErr) return limitErr;

    const startedAt = performance.now();
    try {
      if (serverlessMode) {
        await runtime.scraperService.ensureRatesLoaded();
      }
      const symbol = c.req.param('symbol');
      const range = c.req.query('range');
      const source = c.req.query('source');
      const series = await runtime.scraperService.getHistory(symbol, range, source);
      c.header('Cache-Control', 'public, max-age=60, stale-while-revalidate=120');
      c.header('Server-Timing', `total;dur=${(performance.now() - startedAt).toFixed(1)}`);
      return c.json({ success: true, ...series });
    } catch (err) {
      return c.json({ success: false, error: (err as Error).message }, 500);
    }
  });

  app.get('/api/public/stream', async (c) => {
    const limitErr = checkPublicIpLimit(c);
    if (limitErr) return limitErr;

    c.header('Cache-Control', 'no-cache');
    c.header('X-Accel-Buffering', 'no');

    return streamSSE(c, async (stream) => {
      await stream.writeSSE({
        event: 'connected',
        data: JSON.stringify(runtime.scraperService.getMarketBundle()),
      });

      let closed = false;
      const push = (event: string, data: unknown) => {
        if (closed) return;
        void stream.writeSSE({ event, data: JSON.stringify(data) }).catch(() => {
          closed = true;
          marketSseSubscribers.delete(push);
        });
      };

      marketSseSubscribers.add(push);
      stream.onAbort(() => {
        closed = true;
        marketSseSubscribers.delete(push);
      });

      const maxHeartbeats = serverlessMode ? 2 : Number.POSITIVE_INFINITY;
      let count = 0;
      while (!closed && count < maxHeartbeats) {
        await stream.sleep(25000);
        if (closed) break;
        count++;
        await stream.writeSSE({ event: 'ping', data: String(Date.now()) });
      }
      marketSseSubscribers.delete(push);
    });
  });

  // =========================================================================
  // Developer & Bot API (strictly API-key or admin-session protected)
  // =========================================================================
  app.get('/api/rates', async (c) => {
    const { errorResponse } = await requireApiOrSession(c);
    if (errorResponse) return errorResponse;

    const startedAt = performance.now();
    try {
      if (serverlessMode) {
        await Promise.all([
          syncSharedConfig(),
          runtime.scraperService.ensureFreshRates(options.getWaitUntil?.(c)),
        ]);
      } else {
        await syncSharedConfig();
      }
      const all = c.req.query('all');
      const category = c.req.query('category') ?? null;
      const symbols = c.req.query('symbols') ?? null;
      const format = c.req.query('format') === 'simple' ? 'simple' : 'full';
      const includeSources = c.req.query('include_sources') === 'true' || c.req.query('include_sources') === '1';
      const source = c.req.query('source') ?? null;

      const ratesData = runtime.scraperService.getRates({
        all: all === 'true' || all === '1',
        category,
        symbols,
        format,
        includeSources,
        source,
      });
      c.header('Server-Timing', `total;dur=${(performance.now() - startedAt).toFixed(1)}`);
      return c.json(ratesData);
    } catch (err) {
      return c.json({ success: false, error: (err as Error).message }, 500);
    }
  });

  app.get('/api/rates/:symbol', async (c) => {
    const { errorResponse } = await requireApiOrSession(c);
    if (errorResponse) return errorResponse;

    try {
      if (serverlessMode) {
        await runtime.scraperService.ensureFreshRates(options.getWaitUntil?.(c));
      }
      const symbol = c.req.param('symbol');
      const rate = runtime.scraperService.getRateBySymbol(symbol);
      if (!rate) {
        return c.json({ success: false, error: `Symbol "${symbol}" not found` }, 404);
      }
      const status = runtime.scraperService.getStatus();
      const bubble = runtime.scraperService.getCoinBubbles().find((b) => b.code === rate.code) ?? null;
      return c.json({
        success: true,
        stale: status.stale,
        updated_at_utc: status.lastFetchedAtUtc,
        updated_at_tehran: status.lastFetchedAtTehran,
        rate,
        bubble,
      });
    } catch (err) {
      return c.json({ success: false, error: (err as Error).message }, 500);
    }
  });

  app.get('/api/convert', async (c) => {
    const { errorResponse } = await requireApiOrSession(c);
    if (errorResponse) return errorResponse;

    try {
      if (serverlessMode) {
        await runtime.scraperService.ensureFreshRates(options.getWaitUntil?.(c));
      }
      const from = c.req.query('from') || 'USD';
      const to = c.req.query('to') || 'TOMAN';
      const rawAmount = c.req.query('amount');
      const amount = rawAmount === undefined || rawAmount === '' ? 1 : Number(rawAmount);

      const conversion = runtime.scraperService.convert(from, to, amount);
      return c.json({ success: true, ...conversion });
    } catch (err) {
      return c.json({ success: false, error: (err as Error).message }, 400);
    }
  });

  app.get('/api/sources', async (c) => {
    const { errorResponse } = await requireApiOrSession(c);
    if (errorResponse) return errorResponse;

    if (serverlessMode) {
      await runtime.scraperService.ensureFreshRates(options.getWaitUntil?.(c));
    }
    const sources = runtime.scraperService.getSourcesStatus();
    return c.json({
      success: true,
      total: sources.length,
      healthy: sources.filter((s) => s.enabled && s.state === 'healthy').length,
      sources,
    });
  });

  app.get('/api/arbitrage', async (c) => {
    const { errorResponse, apiKey } = await requireApiOrSession(c);
    if (errorResponse) return errorResponse;

    if (apiKey && apiKey.allowArbitrage === false) {
      return c.json(
        { success: false, error: 'This API key does not have arbitrage data permission enabled.' },
        403,
      );
    }

    if (serverlessMode) {
      await runtime.scraperService.ensureFreshRates(options.getWaitUntil?.(c));
    }

    const cat = c.req.query('category')?.trim().toLowerCase() || null;
    const minSpread = Number.parseFloat(c.req.query('min_spread') || '0') || 0;

    const opportunities = runtime.scraperService
      .getArbitrageOpportunities()
      .filter((o) => (!cat || o.category === cat) && o.spreadPercent >= minSpread);

    const status = runtime.scraperService.getStatus();
    return c.json({
      success: true,
      stale: status.stale,
      updated_at_utc: status.lastFetchedAtUtc,
      updated_at_tehran: status.lastFetchedAtTehran,
      count: opportunities.length,
      opportunities,
    });
  });

  app.get('/api/history/:symbol', async (c) => {
    const { errorResponse } = await requireApiOrSession(c);
    if (errorResponse) return errorResponse;

    try {
      if (serverlessMode) {
        await runtime.scraperService.ensureRatesLoaded();
      }
      const symbol = c.req.param('symbol');
      const range = c.req.query('range');
      const source = c.req.query('source');
      const series = await runtime.scraperService.getHistory(symbol, range, source);
      return c.json({ success: true, ...series });
    } catch (err) {
      return c.json({ success: false, error: (err as Error).message }, 500);
    }
  });

  app.get('/api/stream', async (c) => {
    const { errorResponse, apiKey } = await requireApiOrSession(c);
    if (errorResponse) return errorResponse;

    if (apiKey && apiKey.allowStream === false) {
      return c.json(
        { success: false, error: 'This API key does not have SSE stream permission enabled.' },
        403,
      );
    }

    c.header('Cache-Control', 'no-cache');
    c.header('X-Accel-Buffering', 'no');

    return streamSSE(c, async (stream) => {
      await stream.writeSSE({
        event: 'connected',
        data: JSON.stringify(runtime.scraperService.getMarketBundle()),
      });

      let closed = false;
      const push = (event: string, data: unknown) => {
        if (closed) return;
        void stream.writeSSE({ event, data: JSON.stringify(data) }).catch(() => {
          closed = true;
          marketSseSubscribers.delete(push);
        });
      };

      marketSseSubscribers.add(push);
      stream.onAbort(() => {
        closed = true;
        marketSseSubscribers.delete(push);
      });

      const maxHeartbeats = serverlessMode ? 2 : Number.POSITIVE_INFINITY;
      let count = 0;
      while (!closed && count < maxHeartbeats) {
        await stream.sleep(25000);
        if (closed) break;
        count++;
        await stream.writeSSE({ event: 'ping', data: String(Date.now()) });
      }
      marketSseSubscribers.delete(push);
    });
  });

  // =========================================================================
  // Admin Authentication, API Key Quotas & Operations Console Endpoints
  // =========================================================================
  app.get('/api/auth/status', async (c) => {
    c.header('Cache-Control', 'no-store');
    const token = extractSessionToken(c);
    const authenticated = await runtime.authService.isValidSession(token);
    return c.json({
      success: true,
      authenticated,
      isDefaultPassword: authenticated ? runtime.authService.isDefaultPassword() : false,
      storage: runtime.storage.meta,
      runtimeMode: serverlessMode ? 'serverless' : 'daemon',
    });
  });

  app.post('/api/auth/login', async (c) => {
    c.header('Cache-Control', 'no-store');
    const botErr = await enforceBotId(c, {
      allowVerifiedBots: false,
      errorMessage: 'Access denied.',
    });
    if (botErr) return botErr;

    const ip = getClientIp(c);
    const guard = runtime.loginLimiter.check(ip, false);
    if (!guard.allowed) {
      c.header('Retry-After', String(guard.retryAfterSeconds));
      return c.json(
        {
          success: false,
          error: `Too many failed login attempts. Try again in ${Math.ceil(guard.retryAfterSeconds / 60)} minutes.`,
        },
        429,
      );
    }

    const body = (await c.req.json().catch(() => ({}))) as { password?: unknown };
    const password = typeof body.password === 'string' ? body.password : '';
    const valid = await runtime.authService.verifyPassword(password);

    if (valid) {
      runtime.loginLimiter.reset(ip);
      const sessionToken = await runtime.authService.createSession();
      c.header('Set-Cookie', buildSessionCookieHeader(sessionToken, isSecureRequest(c)));
      runtime.logger.info('Admin signed in to /admin console');
      return c.json({
        success: true,
        message: 'Login successful',
        sessionToken,
        isDefaultPassword: runtime.authService.isDefaultPassword(),
        storage: runtime.storage.meta,
      });
    }

    runtime.loginLimiter.check(ip, true);
    runtime.logger.warn(`Failed admin login attempt from ${ip}`);
    return c.json(
      {
        success: false,
        error: 'Invalid password.',
      },
      401,
    );
  });

  app.post('/api/auth/logout', async (c) => {
    c.header('Cache-Control', 'no-store');
    const token = extractSessionToken(c);
    await runtime.authService.destroySession(token);
    c.header('Set-Cookie', buildClearSessionCookieHeader(isSecureRequest(c)));
    runtime.logger.info('Admin signed out');
    return c.json({ success: true, message: 'Logged out successfully' });
  });

  app.post('/api/auth/change-password', async (c) => {
    c.header('Cache-Control', 'no-store');
    const authErr = await requireWebAuth(c);
    if (authErr) return authErr;

    try {
      const body = (await c.req.json().catch(() => ({}))) as {
        currentPassword?: string;
        newPassword?: string;
      };
      await runtime.authService.changePassword(body.currentPassword || '', body.newPassword || '');
      runtime.logger.info('Admin password changed successfully');
      return c.json({
        success: true,
        message: 'Password updated successfully',
        isDefaultPassword: false,
      });
    } catch (err) {
      return c.json({ success: false, error: (err as Error).message }, 400);
    }
  });

  app.get('/api/auth/keys', async (c) => {
    c.header('Cache-Control', 'no-store');
    const authErr = await requireWebAuth(c);
    if (authErr) return authErr;

    try {
      const keys = await runtime.authService.listApiKeys();
      return c.json({ success: true, keys, storage: runtime.storage.meta });
    } catch (err) {
      return c.json({ success: false, error: (err as Error).message }, 500);
    }
  });

  app.post('/api/auth/keys', async (c) => {
    c.header('Cache-Control', 'no-store');
    const authErr = await requireWebAuth(c);
    if (authErr) return authErr;

    try {
      const body = (await c.req.json().catch(() => ({}))) as {
        name?: string;
        rateLimitPerMinute?: number | null;
        expiresAt?: string | null;
        allowStream?: boolean;
        allowArbitrage?: boolean;
        note?: string | null;
      };
      const newKey = await runtime.authService.generateApiKey(body.name || '', {
        rateLimitPerMinute: body.rateLimitPerMinute,
        expiresAt: body.expiresAt,
        allowStream: body.allowStream,
        allowArbitrage: body.allowArbitrage,
        note: body.note,
      });
      runtime.logger.info(`New API key issued: "${newKey.name}" (${newKey.prefix})`);
      return c.json({
        success: true,
        message: 'API key generated. Copy your secret key now.',
        key: newKey,
      });
    } catch (err) {
      return c.json({ success: false, error: (err as Error).message }, 400);
    }
  });

  app.patch('/api/auth/keys/:id', async (c) => {
    c.header('Cache-Control', 'no-store');
    const authErr = await requireWebAuth(c);
    if (authErr) return authErr;

    try {
      const id = c.req.param('id');
      const body = (await c.req.json().catch(() => ({}))) as {
        name?: string;
        rateLimitPerMinute?: number | null;
        expiresAt?: string | null;
        allowStream?: boolean;
        allowArbitrage?: boolean;
        note?: string | null;
      };
      const updated = await runtime.authService.updateApiKey(id, body);
      runtime.logger.info(`API key updated (${updated.name}, limit=${updated.rateLimitPerMinute ?? 'default'})`);
      return c.json({ success: true, key: updated });
    } catch (err) {
      return c.json({ success: false, error: (err as Error).message }, 400);
    }
  });

  app.post('/api/auth/keys/:id/revoke', async (c) => {
    c.header('Cache-Control', 'no-store');
    const authErr = await requireWebAuth(c);
    if (authErr) return authErr;

    try {
      const id = c.req.param('id');
      await runtime.authService.revokeApiKey(id);
      runtime.logger.info(`API key revoked (${id})`);
      return c.json({ success: true, message: 'API key revoked successfully' });
    } catch (err) {
      return c.json({ success: false, error: (err as Error).message }, 400);
    }
  });

  app.delete('/api/auth/keys/:id', async (c) => {
    c.header('Cache-Control', 'no-store');
    const authErr = await requireWebAuth(c);
    if (authErr) return authErr;

    try {
      const id = c.req.param('id');
      await runtime.authService.deleteApiKey(id);
      runtime.logger.info(`API key deleted (${id})`);
      return c.json({ success: true, message: 'API key deleted successfully' });
    } catch (err) {
      return c.json({ success: false, error: (err as Error).message }, 400);
    }
  });

  // Admin Source Controls
  app.post('/api/admin/sources/:id/toggle', async (c) => {
    const authErr = await requireWebAuth(c);
    if (authErr) return authErr;

    try {
      const id = c.req.param('id');
      const body = (await c.req.json().catch(() => ({}))) as { enabled?: boolean };
      const res = await runtime.configService.setSourceEnabled(id, Boolean(body.enabled));
      runtime.logger.info(`Price source "${res.sourceId}" set to enabled=${res.enabled}`);
      broadcastAdminSSE('config_updated', runtime.configService.getConfig());
      return c.json({
        success: true,
        ...res,
        sources: runtime.scraperService.getSourcesStatus(),
      });
    } catch (err) {
      return c.json({ success: false, error: (err as Error).message }, 400);
    }
  });

  app.post('/api/admin/sources/:id/reset', async (c) => {
    const authErr = await requireWebAuth(c);
    if (authErr) return authErr;

    const id = c.req.param('id');
    const ok = runtime.scraperService.resetSourceCircuit(id);
    if (!ok) {
      return c.json({ success: false, error: `Source "${id}" not found` }, 404);
    }
    runtime.logger.info(`Circuit breaker reset for source "${id}"`);
    return c.json({
      success: true,
      message: `Circuit breaker reset for ${id}`,
      sources: runtime.scraperService.getSourcesStatus(),
    });
  });

  // Portable backup and restore (preserves hashed API keys across servers)
  app.get('/api/admin/backup', async (c) => {
    c.header('Cache-Control', 'no-store');
    const authErr = await requireWebAuth(c);
    if (authErr) return authErr;

    try {
      const bundle = await runtime.authService.exportBackup();
      c.header(
        'Content-Disposition',
        `attachment; filename="chand-shod-backup-${new Date().toISOString().slice(0, 10)}.json"`,
      );
      return c.json(bundle);
    } catch (err) {
      return c.json({ success: false, error: (err as Error).message }, 500);
    }
  });

  app.post('/api/admin/restore', async (c) => {
    c.header('Cache-Control', 'no-store');
    const authErr = await requireWebAuth(c);
    if (authErr) return authErr;

    try {
      const bundle = await c.req.json();
      const result = await runtime.authService.importBackup(bundle);
      await runtime.configService.reload();
      broadcastAdminSSE('config_updated', runtime.configService.getConfig());
      runtime.logger.success(`Restored backup bundle (${result.importedKeys} API keys imported)`);
      return c.json({
        success: true,
        message: `Backup restored (${result.importedKeys} API keys imported)`,
        importedKeys: result.importedKeys,
      });
    } catch (err) {
      return c.json({ success: false, error: (err as Error).message }, 400);
    }
  });

  // Catalog, configuration, scraper controls, and status
  app.get('/api/items', async (c) => {
    const authErr = await requireWebAuth(c);
    if (authErr) return authErr;

    await syncSharedConfig(true);
    const items = runtime.configService.getMasterItems();
    return c.json({
      success: true,
      total: items.length,
      items,
    });
  });

  app.get('/api/config', async (c) => {
    const authErr = await requireWebAuth(c);
    if (authErr) return authErr;

    await syncSharedConfig(true);
    return c.json({
      success: true,
      config: runtime.configService.getConfig(),
      allowedTgjuUrls: [...ALLOWED_TGJU_URLS],
      storage: runtime.storage.meta,
    });
  });

  app.post('/api/config', async (c) => {
    const authErr = await requireWebAuth(c);
    if (authErr) return authErr;

    try {
      await syncSharedConfig(true);
      const body = (await c.req.json().catch(() => ({}))) as {
        itemCode?: string;
        sourceId?: string;
        enabled?: boolean;
        enabledItems?: Record<string, unknown>;
        action?: string;
        category?: string;
        scrapeIntervalSeconds?: number;
        outlierThresholdPercent?: number;
        autoScrape?: boolean;
        tgjuUrl?: string;
      };

      if (body.itemCode !== undefined && body.enabled !== undefined) {
        await runtime.configService.setItemEnabled(body.itemCode, body.enabled);
        runtime.logger.info(`Item ${body.itemCode} API output set to: ${body.enabled}`);
      }

      if (body.sourceId !== undefined && body.enabled !== undefined) {
        await runtime.configService.setSourceEnabled(body.sourceId, body.enabled);
        runtime.logger.info(`Source ${body.sourceId} enabled=${body.enabled}`);
      }

      if (body.enabledItems && typeof body.enabledItems === 'object') {
        await runtime.configService.setMultipleItemsEnabled(body.enabledItems);
        runtime.logger.info(`Updated API output for ${Object.keys(body.enabledItems).length} items`);
      }

      if (body.action === 'toggle_category' && body.category) {
        await runtime.configService.bulkToggleCategory(body.category, Boolean(body.enabled));
        runtime.logger.info(`Category '${body.category}' enabled=${Boolean(body.enabled)}`);
      }

      if (body.scrapeIntervalSeconds !== undefined) {
        const prev = runtime.configService.getConfig().scrapeIntervalSeconds;
        const next = await runtime.configService.setScrapeInterval(body.scrapeIntervalSeconds);
        if (prev !== next && !serverlessMode) {
          runtime.scraperService.restart();
          runtime.logger.info(`Scrape interval updated to ${next}s`);
        }
      }

      if (body.outlierThresholdPercent !== undefined) {
        const next = await runtime.configService.setOutlierThresholdPercent(body.outlierThresholdPercent);
        runtime.logger.info(`Outlier threshold updated to ${next}%`);
      }

      if (body.autoScrape !== undefined) {
        await runtime.configService.setAutoScrape(body.autoScrape);
        runtime.logger.info(`Auto-scrape set to: ${Boolean(body.autoScrape)}`);
      }

      if (body.tgjuUrl !== undefined && body.tgjuUrl.trim()) {
        const updatedUrl = await runtime.configService.setTgjuUrl(body.tgjuUrl);
        runtime.logger.info(`TGJU node URL updated to: ${updatedUrl}`);
      }

      const nextConfig = runtime.configService.getConfig();
      broadcastAdminSSE('config_updated', nextConfig);
      options.onConfigUpdated?.();

      return c.json({
        success: true,
        message: 'Configuration updated successfully',
        config: nextConfig,
        items: runtime.configService.getMasterItems(),
        sources: runtime.scraperService.getSourcesStatus(),
      });
    } catch (err) {
      return c.json({ success: false, error: (err as Error).message }, 400);
    }
  });

  app.post('/api/scrape', async (c) => {
    const authErr = await requireWebAuth(c);
    if (authErr) return authErr;

    try {
      runtime.logger.info('Manual multi-source refresh requested via admin console');
      const rates = await runtime.scraperService.fetch();
      return c.json({
        success: true,
        message: 'Multi-source refresh completed',
        stale: runtime.scraperService.isStale(),
        count: Object.keys(rates).length,
        status: runtime.scraperService.getStatus(),
      });
    } catch (err) {
      return c.json({ success: false, error: (err as Error).message }, 500);
    }
  });

  app.get('/api/status', async (c) => {
    const authErr = await requireWebAuth(c);
    if (authErr) return authErr;

    return c.json({
      success: true,
      uptimeSeconds: Math.floor((Date.now() - runtime.startedAtMs) / 1000),
      runtimeMode: serverlessMode ? 'serverless' : 'daemon',
      ...runtime.scraperService.getStatus(),
    });
  });

  // Admin Logs & SSE stream
  app.get('/api/logs', async (c) => {
    const authErr = await requireWebAuth(c);
    if (authErr) return authErr;

    const limit = Number.parseInt(c.req.query('limit') || '100', 10) || 100;
    const level = c.req.query('level') || null;
    return c.json({
      success: true,
      logs: runtime.logger.getLogs(limit, level),
    });
  });

  app.post('/api/logs/clear', async (c) => {
    const authErr = await requireWebAuth(c);
    if (authErr) return authErr;

    runtime.logger.clear();
    return c.json({ success: true, message: 'Logs cleared' });
  });

  app.get('/api/logs/stream', async (c) => {
    const authErr = await requireWebAuth(c);
    if (authErr) return authErr;

    c.header('Cache-Control', 'no-cache');
    c.header('X-Accel-Buffering', 'no');

    return streamSSE(c, async (stream) => {
      const initPayload = {
        status: runtime.scraperService.getStatus(),
        recentLogs: runtime.logger.getLogs(40),
        config: runtime.configService.getConfig(),
        storage: runtime.storage.meta,
        runtimeMode: serverlessMode ? 'serverless' : 'daemon',
      };

      await stream.writeSSE({ event: 'connected', data: JSON.stringify(initPayload) });

      let closed = false;
      const push = (event: string, data: unknown) => {
        if (closed) return;
        void stream.writeSSE({ event, data: JSON.stringify(data) }).catch(() => {
          closed = true;
          adminSseSubscribers.delete(push);
        });
      };

      adminSseSubscribers.add(push);
      stream.onAbort(() => {
        closed = true;
        adminSseSubscribers.delete(push);
      });

      const maxHeartbeats = serverlessMode ? 2 : Number.POSITIVE_INFINITY;
      let count = 0;
      while (!closed && count < maxHeartbeats) {
        await stream.sleep(25000);
        if (closed) break;
        count++;
        await stream.writeSSE({ event: 'ping', data: String(Date.now()) });
      }
      adminSseSubscribers.delete(push);
    });
  });

  return app;
}
