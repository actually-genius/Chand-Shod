import fs from 'node:fs';
import path from 'node:path';
import { resolvePublicDir } from './utils/paths';

export interface EmbeddedAsset {
  mime: string;
  base64: string;
}

const MIME_BY_EXT: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.txt': 'text/plain; charset=utf-8',
};

let embeddedAssets: Record<string, EmbeddedAsset> | null = null;

export function registerEmbeddedAssets(map: Record<string, EmbeddedAsset>): void {
  embeddedAssets = map;
}

function cacheControlForAsset(safeRelative: string): string {
  if (safeRelative === '/index.html') return 'public, max-age=0, must-revalidate';
  if (safeRelative.startsWith('/assets/')) return 'public, max-age=31536000, immutable';
  return 'public, max-age=60';
}

export async function serveStaticAsset(pathname: string): Promise<Response | null> {
  const normalized = pathname === '/' ? '/index.html' : pathname;
  // Prevent directory traversal outside public/.
  const safeRelative = path.posix.normalize(normalized).replace(/^(\.\.(\/|\\|$))+/, '');
  if (safeRelative.includes('..')) {
    return new Response('Forbidden', { status: 403 });
  }

  if (embeddedAssets && embeddedAssets[safeRelative]) {
    const asset = embeddedAssets[safeRelative];
    const bytes = Buffer.from(asset.base64, 'base64');
    return new Response(bytes, {
      status: 200,
      headers: {
        'Content-Type': asset.mime,
        'Cache-Control': cacheControlForAsset(safeRelative),
      },
    });
  }

  const publicDir = resolvePublicDir();
  const fullPath = path.join(publicDir, safeRelative);
  if (!fullPath.startsWith(publicDir) || !fs.existsSync(fullPath)) {
    return null;
  }

  const stat = fs.statSync(fullPath);
  if (!stat.isFile()) return null;

  const ext = path.extname(fullPath).toLowerCase();
  const mime = MIME_BY_EXT[ext] || 'application/octet-stream';
  const file = Bun.file(fullPath);

  return new Response(file, {
    status: 200,
    headers: {
      'Content-Type': mime,
      'Cache-Control': cacheControlForAsset(safeRelative),
    },
  });
}
