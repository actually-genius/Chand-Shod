import { fetchJsonSafe, toPositiveNumber, type PriceProvider, type RawProviderQuote } from './types';

const FIAT_CROSS_CODES = [
  'EUR',
  'GBP',
  'AED',
  'TRY',
  'CNY',
  'CAD',
  'AUD',
  'CHF',
  'RUB',
  'JPY',
  'IQD',
  'KWD',
  'SAR',
  'QAR',
  'AFN',
  'GEL',
  'AZN',
  'AMD',
  'INR',
  'MYR',
  'THB',
  'SEK',
  'NOK',
  'DKK',
] as const;

const UNIT_MULTIPLIER: Record<string, number> = {
  JPY: 100,
  IQD: 100,
};

function usdPerUnitFromBaseUsdMap(rates: Record<string, number>, code: string): number | null {
  const perUsd = toPositiveNumber(rates[code] ?? rates[code.toLowerCase()]);
  if (!perUsd) return null;
  const mult = UNIT_MULTIPLIER[code] ?? 1;
  return mult / perUsd;
}

export const fawazCurrencyProvider: PriceProvider = {
  id: 'fawaz_currency',
  name: 'Fawaz Currency API',
  nameFa: 'فواز احمد Currency API',
  category: 'global_api',
  websiteUrl: 'https://github.com/fawazahmed0/exchange-api',
  async fetchQuotes(ctx) {
    const data = await fetchJsonSafe<{ usd?: Record<string, number> }>(
      'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json',
      ctx,
    );
    const usdMap = data?.usd;
    if (!usdMap || typeof usdMap !== 'object') throw new Error('Invalid Fawaz Currency payload');

    const out: RawProviderQuote[] = [];
    for (const code of FIAT_CROSS_CODES) {
      const usdVal = usdPerUnitFromBaseUsdMap(usdMap, code);
      if (usdVal) out.push({ code, usd: usdVal });
    }
    return out;
  },
};

export const fawazCryptoProvider: PriceProvider = {
  id: 'fawaz_crypto',
  name: 'Fawaz Crypto API',
  nameFa: 'فواز احمد (رمزارز)',
  category: 'global_api',
  websiteUrl: 'https://github.com/fawazahmed0/exchange-api',
  async fetchQuotes(ctx) {
    const data = await fetchJsonSafe<{ usd?: Record<string, number> }>(
      'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json',
      ctx,
    );
    const usdMap = data?.usd;
    if (!usdMap || typeof usdMap !== 'object') throw new Error('Invalid Fawaz Crypto payload');

    const map: Array<[string, string]> = [
      ['BTC', 'btc'],
      ['ETH', 'eth'],
      ['USDT', 'usdt'],
      ['SOL', 'sol'],
      ['TRX', 'trx'],
      ['TRON', 'trx'],
      ['DOGE', 'doge'],
      ['TON', 'ton'],
      ['BNB', 'bnb'],
      ['XRP', 'xrp'],
      ['ADA', 'ada'],
      ['LTC', 'ltc'],
      ['SHIB', 'shib'],
      ['DOT', 'dot'],
      ['AVAX', 'avax'],
      ['LINK', 'link'],
    ];
    const out: RawProviderQuote[] = [];
    for (const [code, key] of map) {
      const perUsd = toPositiveNumber(usdMap[key]);
      if (perUsd) out.push({ code, usd: 1 / perUsd });
    }
    return out;
  },
};

export const frankfurterProvider: PriceProvider = {
  id: 'frankfurter',
  name: 'Frankfurter (ECB)',
  nameFa: 'فرانکفورتر',
  category: 'global_api',
  websiteUrl: 'https://frankfurter.dev',
  async fetchQuotes(ctx) {
    const data = await fetchJsonSafe<{ rates?: Record<string, number> }>(
      'https://api.frankfurter.dev/v1/latest?base=USD',
      ctx,
    );
    const rates = data?.rates;
    if (!rates || typeof rates !== 'object') throw new Error('Invalid Frankfurter payload');

    const out: RawProviderQuote[] = [];
    for (const code of FIAT_CROSS_CODES) {
      const usdVal = usdPerUnitFromBaseUsdMap(rates, code);
      if (usdVal) out.push({ code, usd: usdVal });
    }
    return out;
  },
};

