import { Hono } from 'hono';
import { serveStaticAsset } from './assets';
import { createApp } from './router';
import { createRuntime, type AppRuntime } from './runtime';
import { isServerlessRuntime } from './utils/paths';

let serverlessRuntimePromise: Promise<AppRuntime> | null = null;
let serverlessRouter: ReturnType<typeof createApp> | null = null;

async function getServerlessRouter() {
  if (!serverlessRuntimePromise) {
    serverlessRuntimePromise = createRuntime();
  }
  const runtime = await serverlessRuntimePromise;
  if (!serverlessRouter) {
    serverlessRouter = createApp(runtime, { serverless: true });
  }
  return serverlessRouter;
}

// Vercel auto-detects Hono from package.json + this default export and serves public/** from CDN.
const app = new Hono();

app.get('/', async (c) => {
  const localAsset = await serveStaticAsset('/index.html');
  if (localAsset) return localAsset;

  const assetUrl = new URL('/index.html', c.req.url);
  const res = await fetch(assetUrl);
  return new Response(res.body, {
    status: res.status,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'public, max-age=60',
    },
  });
});

app.all('/api/*', async (c) => {
  const router = await getServerlessRouter();
  return router.fetch(c.req.raw);
});

app.get('/api', async (c) => {
  const router = await getServerlessRouter();
  const url = new URL(c.req.url);
  url.pathname = '/api/health';
  return router.fetch(new Request(url.toString(), c.req.raw));
});

export default app;

async function startDaemonServer() {
  const runtime = await createRuntime();
  const router = createApp(runtime, { serverless: false });

  const port = Number.parseInt(process.env.PORT || '1718', 10) || 1718;
  const hostname = process.env.HOST || '0.0.0.0';

  const server = Bun.serve({
    port,
    hostname,
    idleTimeout: 120,
    async fetch(req) {
      const url = new URL(req.url);
      if (url.pathname.startsWith('/api/')) {
        return router.fetch(req);
      }

      const staticResponse = await serveStaticAsset(url.pathname);
      if (staticResponse) {
        return staticResponse;
      }

      if (req.method === 'GET' && !url.pathname.includes('.')) {
        const indexResponse = await serveStaticAsset('/index.html');
        if (indexResponse) return indexResponse;
      }

      return new Response('Not Found', { status: 404 });
    },
  });

  runtime.logger.info(
    `Chand Shod? v2.0 running at http://localhost:${server.port} (storage: ${runtime.storage.meta.driver} -> ${runtime.storage.meta.location})`,
  );
  if (runtime.authService.isDefaultPassword()) {
    runtime.logger.warn('Default admin password ("admin") is active. Change it in API Keys & Security or set ADMIN_PASSWORD.');
  }

  runtime.scraperService.start();

  const shutdown = async (signal: string) => {
    runtime.logger.info(`Received ${signal}, shutting down gracefully...`);
    server.stop(true);
    await runtime.close();
    process.exit(0);
  };

  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}

if (!isServerlessRuntime() && (import.meta.main || process.env.CHANDSHOD_COMPILED === '1')) {
  startDaemonServer().catch((err) => {
    console.error('[Chand Shod?] Fatal startup error:', err);
    process.exit(1);
  });
}
