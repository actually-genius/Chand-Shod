import {
  ALLOWED_TGJU_URLS,
  DEFAULT_SOURCE_IDS,
  MASTER_ITEMS,
  MASTER_ITEMS_BY_CODE,
  buildDefaultConfig,
  isAllowedTgjuUrl,
  normalizeConfig,
} from '../catalog/items';
import type { MasterItemWithState, ScraperConfig, StorageAdapter } from '../types';

export class ConfigService {
  private readonly storage: StorageAdapter;
  private config: ScraperConfig = buildDefaultConfig();

  constructor(storage: StorageAdapter) {
    this.storage = storage;
  }

  async init(): Promise<void> {
    const stored = await this.storage.getConfig();
    if (stored) {
      this.config = normalizeConfig(stored);
    } else {
      this.config = buildDefaultConfig();
      if (this.storage.meta.writable) {
        await this.storage.saveConfig(this.config);
      }
    }
  }

  async reload(): Promise<ScraperConfig> {
    const stored = await this.storage.getConfig();
    if (stored) {
      this.config = normalizeConfig(stored);
    }
    return this.getConfig();
  }

  getConfig(): ScraperConfig {
    return {
      ...this.config,
      enabledItems: { ...this.config.enabledItems },
      enabledSources: { ...this.config.enabledSources },
    };
  }

  getMasterItems(): MasterItemWithState[] {
    return MASTER_ITEMS.map((item) => ({
      ...item,
      enabled: Boolean(this.config.enabledItems[item.code]),
    }));
  }

  async saveConfig(nextConfig: ScraperConfig): Promise<ScraperConfig> {
    const normalized = normalizeConfig(nextConfig);
    this.config = normalized;
    await this.storage.saveConfig(normalized);
    return this.getConfig();
  }

  async setItemEnabled(code: string, enabled: boolean): Promise<{ code: string; enabled: boolean }> {
    const normalizedCode = code.trim().toUpperCase();
    if (!MASTER_ITEMS_BY_CODE.has(normalizedCode)) {
      throw new Error(`Item ${code} not found in master catalog`);
    }
    this.config.enabledItems[normalizedCode] = Boolean(enabled);
    await this.storage.saveConfig(this.config);
    return { code: normalizedCode, enabled: this.config.enabledItems[normalizedCode] };
  }

  async setMultipleItemsEnabled(updates: Record<string, unknown>): Promise<Record<string, boolean>> {
    for (const [code, enabled] of Object.entries(updates)) {
      const normalizedCode = code.trim().toUpperCase();
      if (MASTER_ITEMS_BY_CODE.has(normalizedCode)) {
        this.config.enabledItems[normalizedCode] = Boolean(enabled);
      }
    }
    await this.storage.saveConfig(this.config);
    return { ...this.config.enabledItems };
  }

  async bulkToggleCategory(category: string, enabled: boolean): Promise<MasterItemWithState[]> {
    const target = category.trim().toLowerCase();
    for (const item of MASTER_ITEMS) {
      if (target === 'all' || item.category === target) {
        this.config.enabledItems[item.code] = Boolean(enabled);
      }
    }
    await this.storage.saveConfig(this.config);
    return this.getMasterItems();
  }

  async setScrapeInterval(seconds: number): Promise<number> {
    const val = Number.parseInt(String(seconds), 10);
    if (!Number.isFinite(val) || val < 5 || val > 3600) {
      throw new Error('Scrape interval must be between 5 and 3600 seconds');
    }
    this.config.scrapeIntervalSeconds = val;
    await this.storage.saveConfig(this.config);
    return val;
  }

  async setAutoScrape(enabled: boolean): Promise<boolean> {
    this.config.autoScrape = Boolean(enabled);
    await this.storage.saveConfig(this.config);
    return this.config.autoScrape;
  }

  async setTgjuUrl(url: string): Promise<string> {
    const cleaned = url.trim();
    if (!isAllowedTgjuUrl(cleaned)) {
      throw new Error(`TGJU URL must be one of the official nodes: ${ALLOWED_TGJU_URLS.join(', ')}`);
    }
    this.config.tgjuUrl = cleaned;
    await this.storage.saveConfig(this.config);
    return cleaned;
  }

  async setSourceEnabled(sourceId: string, enabled: boolean): Promise<{ sourceId: string; enabled: boolean }> {
    const normalized = sourceId.trim().toLowerCase();
    if (!(DEFAULT_SOURCE_IDS as readonly string[]).includes(normalized)) {
      throw new Error(`Unknown source provider "${sourceId}"`);
    }
    this.config.enabledSources[normalized] = Boolean(enabled);
    await this.storage.saveConfig(this.config);
    return { sourceId: normalized, enabled: this.config.enabledSources[normalized] };
  }

  async setOutlierThresholdPercent(threshold: number): Promise<number> {
    const parsed = Number(threshold);
    if (!Number.isFinite(parsed) || parsed < 1 || parsed > 50) {
      throw new Error('Outlier threshold must be between 1 and 50 percent');
    }
    this.config.outlierThresholdPercent = Number(parsed.toFixed(1));
    await this.storage.saveConfig(this.config);
    return this.config.outlierThresholdPercent;
  }
}
