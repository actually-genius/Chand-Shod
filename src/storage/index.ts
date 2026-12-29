import type { StorageAdapter } from '../types.ts';
import { isServerlessRuntime } from '../utils/paths.ts';
import { EnvStatelessStorageAdapter } from './env-stateless.ts';
import { SqliteStorageAdapter } from './sqlite.ts';
import { UpstashRedisStorageAdapter } from './upstash.ts';

export interface StorageFactoryOptions {
  driver?: string;
  dataDir?: string;
}

export function createStorageAdapter(options: StorageFactoryOptions = {}): StorageAdapter {
  const requested = (options.driver || process.env.STORAGE_DRIVER || 'auto').trim().toLowerCase();
  const upstashUrl = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || '';
  const upstashToken = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || '';

  if (requested === 'upstash') {
    if (!upstashUrl || !upstashToken) {
      throw new Error('STORAGE_DRIVER=upstash requires UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN');
    }
    return new UpstashRedisStorageAdapter({ restUrl: upstashUrl, restToken: upstashToken });
  }

  if (requested === 'env' || requested === 'env-stateless') {
    return new EnvStatelessStorageAdapter();
  }

  if (requested === 'sqlite') {
    return new SqliteStorageAdapter(options.dataDir);
  }

  // Auto-selection: prefer Upstash when configured, fall back to stateless env on Vercel, SQLite everywhere else.
  if (upstashUrl && upstashToken) {
    return new UpstashRedisStorageAdapter({ restUrl: upstashUrl, restToken: upstashToken });
  }

  if (isServerlessRuntime()) {
    return new EnvStatelessStorageAdapter();
  }

  return new SqliteStorageAdapter(options.dataDir);
}

export { SqliteStorageAdapter, UpstashRedisStorageAdapter, EnvStatelessStorageAdapter };
