import { AuthService } from './services/auth.ts';
import { ConfigService } from './services/config.ts';
import { LoggerService } from './services/logger.ts';
import { SlidingWindowLimiter } from './services/rate-limit.ts';
import { ScraperService } from './services/scraper.ts';
import { createStorageAdapter, type StorageFactoryOptions } from './storage/index.ts';
import type { StorageAdapter } from './types.ts';

export interface AppRuntime {
  storage: StorageAdapter;
  logger: LoggerService;
  configService: ConfigService;
  authService: AuthService;
  scraperService: ScraperService;
  loginLimiter: SlidingWindowLimiter;
  apiKeyLimiter: SlidingWindowLimiter;
  startedAtMs: number;
  close(): Promise<void>;
}

export interface CreateRuntimeOptions extends StorageFactoryOptions {
  storage?: StorageAdapter;
  fetchImpl?: typeof fetch;
  rateLimitPerMinute?: number;
  loginMaxFailures?: number;
  loginWindowMs?: number;
}

export async function createRuntime(options: CreateRuntimeOptions = {}): Promise<AppRuntime> {
  const storage = options.storage ?? createStorageAdapter(options);
  await storage.init();

  const logger = new LoggerService(500);
  const configService = new ConfigService(storage);
  await configService.init();

  const authService = new AuthService(storage);
  await authService.init();

  const scraperService = new ScraperService(storage, configService, logger, options.fetchImpl);
  await scraperService.init();

  const parsedApiRate = Number.parseInt(process.env.RATE_LIMIT_PER_MINUTE ?? '120', 10);
  const apiLimit = options.rateLimitPerMinute ?? (Number.isFinite(parsedApiRate) ? parsedApiRate : 120);

  const loginLimiter = new SlidingWindowLimiter(
    options.loginMaxFailures ?? 5,
    options.loginWindowMs ?? 15 * 60 * 1000,
  );
  const apiKeyLimiter = new SlidingWindowLimiter(apiLimit, 60 * 1000);

  return {
    storage,
    logger,
    configService,
    authService,
    scraperService,
    loginLimiter,
    apiKeyLimiter,
    startedAtMs: Date.now(),
    async close() {
      scraperService.stop();
      await storage.close();
    },
  };
}
