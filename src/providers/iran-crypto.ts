import {
  fetchJsonSafe,
  mapCryptoAlias,
  rialToToman,
  toPositiveNumber,
  type PriceProvider,
  type RawProviderQuote,
} from './types';

function pushAliasedQuote(
  out: RawProviderQuote[],
  rawSymbol: string,
  quote: Omit<RawProviderQuote, 'code'>,
): void {
  const codes = mapCryptoAlias(rawSymbol);
  for (const code of codes) {
    out.push({ code, ...quote });
  }
}

export const nobitexProvider: PriceProvider = {
  id: 'nobitex',
  name: 'Nobitex',
  nameFa: 'نوبیتکس',
  category: 'crypto_exchange',
  websiteUrl: 'https://nobitex.ir',
  async fetchQuotes(ctx) {
    const data = await fetchJsonSafe<{
      status?: string;
      stats?: Record<string, { latest?: string; bestBuy?: string; bestSell?: string; dayChange?: string }>;
    }>('https://apiv2.nobitex.ir/market/stats', ctx);

    const stats = data?.stats;
    if (!stats || typeof stats !== 'object') throw new Error('Invalid Nobitex stats payload');

    const byCode = new Map<string, RawProviderQuote>();
    for (const [pair, info] of Object.entries(stats)) {
      const [base, quote] = pair.toLowerCase().split('-');
      if (!base || !quote) continue;
      const codes = mapCryptoAlias(base);
      if (codes.length === 0) continue;

      const latest = toPositiveNumber(info.latest);
      if (!latest) continue;

      for (const code of codes) {
        const entry = byCode.get(code) ?? { code };
        if (quote === 'rls') {
          entry.toman = rialToToman(latest);
          entry.buyToman = rialToToman(toPositiveNumber(info.bestBuy));
          entry.sellToman = rialToToman(toPositiveNumber(info.bestSell));
          const ch = Number.parseFloat(String(info.dayChange ?? ''));
          if (Number.isFinite(ch)) entry.changePercent = ch;
        } else if (quote === 'usdt') {
          entry.usd = latest;
        }
        byCode.set(code, entry);
      }
    }

    return Array.from(byCode.values()).filter((q) => q.toman !== null || q.usd !== null);
  },
};

export const wallexProvider: PriceProvider = {
  id: 'wallex',
  name: 'Wallex',
  nameFa: 'والکس',
  category: 'crypto_exchange',
  websiteUrl: 'https://wallex.ir',
  async fetchQuotes(ctx) {
    const data = await fetchJsonSafe<{
      result?: {
        symbols?: Record<
          string,
          {
            baseAsset?: string;
            quoteAsset?: string;
            stats?: { lastPrice?: string; bidPrice?: string; askPrice?: string; '24h_ch'?: number };
          }
        >;
      };
    }>('https://api.wallex.ir/v1/markets', ctx);

    const symbols = data?.result?.symbols;
    if (!symbols || typeof symbols !== 'object') throw new Error('Invalid Wallex markets payload');

    const byCode = new Map<string, RawProviderQuote>();
    for (const market of Object.values(symbols)) {
      const base = market.baseAsset || '';
      const quote = (market.quoteAsset || '').toUpperCase();
      const codes = mapCryptoAlias(base);
      if (codes.length === 0) continue;

      const last = toPositiveNumber(market.stats?.lastPrice);
      if (!last) continue;

      for (const code of codes) {
        const entry = byCode.get(code) ?? { code };
        if (quote === 'TMN') {
          entry.toman = Math.round(last);
          entry.buyToman = toPositiveNumber(market.stats?.bidPrice);
          entry.sellToman = toPositiveNumber(market.stats?.askPrice);
          if (typeof market.stats?.['24h_ch'] === 'number') entry.changePercent = market.stats['24h_ch'];
        } else if (quote === 'USDT') {
          entry.usd = last;
        }
        byCode.set(code, entry);
      }
    }

    return Array.from(byCode.values());
  },
};

