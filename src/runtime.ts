import { AuthService } from './services/auth';
import { ConfigService } from './services/config';
import { LoggerService } from './services/logger';
import { SlidingWindowLimiter } from './services/rate-limit';
import { ScraperService } from './services/scraper';
import { createStorageAdapter, type StorageFactoryOptions } from './storage/index';
import type { StorageAdapter } from './types';

export interface AppRuntime {
  storage: StorageAdapter;
  logger: LoggerService;
  configService: ConfigService;
  authService: AuthService;
  scraperService: ScraperService;
  loginLimiter: SlidingWindowLimiter;
  apiKeyLimiter: SlidingWindowLimiter;
  publicIpLimiter: SlidingWindowLimiter;
  startedAtMs: number;
  close(): Promise<void>;
}

export interface CreateRuntimeOptions extends StorageFactoryOptions {
  storage?: StorageAdapter;
  fetchImpl?: typeof fetch;
  rateLimitPerMinute?: number;
  publicRateLimitPerMinute?: number;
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

  const parsedPublicRate = Number.parseInt(process.env.PUBLIC_RATE_LIMIT_PER_MINUTE ?? '90', 10);
  const publicLimit =
    options.publicRateLimitPerMinute ?? (Number.isFinite(parsedPublicRate) ? parsedPublicRate : 90);

  const loginLimiter = new SlidingWindowLimiter(
    options.loginMaxFailures ?? 5,
    options.loginWindowMs ?? 15 * 60 * 1000,
  );
  const apiKeyLimiter = new SlidingWindowLimiter(apiLimit, 60 * 1000);
  const publicIpLimiter = new SlidingWindowLimiter(publicLimit, 60 * 1000);

  return {
    storage,
    logger,
    configService,
    authService,
    scraperService,
    loginLimiter,
    apiKeyLimiter,
    publicIpLimiter,
    startedAtMs: Date.now(),
    async close() {
      scraperService.stop();
      await storage.close();
    },
  };
}
