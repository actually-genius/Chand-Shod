import { serveStaticAsset } from './assets';
import { createApp } from './router';
import { createRuntime } from './runtime';

async function serveDaemonIndexHtml(): Promise<Response | null> {
  const indexResponse = await serveStaticAsset('/index.html');
  if (!indexResponse) return null;

  const html = await indexResponse.text();
  const taggedHtml = html.includes('name="cs-runtime"')
    ? html
    : html.replace('</head>', '    <meta name="cs-runtime" content="daemon" />\n  </head>');

  const headers = new Headers(indexResponse.headers);
  headers.delete('content-length');
  return new Response(taggedHtml, {
    status: indexResponse.status,
    headers,
  });
}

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
      if (url.pathname.startsWith('/api/') || url.pathname === '/api' || url.pathname === '/docs') {
        return router.fetch(req);
      }

      if (url.pathname === '/' || url.pathname === '/index.html') {
        const indexResponse = await serveDaemonIndexHtml();
        if (indexResponse) return indexResponse;
      }

      const staticResponse = await serveStaticAsset(url.pathname);
      if (staticResponse) {
        return staticResponse;
      }

      if (req.method === 'GET' && !url.pathname.includes('.')) {
        const indexResponse = await serveDaemonIndexHtml();
        if (indexResponse) return indexResponse;
      }

      return new Response('Not Found', { status: 404 });
    },
  });

  runtime.logger.info(
    `Chand Shod? v3.0 running at http://localhost:${server.port} (storage: ${runtime.storage.meta.driver} -> ${runtime.storage.meta.location})`,
  );
  runtime.logger.info(`Public Market UI: /  |  Scalar API Docs: /docs  |  Admin Console: /admin`);
  if (runtime.authService.isDefaultPassword()) {
    runtime.logger.warn('Default admin password ("admin") is active. Change it in /admin or set ADMIN_PASSWORD.');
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

startDaemonServer().catch((err) => {
  console.error('[Chand Shod?] Fatal startup error:', err);
  process.exit(1);
});
