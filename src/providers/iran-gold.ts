import { fetchJsonSafe, rialToToman, toPositiveNumber, type PriceProvider, type RawProviderQuote } from './types';

function normalizeGoldGramToman(raw: number | null): number | null {
  if (!raw || raw <= 0) return null;
  // Iranian 18K gold per gram is typically 2M-20M Toman; per milligram in Rial is ~20k-200k; per gram in Rial is ~20M-200M.
  if (raw < 100_000) {
    // Milligram in Toman -> * 1000
    return Math.round(raw * 1000);
  }
  if (raw >= 100_000 && raw < 1_000_000) {
    // Milligram in Rial -> * 100
    return Math.round(raw * 100);
  }
  if (raw >= 25_000_000) {
    // Gram in Rial -> / 10
    return rialToToman(raw);
  }
  return Math.round(raw);
}

export const milliGoldProvider: PriceProvider = {
  id: 'milligold',
  name: 'Milli Gold',
  nameFa: 'میلی گلد',
  category: 'gold_platform',
  websiteUrl: 'https://milli.gold',
  async fetchQuotes(ctx) {
    const data = await fetchJsonSafe<{ price18?: number | string; data?: { price18?: number | string; price?: number | string } }>(
      'https://milli.gold/api/v1/public/milli-price/external',
      ctx,
    );
    const raw = toPositiveNumber(data?.price18 ?? data?.data?.price18 ?? data?.data?.price);
    const gramToman = normalizeGoldGramToman(raw);
    if (!gramToman) throw new Error('Missing 18K price from Milli Gold');
    return [{ code: 'GERAM18', toman: gramToman }];
  },
};

export const wallGoldProvider: PriceProvider = {
  id: 'wallgold',
  name: 'WallGold',
  nameFa: 'وال‌گلد',
  category: 'gold_platform',
  websiteUrl: 'https://wallgold.ir',
  async fetchQuotes(ctx) {
    const data = await fetchJsonSafe<{
      result?: {
        price?: number | string;
        buyPrice?: number | string;
        sellPrice?: number | string;
        coins?: Record<string, { price?: number | string }>;
      };
    }>('https://api.wallgold.ir/api/v1/price?symbol=GLD_18C_750TMN&side=buy', ctx);

    const buy = normalizeGoldGramToman(toPositiveNumber(data?.result?.price ?? data?.result?.buyPrice));
    if (!buy) throw new Error('Missing WallGold 18K gold price');

    const out: RawProviderQuote[] = [{ code: 'GERAM18', toman: buy, buyToman: buy }];
    return out;
  },
};

export const goldikaProvider: PriceProvider = {
  id: 'goldika',
  name: 'Goldika',
  nameFa: 'گلدیکا',
  category: 'gold_platform',
  websiteUrl: 'https://goldika.ir',
  async fetchQuotes(ctx) {
    const data = await fetchJsonSafe<{
      buy?: number | string;
      sell?: number | string;
      price?: number | string;
      data?: { buy?: number | string; sell?: number | string };
    }>('https://api.goldika.ir/api/v1/price', ctx);

    const buy = normalizeGoldGramToman(toPositiveNumber(data?.buy ?? data?.data?.buy ?? data?.price));
    const sell = normalizeGoldGramToman(toPositiveNumber(data?.sell ?? data?.data?.sell));
    const toman = buy && sell ? Math.round((buy + sell) / 2) : (buy ?? sell);
    if (!toman) throw new Error('Missing 18K gold price from Goldika');
    return [{ code: 'GERAM18', toman, buyToman: buy, sellToman: sell }];
  },
};

export const talaseaProvider: PriceProvider = {
  id: 'talasea',
  name: 'Talasea',
  nameFa: 'طلاسی',
  category: 'gold_platform',
  websiteUrl: 'https://talasea.ir',
  async fetchQuotes(ctx) {
    const data = await fetchJsonSafe<{
      price?: number | string;
      buy_price?: number | string;
      sell_price?: number | string;
      data?: { price?: number | string };
    }>('https://api.talasea.ir/api/market/getGoldPrice', ctx);

    const buy = normalizeGoldGramToman(toPositiveNumber(data?.buy_price ?? data?.price ?? data?.data?.price));
    const sell = normalizeGoldGramToman(toPositiveNumber(data?.sell_price));
    const toman = buy && sell ? Math.round((buy + sell) / 2) : (buy ?? sell);
    if (!toman) throw new Error('Missing 18K gold price from Talasea');
    return [{ code: 'GERAM18', toman, buyToman: buy, sellToman: sell }];
  },
};

export const daricProvider: PriceProvider = {
  id: 'daric',
  name: 'Daric',
  nameFa: 'داریک',
  category: 'gold_platform',
  websiteUrl: 'https://daric.gold',
  async fetchQuotes(ctx) {
    const data = await fetchJsonSafe<{
      data?: {
        gold18?: number | string;
        price?: number | string;
        buy?: number | string;
        sell?: number | string;
      };
    }>('https://api.daric.gold/api/v1/public/prices', ctx);

    const buy = normalizeGoldGramToman(toPositiveNumber(data?.data?.buy ?? data?.data?.gold18 ?? data?.data?.price));
    const sell = normalizeGoldGramToman(toPositiveNumber(data?.data?.sell));
    const toman = buy && sell ? Math.round((buy + sell) / 2) : (buy ?? sell);
    if (!toman) throw new Error('Missing 18K gold price from Daric');
    return [{ code: 'GERAM18', toman, buyToman: buy, sellToman: sell }];
  },
};

export const melliGoldProvider: PriceProvider = {
  id: 'melligold',
  name: 'MelliGold',
  nameFa: 'ملی‌گلد',
  category: 'gold_platform',
  websiteUrl: 'https://melligold.com',
  async fetchQuotes(ctx) {
    const data = await fetchJsonSafe<{
      price?: number | string;
      data?: { price?: number | string; buy_price?: number | string; sell_price?: number | string };
    }>('https://api.melligold.com/api/v1/public/gold-price', ctx);

    const buy = normalizeGoldGramToman(toPositiveNumber(data?.data?.buy_price ?? data?.data?.price ?? data?.price));
    const sell = normalizeGoldGramToman(toPositiveNumber(data?.data?.sell_price));
    const toman = buy && sell ? Math.round((buy + sell) / 2) : (buy ?? sell);
    if (!toman) throw new Error('Missing 18K gold price from MelliGold');
    return [{ code: 'GERAM18', toman, buyToman: buy, sellToman: sell }];
  },
};

export const IRAN_GOLD_PROVIDERS: PriceProvider[] = [
  milliGoldProvider,
  wallGoldProvider,
  goldikaProvider,
  talaseaProvider,
  daricProvider,
  melliGoldProvider,
];