export const bitpinProvider: PriceProvider = {
  id: 'bitpin',
  name: 'Bitpin',
  nameFa: 'بیت‌پین',
  category: 'crypto_exchange',
  websiteUrl: 'https://bitpin.ir',
  async fetchQuotes(ctx) {
    const data = await fetchJsonSafe<
      Array<{ symbol?: string; price?: string; daily_change_price?: number }> | { results?: Array<{ code?: string; price?: string; currency1?: { code?: string }; currency2?: { code?: string } }> }
    >('https://api.bitpin.ir/v1/mkt/tickers/', ctx);

    const out: RawProviderQuote[] = [];
    const byCode = new Map<string, RawProviderQuote>();

    if (Array.isArray(data)) {
      for (const row of data) {
        const sym = row.symbol || '';
        const [base, quote] = sym.split('_');
        if (!base || !quote) continue;
        const price = toPositiveNumber(row.price);
        if (!price) continue;
        for (const code of mapCryptoAlias(base)) {
          const entry = byCode.get(code) ?? { code };
          if (quote.toUpperCase() === 'IRT') entry.toman = Math.round(price);
          else if (quote.toUpperCase() === 'USDT') entry.usd = price;
          byCode.set(code, entry);
        }
      }
      return Array.from(byCode.values());
    }

    if (Array.isArray(data?.results)) {
      for (const row of data.results) {
        const base = row.currency1?.code || '';
        const quote = (row.currency2?.code || '').toUpperCase();
        const price = toPositiveNumber(row.price);
        if (!price) continue;
        if (quote === 'IRT') pushAliasedQuote(out, base, { toman: Math.round(price) });
        else if (quote === 'USDT') pushAliasedQuote(out, base, { usd: price });
      }
    }
    return out;
  },
};

export const tabdealProvider: PriceProvider = {
  id: 'tabdeal',
  name: 'Tabdeal',
  nameFa: 'تبدیل',
  category: 'crypto_exchange',
  websiteUrl: 'https://tabdeal.org',
  async fetchQuotes(ctx) {
    const data = await fetchJsonSafe<
      Array<{
        symbol?: string;
        price?: string;
        markets?: Array<{ symbol?: string; name_en?: string; price?: string }>;
      }>
    >('https://api1.tabdeal.org/r/plots/currency_prices/', ctx);

    if (!Array.isArray(data)) throw new Error('Invalid Tabdeal payload');

    const byCode = new Map<string, RawProviderQuote>();
    for (const item of data) {
      const base = item.symbol || '';
      const codes = mapCryptoAlias(base);
      if (codes.length === 0) continue;

      const markets = Array.isArray(item.markets) ? item.markets : [];
      for (const m of markets) {
        const pair = (m.symbol || '').toUpperCase();
        const price = toPositiveNumber(m.price);
        if (!price) continue;
        for (const code of codes) {
          const entry = byCode.get(code) ?? { code };
          if (pair.endsWith('IRT')) entry.toman = Math.round(price);
          else if (pair.endsWith('USDT')) entry.usd = price;
          byCode.set(code, entry);
        }
      }
    }
    return Array.from(byCode.values());
  },
};

export const ramzinexProvider: PriceProvider = {
  id: 'ramzinex',
  name: 'Ramzinex',
  nameFa: 'رمزینکس',
  category: 'crypto_exchange',
  websiteUrl: 'https://ramzinex.com',
  async fetchQuotes(ctx) {
    const data = await fetchJsonSafe<{
      data?: Array<{
        base_currency_symbol?: { en?: string };
        quote_currency_symbol?: { en?: string };
        buy?: number;
        sell?: number;
        financial?: { last24h?: { close?: number } };
      }>;
    }>('https://publicapi.ramzinex.com/exchange/api/v1.0/exchange/pairs', ctx);

    const pairs = data?.data;
    if (!Array.isArray(pairs)) throw new Error('Invalid Ramzinex payload');

    const byCode = new Map<string, RawProviderQuote>();
    for (const p of pairs) {
      const base = p.base_currency_symbol?.en || '';
      const quote = (p.quote_currency_symbol?.en || '').toLowerCase();
      const codes = mapCryptoAlias(base);
      if (codes.length === 0) continue;

      const close = toPositiveNumber(p.financial?.last24h?.close) ?? toPositiveNumber(p.buy);
      if (!close) continue;

      for (const code of codes) {
        const entry = byCode.get(code) ?? { code };
        if (quote === 'irr') {
          entry.toman = rialToToman(close);
          entry.buyToman = rialToToman(toPositiveNumber(p.buy));
          entry.sellToman = rialToToman(toPositiveNumber(p.sell));
        } else if (quote === 'usdt') {
          entry.usd = close;
        }
        byCode.set(code, entry);
      }
    }
    return Array.from(byCode.values());
  },
};

