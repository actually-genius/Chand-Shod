import type { SourceCategory } from '../types';
import { GLOBAL_API_PROVIDERS } from './global-feeds';
import { IRAN_CRYPTO_PROVIDERS } from './iran-crypto';
import { IRAN_GOLD_PROVIDERS } from './iran-gold';
import type { PriceProvider } from './types';

export interface ProviderMetadata {
  id: string;
  name: string;
  nameFa: string;
  category: SourceCategory;
  websiteUrl: string;
}

export const TGJU_PROVIDER_META: ProviderMetadata = {
  id: 'tgju',
  name: 'TGJU Multi-Node',
  nameFa: 'تی‌جی‌جو (چند نود)',
  category: 'iran_market',
  websiteUrl: 'https://www.tgju.org',
};

export const SECONDARY_PROVIDERS: PriceProvider[] = [
  ...IRAN_CRYPTO_PROVIDERS,
  ...IRAN_GOLD_PROVIDERS,
  ...GLOBAL_API_PROVIDERS,
];

export const ALL_PROVIDER_METADATA: ProviderMetadata[] = [
  TGJU_PROVIDER_META,
  ...SECONDARY_PROVIDERS.map((p) => ({
    id: p.id,
    name: p.name,
    nameFa: p.nameFa,
    category: p.category,
    websiteUrl: p.websiteUrl,
  })),
];

export const PROVIDER_META_BY_ID = new Map<string, ProviderMetadata>(
  ALL_PROVIDER_METADATA.map((m) => [m.id, m]),
);
