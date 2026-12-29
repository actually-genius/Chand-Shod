import {
  fetchJsonSafe,
  fetchJsonWithCookieRedirect,
  rialToToman,
  toPositiveNumber,
  type PriceProvider,
  type RawProviderQuote,
} from './types';

function normalizeGoldGramToman(raw: number | null): number | null {
  if (!raw || raw <= 0) return null;
  // Iranian 18K gold per gram is >20M Toman (200M+ Rial); per milligram in Toman is ~20k-100k; in Rial is ~200k-1M.
  if (raw < 100_000) {
    // Milligram in Toman -> * 1000
    return Math.round(raw * 1000);
  }
  if (raw >= 100_000 && raw < 1_000_000) {
    // Milligram in Rial -> * 100
    return Math.round(raw * 100);
  }
  if (raw >= 100_000_000) {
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
      data?: {
        buy?: number | string;
        sell?: number | string;
        price?: { buy?: number | string; sell?: number | string };
        discounted_price?: { buy?: number | string; sell?: number | string };
      };
    }>('https://api.goldika.ir/api/public/price', ctx, {
      Origin: 'https://goldika.ir',
      Referer: 'https://goldika.ir/',
    });

    const p = data?.data?.price ?? data?.data?.discounted_price;
    const rawBuy = toPositiveNumber(p?.buy ?? data?.data?.buy ?? data?.buy ?? data?.price);
    const rawSell = toPositiveNumber(p?.sell ?? data?.data?.sell ?? data?.sell);
    const a = normalizeGoldGramToman(rawBuy);
    const b = normalizeGoldGramToman(rawSell);
    const buyToman = a && b ? Math.min(a, b) : (a ?? b);
    const sellToman = a && b ? Math.max(a, b) : (a ?? b);
    const toman = buyToman && sellToman ? Math.round((buyToman + sellToman) / 2) : (buyToman ?? sellToman);
    if (!toman) throw new Error('Missing 18K gold price from Goldika');
    return [{ code: 'GERAM18', toman, buyToman, sellToman }];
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
      Data?: {
        BestBuyPrice?: number | string;
        BestSellPrice?: number | string;
      };
      data?: {
        gold18?: number | string;
        price?: number | string;
        buy?: number | string;
        sell?: number | string;
      };
    }>('https://apisc.daric.gold/loan/api/v1/User/Collateral/GetGoldlPrice', ctx, {
      Origin: 'https://daric.gold',
      Referer: 'https://daric.gold/',
      'Accept-Language': 'fa-IR,fa;q=0.9,en;q=0.8',
      'sec-fetch-site': 'same-site',
      'sec-fetch-mode': 'cors',
      'sec-fetch-dest': 'empty',
    });

    const rawA = toPositiveNumber(data?.Data?.BestBuyPrice ?? data?.data?.buy ?? data?.data?.gold18 ?? data?.data?.price);
    const rawB = toPositiveNumber(data?.Data?.BestSellPrice ?? data?.data?.sell);
    const a = normalizeGoldGramToman(rawA);
    const b = normalizeGoldGramToman(rawB);
    const buyToman = a && b ? Math.min(a, b) : (a ?? b);
    const sellToman = a && b ? Math.max(a, b) : (a ?? b);
    const toman = buyToman && sellToman ? Math.round((buyToman + sellToman) / 2) : (buyToman ?? sellToman);
    if (!toman) throw new Error('Missing 18K gold price from Daric');
    return [{ code: 'GERAM18', toman, buyToman, sellToman }];
  },
};

export const melliGoldProvider: PriceProvider = {
  id: 'melligold',
  name: 'MelliGold',
  nameFa: 'ملی‌گلد',
  category: 'gold_platform',
  websiteUrl: 'https://melligold.com',
  async fetchQuotes(ctx) {
    const data = await fetchJsonWithCookieRedirect<{
      price?: number | string;
      data?: {
        price_buy?: number | string;
        price_sell?: number | string;
        price?: number | string;
        buy_price?: number | string;
        sell_price?: number | string;
      };
    }>('https://melligold.com/api/v1/exchange/buy-sell-price/?symbol=XAU18&format=json', ctx, {
      Referer: 'https://melligold.com/',
      'Accept-Language': 'fa-IR,fa;q=0.9,en;q=0.8',
    });

    const rawA = toPositiveNumber(data?.data?.price_buy ?? data?.data?.buy_price ?? data?.data?.price ?? data?.price);
    const rawB = toPositiveNumber(data?.data?.price_sell ?? data?.data?.sell_price);
    const a = normalizeGoldGramToman(rawA);
    const b = normalizeGoldGramToman(rawB);
    const buyToman = a && b ? Math.min(a, b) : (a ?? b);
    const sellToman = a && b ? Math.max(a, b) : (a ?? b);
    const toman = buyToman && sellToman ? Math.round((buyToman + sellToman) / 2) : (buyToman ?? sellToman);
    if (!toman) throw new Error('Missing 18K gold price from MelliGold');
    return [{ code: 'GERAM18', toman, buyToman, sellToman }];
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
