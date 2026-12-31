import { waitUntil } from '@vercel/functions';
import { Hono } from 'hono';
import { serveStaticAsset } from './assets';
import { createApp } from './router';
import { createRuntime, type AppRuntime } from './runtime';

let serverlessRuntimePromise: Promise<AppRuntime> | null = null;
let serverlessRouter: ReturnType<typeof createApp> | null = null;
let cachedFallbackIndexHtml: string | null = null;

function scheduleBackgroundWork(promise: Promise<unknown>): void {
  const safe = promise.catch(() => {});
  try {
    waitUntil(safe);
  } catch {
    void safe;
  }
}

async function getServerlessRouter() {
  if (!serverlessRuntimePromise) {
    serverlessRuntimePromise = createRuntime();
  }
  const runtime = await serverlessRuntimePromise;
  if (!serverlessRouter) {
    serverlessRouter = createApp(runtime, {
      serverless: true,
      getWaitUntil: () => scheduleBackgroundWork,
    });
  }
  return serverlessRouter;
}

// Vercel auto-detects Hono from package.json + this default export and serves public/** from CDN.
const app = new Hono();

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

app.get('/docs', async (c) => {
  const router = await getServerlessRouter();
  return router.fetch(c.req.raw);
});

app.get('*', async (c) => {
  const url = new URL(c.req.url);
  if (url.pathname.includes('.')) {
    const asset = await serveStaticAsset(url.pathname);
    if (asset) return asset;
  }

  const localIndex = await serveStaticAsset('/index.html');
  if (localIndex) return localIndex;

  if (url.pathname === '/index.html') {
    return new Response('WebUI bundle not found. Run bun run build:web before deploying.', {
      status: 404,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }

  if (cachedFallbackIndexHtml !== null) {
    return new Response(cachedFallbackIndexHtml, {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'public, max-age=0, must-revalidate',
      },
    });
  }

  const assetUrl = new URL('/index.html', c.req.url);
  const res = await fetch(assetUrl, { redirect: 'manual' });
  if (res.ok) {
    const html = await res.text();
    if (html.includes('<div id="root">')) {
      cachedFallbackIndexHtml = html;
    }
    return new Response(html, {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'public, max-age=0, must-revalidate',
      },
    });
  }
  return new Response(res.body, {
    status: res.status,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'public, max-age=0, must-revalidate',
    },
  });
});

export default app;
