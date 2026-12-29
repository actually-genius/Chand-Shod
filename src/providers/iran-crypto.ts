import {
  fetchJsonSafe,
  fetchJsonWithFallback,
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
    const data = await fetchJsonWithFallback<
      | Array<{ symbol?: string; price?: string; daily_change_price?: number }>
      | { results?: Array<{ code?: string; price?: string; currency1?: { code?: string }; currency2?: { code?: string } }> }
    >(['https://api.bitpin.ir/api/v1/mkt/tickers/', 'https://api.bitpin.org/api/v1/mkt/tickers/'], ctx, {
      Origin: 'https://bitpin.ir',
      Referer: 'https://bitpin.ir/',
    });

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
          if (quote.toUpperCase() === 'IRT') {
            entry.toman = Math.round(price);
            if (typeof row.daily_change_price === 'number') entry.changePercent = row.daily_change_price;
          } else if (quote.toUpperCase() === 'USDT') {
            entry.usd = price;
          }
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
    const data = await fetchJsonWithFallback<{
      data?: Array<{
        base_currency_symbol?: { en?: string };
        quote_currency_symbol?: { en?: string };
        buy?: number;
        sell?: number;
        is_delist?: number | boolean;
        financial?: { last24h?: { close?: number; change_percent?: number } };
      }>;
    }>(
      [
        'https://api.ramzinex.ir/exchange/api/v1.0/exchange/pairs',
        'https://ramzinex.com/exchange/api/v1.0/exchange/pairs',
        'https://publicapi.ramzinex.com/exchange/api/v1.0/exchange/pairs',
      ],
      ctx,
      {
        Origin: 'https://ramzinex.com',
        Referer: 'https://ramzinex.com/',
        'Accept-Language': 'fa-IR,fa;q=0.9,en;q=0.8',
        'sec-fetch-site': 'same-site',
        'sec-fetch-mode': 'cors',
        'sec-fetch-dest': 'empty',
      },
    );

    const pairs = data?.data;
    if (!Array.isArray(pairs)) throw new Error('Invalid Ramzinex payload');

    const byCode = new Map<string, RawProviderQuote>();
    for (const p of pairs) {
      if (p.is_delist) continue;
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
          if (typeof p.financial?.last24h?.change_percent === 'number') {
            entry.changePercent = p.financial.last24h.change_percent;
          }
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
    const data = await fetchJsonSafe<
      Array<{
        asset?: string;
        buyAmt?: string | number;
        sellAmt?: string | number;
        priceDollar?: string | number;
        priceChange?: string | number;
        allowBuy?: boolean;
        allowSell?: boolean;
      }>
    >('https://azapi.ok-ex.io/api/v1/asset/otc/tickers', ctx, {
      Origin: 'https://ok-ex.io',
      Referer: 'https://ok-ex.io/',
    });

    if (!Array.isArray(data)) throw new Error('Invalid OK Exchange payload');

    const byCode = new Map<string, RawProviderQuote>();
    for (const t of data) {
      if (t.allowBuy === false && t.allowSell === false) continue;
      const asset = (t.asset || '').trim().toUpperCase();
      if (!asset) continue;
      const a = toPositiveNumber(t.buyAmt);
      const b = toPositiveNumber(t.sellAmt);
      if (!a && !b) continue;

      const buyToman = a && b ? Math.round(Math.min(a, b)) : Math.round((a ?? b) as number);
      const sellToman = a && b ? Math.round(Math.max(a, b)) : Math.round((a ?? b) as number);
      const toman = Math.round((buyToman + sellToman) / 2);
      const rawCh = Number.parseFloat(String(t.priceChange ?? ''));
      const changePercent = Number.isFinite(rawCh) ? rawCh : null;

      for (const code of mapCryptoAlias(asset)) {
        const usd = code === 'USDT' ? 1 : toPositiveNumber(t.priceDollar);
        byCode.set(code, { code, toman, buyToman, sellToman, usd, changePercent });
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
  websiteUrl: 'https://abantether.ir',
  async fetchQuotes(ctx) {
    const data = await fetchJsonSafe<{
      data?: Array<{
        symbol?: string;
        coin_type?: string;
        is_active?: boolean;
        price_buy?: number | string;
        price_sell?: number | string;
        tether_price?: number | string;
        percent_change_24h?: number | string;
      }>;
    }>('https://api.abantether.ir/api/v2/manager/coins', ctx, {
      Origin: 'https://abantether.ir',
      Referer: 'https://abantether.ir/',
    });

    const rows = data?.data;
    if (!Array.isArray(rows)) throw new Error('Invalid AbanTether payload');

    const out: RawProviderQuote[] = [];
    for (const item of rows) {
      if (item.coin_type && item.coin_type !== 'COIN') continue;
      if (item.is_active === false) continue;
      const sym = item?.symbol || '';
      const a = toPositiveNumber(item?.price_buy);
      const b = toPositiveNumber(item?.price_sell);
      const buyToman = a && b ? Math.round(Math.min(a, b)) : a ? Math.round(a) : b ? Math.round(b) : null;
      const sellToman = a && b ? Math.round(Math.max(a, b)) : buyToman;
      const usd = toPositiveNumber(item?.tether_price);
      const toman = buyToman && sellToman ? Math.round((buyToman + sellToman) / 2) : (buyToman ?? sellToman);
      if (!toman && !usd) continue;
      const rawCh = Number.parseFloat(String(item?.percent_change_24h ?? ''));
      pushAliasedQuote(out, sym, {
        toman,
        buyToman,
        sellToman,
        usd,
        changePercent: Number.isFinite(rawCh) ? rawCh : null,
      });
    }
    return out;
  },
};

export const tetherLandProvider: PriceProvider = {
  id: 'tetherland',
  name: 'TetherLand',
  nameFa: 'تترلند',
  category: 'crypto_exchange',
  websiteUrl: 'https://tetherland.ir',
  async fetchQuotes(ctx) {
    try {
      const v5 = await fetchJsonSafe<{
        data?: Array<{
          symbol?: string;
          toman_amount?: number | string;
          price?: number | string;
          changes_24h?: number | string;
        }>;
      }>('https://service.tetherland.ir/api/v5/currencies', ctx, {
        Origin: 'https://tetherland.ir',
        Referer: 'https://tetherland.ir/',
      });
      if (Array.isArray(v5?.data) && v5.data.length > 0) {
        const out: RawProviderQuote[] = [];
        for (const row of v5.data) {
          const sym = row.symbol || '';
          const tomanRaw = toPositiveNumber(row.toman_amount);
          const toman = tomanRaw ? Math.round(tomanRaw) : null;
          const usd = toPositiveNumber(row.price);
          if (!toman && !usd) continue;
          const rawCh = Number.parseFloat(String(row.changes_24h ?? ''));
          pushAliasedQuote(out, sym, {
            toman,
            usd,
            changePercent: Number.isFinite(rawCh) ? rawCh : null,
          });
        }
        if (out.length > 0) return out;
      }
    } catch {
      // Fall back to the lightweight USDT-only endpoint below.
    }

    const data = await fetchJsonSafe<{
      data?: {
        currencies?: {
          USDT?: { price?: number; diff24d?: number | string };
        };
      };
    }>('https://api.tetherland.ir/currencies', ctx, {
      Origin: 'https://tetherland.ir',
      Referer: 'https://tetherland.ir/',
    });

    const usdt = data?.data?.currencies?.USDT;
    const price = toPositiveNumber(usdt?.price);
    if (!price) throw new Error('Missing USDT quote in TetherLand payload');
    const rawCh = Number.parseFloat(String(usdt?.diff24d ?? ''));

    return [
      {
        code: 'USDT',
        toman: Math.round(price),
        usd: 1,
        changePercent: Number.isFinite(rawCh) ? rawCh : null,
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
    const headers = { Origin: 'https://bit24.cash', Referer: 'https://bit24.cash/' };
    const [proRes, megaRes] = await Promise.allSettled([
      fetchJsonSafe<{
        data?: {
          results?: Array<{
            each_price?: number | string;
            base_coin?: { symbol?: string };
            quote_coin?: { symbol?: string };
            market_24h_information?: {
              last_price?: number | string;
              change_percent?: number | string;
            };
          }>;
        };
      }>('https://pro.bit24.cash/api/v3/markets?per_page=100&page=1', ctx, headers),
      fetchJsonSafe<{
        data?: {
          coins?: Array<{
            symbol?: string;
            price_irt?: number | string;
            price_usd?: number | string;
            change?: number | string;
          }>;
        };
      }>('https://api.bit24.cash/api/v3/mega-menu-coins', ctx, headers),
    ]);

    const byCode = new Map<string, RawProviderQuote>();

    if (proRes.status === 'fulfilled' && Array.isArray(proRes.value?.data?.results)) {
      for (const r of proRes.value.data.results) {
        const base = r.base_coin?.symbol || '';
        const quote = (r.quote_coin?.symbol || '').toUpperCase();
        const price =
          toPositiveNumber(r.market_24h_information?.last_price) ?? toPositiveNumber(r.each_price);
        if (!base || !price) continue;
        const rawCh = Number.parseFloat(String(r.market_24h_information?.change_percent ?? ''));

        for (const code of mapCryptoAlias(base)) {
          const entry = byCode.get(code) ?? { code };
          if (quote === 'IRT') {
            entry.toman = Math.round(price);
            if (Number.isFinite(rawCh)) entry.changePercent = rawCh;
          } else if (quote === 'USDT') {
            entry.usd = price;
          }
          byCode.set(code, entry);
        }
      }
    }

    if (megaRes.status === 'fulfilled' && Array.isArray(megaRes.value?.data?.coins)) {
      for (const c of megaRes.value.data.coins) {
        const sym = c.symbol || '';
        const tomanRaw = toPositiveNumber(c.price_irt);
        const usd = toPositiveNumber(c.price_usd);
        const rawCh = Number.parseFloat(String(c.change ?? ''));
        for (const code of mapCryptoAlias(sym)) {
          const entry = byCode.get(code) ?? { code };
          if (!entry.toman && tomanRaw) entry.toman = Math.round(tomanRaw);
          if (!entry.usd && usd) entry.usd = usd;
          if (entry.changePercent == null && Number.isFinite(rawCh)) entry.changePercent = rawCh;
          byCode.set(code, entry);
        }
      }
    }

    const out = Array.from(byCode.values()).filter((q) => q.toman != null || q.usd != null);
    if (out.length === 0) {
      throw new Error(
        proRes.status === 'rejected' ? (proRes.reason as Error)?.message || 'Bit24 fetch failed' : 'Invalid Bit24 payload',
      );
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
          buy_price?: number | string;
          sell_price?: number | string;
          price_usd?: number | string;
          sell_price_usd?: number | string;
          percent_change_24h?: number | string;
        }>;
      };
    }>('https://api.sarmayex.com/api/v1/public/currencies', ctx);

    const rows = data?.data?.currencies;
    if (!Array.isArray(rows)) throw new Error('Invalid Sarmayex payload');

    const out: RawProviderQuote[] = [];
    for (const r of rows) {
      const sym = r.symbol || '';
      const buy = toPositiveNumber(r.buy_price ?? r.buy_irt);
      const sell = toPositiveNumber(r.sell_price ?? r.sell_irt);
      const usd = toPositiveNumber(r.sell_price_usd ?? r.price_usd);
      const toman = buy && sell ? Math.round((buy + sell) / 2) : (buy ?? sell);
      if (!toman && !usd) continue;
      const rawCh = Number.parseFloat(String(r.percent_change_24h ?? ''));
      pushAliasedQuote(out, sym, {
        toman,
        buyToman: buy && sell ? Math.round(Math.min(buy, sell)) : buy ? Math.round(buy) : sell ? Math.round(sell) : null,
        sellToman: buy && sell ? Math.round(Math.max(buy, sell)) : buy ? Math.round(buy) : sell ? Math.round(sell) : null,
        usd,
        changePercent: Number.isFinite(rawCh) ? rawCh : null,
      });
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