export const exchangeRateApiProvider: PriceProvider = {
  id: 'exchangerate_api',
  name: 'ExchangeRate-API',
  nameFa: 'اکسچنج‌ریت ای‌پی‌آی',
  category: 'global_api',
  websiteUrl: 'https://www.exchangerate-api.com',
  async fetchQuotes(ctx) {
    const data = await fetchJsonSafe<{ rates?: Record<string, number> }>(
      'https://open.er-api.com/v6/latest/USD',
      ctx,
    );
    const rates = data?.rates;
    if (!rates || typeof rates !== 'object') throw new Error('Invalid ExchangeRate-API payload');

    const out: RawProviderQuote[] = [];
    for (const code of FIAT_CROSS_CODES) {
      const usdVal = usdPerUnitFromBaseUsdMap(rates, code);
      if (usdVal) out.push({ code, usd: usdVal });
    }
    return out;
  },
};

export const coinGeckoProvider: PriceProvider = {
  id: 'coingecko',
  name: 'CoinGecko',
  nameFa: 'کوین‌گکو',
  category: 'global_api',
  websiteUrl: 'https://www.coingecko.com',
  async fetchQuotes(ctx) {
    const ids: Array<[string, string[]]> = [
      ['bitcoin', ['BTC']],
      ['ethereum', ['ETH']],
      ['tether', ['USDT']],
      ['solana', ['SOL']],
      ['tron', ['TRX', 'TRON']],
      ['dogecoin', ['DOGE']],
      ['the-open-network', ['TON']],
      ['binancecoin', ['BNB']],
      ['ripple', ['XRP']],
      ['cardano', ['ADA']],
      ['litecoin', ['LTC']],
      ['shiba-inu', ['SHIB']],
      ['polkadot', ['DOT']],
      ['avalanche-2', ['AVAX']],
      ['chainlink', ['LINK']],
      ['pax-gold', ['PAXG']],
      ['tether-gold', ['XAUT']],
    ];
    const queryIds = ids.map(([id]) => id).join(',');
    const data = await fetchJsonSafe<Record<string, { usd?: number; usd_24h_change?: number }>>(
      `https://api.coingecko.com/api/v3/simple/price?ids=${queryIds}&vs_currencies=usd&include_24hr_change=true`,
      ctx,
    );
    if (!data || typeof data !== 'object') throw new Error('Invalid CoinGecko payload');

    const out: RawProviderQuote[] = [];
    for (const [cgId, codes] of ids) {
      const usd = toPositiveNumber(data[cgId]?.usd);
      if (!usd) continue;
      const ch = typeof data[cgId]?.usd_24h_change === 'number' ? data[cgId].usd_24h_change : null;
      for (const code of codes) {
        out.push({ code, usd, changePercent: ch });
      }
    }
    return out;
  },
};

export const goldApiProvider: PriceProvider = {
  id: 'gold_api',
  name: 'Gold-API',
  nameFa: 'گلد ای‌پی‌آی',
  category: 'global_api',
  websiteUrl: 'https://gold-api.com',
  async fetchQuotes(ctx) {
    const targets: Array<[string, string]> = [
      ['XAU', 'ONS'],
      ['XAG', 'SILVER_ONS'],
      ['XPT', 'PLATINUM'],
      ['XPD', 'PALLADIUM'],
    ];

    const settled = await Promise.allSettled(
      targets.map(async ([sym, code]) => {
        const res = await fetchJsonSafe<{ price?: number }>(`https://api.gold-api.com/price/${sym}`, ctx);
        const price = toPositiveNumber(res?.price);
        if (!price) throw new Error(`Missing ${sym} price`);
        return { code, usd: price } satisfies RawProviderQuote;
      }),
    );

    const out: RawProviderQuote[] = [];
    for (const r of settled) {
      if (r.status === 'fulfilled') out.push(r.value);
    }
    if (out.length === 0) throw new Error('Gold-API returned no valid metal prices');
    return out;
  },
};

export const GLOBAL_API_PROVIDERS: PriceProvider[] = [
  fawazCurrencyProvider,
  fawazCryptoProvider,
  frankfurterProvider,
  exchangeRateApiProvider,
  coinGeckoProvider,
  goldApiProvider,
];