export const okExchangeProvider: PriceProvider = {
  id: 'okexchange',
  name: 'OK Exchange',
  nameFa: 'اوکی‌اکسچنج',
  category: 'crypto_exchange',
  websiteUrl: 'https://ok-ex.io',
  async fetchQuotes(ctx) {
    const data = await fetchJsonSafe<{
      ticker?: Array<{ symbol?: string; last?: string; best_bid?: string; best_ask?: string }>;
    }>('https://azapi.ok-ex.io/oapi/v1/market/tickers', ctx);

    const list = data?.ticker;
    if (!Array.isArray(list)) throw new Error('Invalid OK Exchange payload');

    const byCode = new Map<string, RawProviderQuote>();
    for (const t of list) {
      const parts = (t.symbol || '').toUpperCase().split('-');
      if (parts.length !== 2) continue;
      const [base, quote] = parts;
      const last = toPositiveNumber(t.last);
      if (!last) continue;

      for (const code of mapCryptoAlias(base)) {
        const entry = byCode.get(code) ?? { code };
        if (quote === 'IRT') {
          entry.toman = Math.round(last);
          entry.buyToman = toPositiveNumber(t.best_bid);
          entry.sellToman = toPositiveNumber(t.best_ask);
        } else if (quote === 'USDT') {
          entry.usd = last;
        }
        byCode.set(code, entry);
      }
    }
    return Array.from(byCode.values());
  },
};

export const ompFinexProvider: PriceProvider = {
  id: 'ompfinex',
  name: 'OMPFinex',
  nameFa: 'اوام‌پی فینکس',
  category: 'crypto_exchange',
  websiteUrl: 'https://ompfinex.com',
  async fetchQuotes(ctx) {
    const data = await fetchJsonSafe<{
      data?: Array<{
        base_currency?: { id?: string };
        quote_currency?: { id?: string };
        last_price?: string;
        day_change_percent?: string;
      }>;
    }>('https://api.ompfinex.com/v1/market', ctx);

    const list = data?.data;
    if (!Array.isArray(list)) throw new Error('Invalid OMPFinex payload');

    const byCode = new Map<string, RawProviderQuote>();
    for (const m of list) {
      const base = m.base_currency?.id || '';
      const quote = (m.quote_currency?.id || '').toUpperCase();
      const price = toPositiveNumber(m.last_price);
      if (!price) continue;

      for (const code of mapCryptoAlias(base)) {
        const entry = byCode.get(code) ?? { code };
        if (quote === 'IRR') entry.toman = rialToToman(price);
        else if (quote === 'IRT') entry.toman = Math.round(price);
        else if (quote === 'USDT') entry.usd = price;
        byCode.set(code, entry);
      }
    }
    return Array.from(byCode.values());
  },
};

export const abanTetherProvider: PriceProvider = {
  id: 'abantether',
  name: 'AbanTether',
  nameFa: 'آبان‌تتر',
  category: 'crypto_exchange',
  websiteUrl: 'https://abantether.com',
  async fetchQuotes(ctx) {
    const data = await fetchJsonSafe<
      Record<
        string,
        {
          symbol?: string;
          irtPriceBuy?: number | string;
          irtPriceSell?: number | string;
          usdtPrice?: number | string;
        }
      >
    >('https://abantether.com/api/v1/otc/coin-price', ctx);

    if (!data || typeof data !== 'object') throw new Error('Invalid AbanTether payload');

    const out: RawProviderQuote[] = [];
    for (const [k, item] of Object.entries(data)) {
      const sym = item?.symbol || k;
      const buy = toPositiveNumber(item?.irtPriceBuy);
      const sell = toPositiveNumber(item?.irtPriceSell);
      const usd = toPositiveNumber(item?.usdtPrice);
      const toman = buy && sell ? Math.round((buy + sell) / 2) : (buy ?? sell);
      if (!toman && !usd) continue;
      pushAliasedQuote(out, sym, { toman, buyToman: buy, sellToman: sell, usd });
    }
    return out;
  },
};

export const tetherLandProvider: PriceProvider = {
  id: 'tetherland',
  name: 'TetherLand',
  nameFa: 'تترلند',
  category: 'crypto_exchange',
  websiteUrl: 'https://tetherland.com',
  async fetchQuotes(ctx) {
    const data = await fetchJsonSafe<{
      data?: {
        currencies?: {
          USDT?: { price?: number; diff24d?: number };
        };
      };
    }>('https://api.tetherland.com/currencies', ctx);

    const usdt = data?.data?.currencies?.USDT;
    const price = toPositiveNumber(usdt?.price);
    if (!price) throw new Error('Missing USDT quote in TetherLand payload');

    return [
      {
        code: 'USDT',
        toman: Math.round(price),
        usd: 1,
        changePercent: typeof usdt?.diff24d === 'number' ? usdt.diff24d : null,
      },
    ];
  },
};

