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
import { isServerlessRuntime } from './utils/paths';

export interface CreateAppOptions {
  serverless?: boolean;
  onConfigUpdated?: () => void;
  getWaitUntil?: (c: Context) => ((promise: Promise<unknown>) => void) | undefined;
}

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
    c.header('X-Frame-Options', 'DENY');
    c.header('Referrer-Policy', 'no-referrer');
  });

  // Track active SSE push subscribers for live daemon broadcasts.
  const sseSubscribers = new Set<(event: string, data: unknown) => void>();

  const broadcastSSE = (event: string, data: unknown) => {
    for (const send of sseSubscribers) {
      try {
        send(event, data);
      } catch {
        sseSubscribers.delete(send);
      }
    }
  };

  runtime.logger.on('log', (entry) => broadcastSSE('log', entry));
  runtime.logger.on('cleared', () => broadcastSSE('logs_cleared', {}));
  runtime.scraperService.on('ratesUpdated', (payload) => broadcastSSE('rates_updated', payload));
  runtime.scraperService.on('scrapeError', (payload) => broadcastSSE('scrape_error', payload));

  async function requireWebAuth(c: Context): Promise<Response | null> {
    const token = extractSessionToken(c);
    const valid = await runtime.authService.isValidSession(token);
    if (!valid) {
      return c.json(
        {
          success: false,
          error: 'Authentication required. Please sign in to access the control panel.',
        },
        401,
      );
    }
    return null;
  }

  async function requireApiOrSession(c: Context): Promise<{ errorResponse: Response | null; actorId: string }> {
    const token = extractSessionToken(c);
    if (await runtime.authService.isValidSession(token)) {
      return { errorResponse: null, actorId: 'session' };
    }

    const candidate = extractApiKeyCandidate(c);
    if (candidate) {
      const validKey = await runtime.authService.verifyApiKey(candidate);
      if (validKey) {
        const limitCheck = runtime.apiKeyLimiter.check(validKey.id, true);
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
          };
        }
        return { errorResponse: null, actorId: validKey.id };
      }
    }

    return {
      errorResponse: c.json(
        {
          success: false,
          error:
            "API key required or invalid. Provide a valid key via 'X-API-Key' header, 'Authorization: Bearer <key>', or '?api_key=<key>' query parameter.",
        },
        401,
      ),
      actorId: 'anonymous',
    };
  }

  // Public healthcheck for Docker HEALTHCHECK, uptime monitors, and Vercel
  app.get('/api/health', (c) => {
    const status = runtime.scraperService.getStatus();
    return c.json({
      ok: true,
      status: status.stale && status.totalRatesCount === 0 ? 'warming' : 'healthy',
      version: '2.0.0',
      runtime: serverlessMode ? 'serverless' : 'daemon',
      storage: runtime.storage.meta.driver,
      persistent: runtime.storage.meta.persistent,
      stale: status.stale,
      ratesCount: status.totalRatesCount,
      lastFetchedAtUtc: status.lastFetchedAtUtc,
      uptimeSeconds: Math.floor((Date.now() - runtime.startedAtMs) / 1000),
    });
  });

  app.get('/api/openapi.json', (c) => {
    const origin = new URL(c.req.url).origin;
    return c.json(buildOpenApiSpec(origin));
  });

  // Authentication and API key management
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
      runtime.logger.info('WebUI admin signed in successfully');
      return c.json({
        success: true,
        message: 'Login successful',
        sessionToken,
        isDefaultPassword: runtime.authService.isDefaultPassword(),
        storage: runtime.storage.meta,
      });
    }

    runtime.loginLimiter.check(ip, true);
    runtime.logger.warn(`Failed WebUI login attempt from ${ip}`);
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
    runtime.logger.info('WebUI admin signed out');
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
      const body = (await c.req.json().catch(() => ({}))) as { name?: string };
      const newKey = await runtime.authService.generateApiKey(body.name || '');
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
      broadcastSSE('config_updated', runtime.configService.getConfig());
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

  async function syncSharedConfig() {
    if (serverlessMode && runtime.storage.meta.driver === 'upstash') {
      await runtime.configService.reload();
    }
  }

  // Rates and asset converter endpoints (100% backward-compatible GET /api/rates)
  app.get('/api/rates', async (c) => {
    const { errorResponse } = await requireApiOrSession(c);
    if (errorResponse) return errorResponse;

    try {
      await syncSharedConfig();
      if (serverlessMode) {
        await runtime.scraperService.ensureFreshRates(options.getWaitUntil?.(c));
      }
      const all = c.req.query('all');
      const category = c.req.query('category') ?? null;
      const symbols = c.req.query('symbols') ?? null;
      const format = c.req.query('format') === 'simple' ? 'simple' : 'full';

      const ratesData = runtime.scraperService.getRates({
        all: all === 'true' || all === '1',
        category,
        symbols,
        format,
      });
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
      return c.json({
        success: true,
        stale: status.stale,
        updated_at_utc: status.lastFetchedAtUtc,
        updated_at_tehran: status.lastFetchedAtTehran,
        rate,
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

  // Catalog, configuration, scraper controls, and status
  app.get('/api/items', async (c) => {
    const authErr = await requireWebAuth(c);
    if (authErr) return authErr;

    await syncSharedConfig();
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

    await syncSharedConfig();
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
      await syncSharedConfig();
      const body = (await c.req.json().catch(() => ({}))) as {
        itemCode?: string;
        enabled?: boolean;
        enabledItems?: Record<string, unknown>;
        action?: string;
        category?: string;
        scrapeIntervalSeconds?: number;
        autoScrape?: boolean;
        tgjuUrl?: string;
      };

      if (body.itemCode !== undefined && body.enabled !== undefined) {
        await runtime.configService.setItemEnabled(body.itemCode, body.enabled);
        runtime.logger.info(`Item ${body.itemCode} API output set to: ${body.enabled}`);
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

      if (body.autoScrape !== undefined) {
        await runtime.configService.setAutoScrape(body.autoScrape);
        runtime.logger.info(`Auto-scrape set to: ${Boolean(body.autoScrape)}`);
      }

      if (body.tgjuUrl !== undefined && body.tgjuUrl.trim()) {
        const updatedUrl = await runtime.configService.setTgjuUrl(body.tgjuUrl);
        runtime.logger.info(`TGJU node URL updated to: ${updatedUrl}`);
      }

      const nextConfig = runtime.configService.getConfig();
      broadcastSSE('config_updated', nextConfig);
      options.onConfigUpdated?.();

      return c.json({
        success: true,
        message: 'Configuration updated successfully',
        config: nextConfig,
        items: runtime.configService.getMasterItems(),
      });
    } catch (err) {
      return c.json({ success: false, error: (err as Error).message }, 400);
    }
  });

  app.post('/api/scrape', async (c) => {
    const authErr = await requireWebAuth(c);
    if (authErr) return authErr;

    try {
      runtime.logger.info('Manual scrape requested via API');
      const rates = await runtime.scraperService.fetch();
      return c.json({
        success: true,
        message: 'Scrape completed',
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

  // Logs and Server-Sent Events stream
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
        recentLogs: runtime.logger.getLogs(30),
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
          sseSubscribers.delete(push);
        });
      };

      sseSubscribers.add(push);
      stream.onAbort(() => {
        closed = true;
        sseSubscribers.delete(push);
      });

      // Keep connection alive in daemon mode; bound stream duration cleanly in serverless mode.
      const maxHeartbeats = serverlessMode ? 2 : Number.POSITIVE_INFINITY;
      let count = 0;
      while (!closed && count < maxHeartbeats) {
        await stream.sleep(25000);
        if (closed) break;
        count++;
        await stream.writeSSE({ event: 'ping', data: String(Date.now()) });
      }
      sseSubscribers.delete(push);
    });
  });

  return app;
}