export const bit24Provider: PriceProvider = {
  id: 'bit24',
  name: 'Bit24',
  nameFa: 'بیت ۲۴',
  category: 'crypto_exchange',
  websiteUrl: 'https://bit24.cash',
  async fetchQuotes(ctx) {
    const data = await fetchJsonSafe<{
      data?: {
        results?: Array<{
          symbol?: string;
          buy_irt_price?: number | string;
          sell_irt_price?: number | string;
          price?: number | string;
        }>;
      };
    }>('https://bit24.cash/api/v3/markets?page=1&per_page=100', ctx);

    const rows = data?.data?.results;
    if (!Array.isArray(rows)) throw new Error('Invalid Bit24 payload');

    const out: RawProviderQuote[] = [];
    for (const r of rows) {
      const sym = r.symbol || '';
      const buy = toPositiveNumber(r.buy_irt_price);
      const sell = toPositiveNumber(r.sell_irt_price);
      const usd = toPositiveNumber(r.price);
      const toman = buy && sell ? Math.round((buy + sell) / 2) : (buy ?? sell);
      if (!toman && !usd) continue;
      pushAliasedQuote(out, sym, { toman, buyToman: buy, sellToman: sell, usd });
    }
    return out;
  },
};

export const exirProvider: PriceProvider = {
  id: 'exir',
  name: 'Exir',
  nameFa: 'اکسیر',
  category: 'crypto_exchange',
  websiteUrl: 'https://exir.io',
  async fetchQuotes(ctx) {
    const data = await fetchJsonSafe<Record<string, { last?: number | string }>>(
      'https://api.exir.io/v2/tickers',
      ctx,
    );
    if (!data || typeof data !== 'object') throw new Error('Invalid Exir tickers payload');

    const byCode = new Map<string, RawProviderQuote>();
    for (const [pair, val] of Object.entries(data)) {
      const [base, quote] = pair.toLowerCase().split('-');
      const last = toPositiveNumber(val?.last);
      if (!base || !quote || !last) continue;
      for (const code of mapCryptoAlias(base)) {
        const entry = byCode.get(code) ?? { code };
        if (quote === 'irt') entry.toman = Math.round(last);
        else if (quote === 'usdt') entry.usd = last;
        byCode.set(code, entry);
      }
    }
    return Array.from(byCode.values());
  },
};

export const sarmayexProvider: PriceProvider = {
  id: 'sarmayex',
  name: 'Sarmayex',
  nameFa: 'سرمایکس',
  category: 'crypto_exchange',
  websiteUrl: 'https://sarmayex.com',
  async fetchQuotes(ctx) {
    const data = await fetchJsonSafe<{
      data?: {
        currencies?: Array<{
          symbol?: string;
          buy_irt?: number | string;
          sell_irt?: number | string;
          price_usd?: number | string;
        }>;
      };
    }>('https://api.sarmayex.com/api/v1/public/currencies', ctx);

    const rows = data?.data?.currencies;
    if (!Array.isArray(rows)) throw new Error('Invalid Sarmayex payload');

    const out: RawProviderQuote[] = [];
    for (const r of rows) {
      const sym = r.symbol || '';
      const buy = toPositiveNumber(r.buy_irt);
      const sell = toPositiveNumber(r.sell_irt);
      const usd = toPositiveNumber(r.price_usd);
      const toman = buy && sell ? Math.round((buy + sell) / 2) : (buy ?? sell);
      if (!toman && !usd) continue;
      pushAliasedQuote(out, sym, { toman, buyToman: buy, sellToman: sell, usd });
    }
    return out;
  },
};

export const IRAN_CRYPTO_PROVIDERS: PriceProvider[] = [
  nobitexProvider,
  wallexProvider,
  bitpinProvider,
  tabdealProvider,
  ramzinexProvider,
  okExchangeProvider,
  ompFinexProvider,
  abanTetherProvider,
  tetherLandProvider,
  bit24Provider,
  exirProvider,
  sarmayexProvider,
];
