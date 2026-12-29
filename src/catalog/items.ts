import type { MasterItem, ScraperConfig } from '../types';

export const ALLOWED_TGJU_URLS = [
  'https://call4.tgju.org/ajax.json',
  'https://call1.tgju.org/ajax.json',
  'https://call2.tgju.org/ajax.json',
  'https://call3.tgju.org/ajax.json',
  'https://call5.tgju.org/ajax.json',
  'https://www.tgju.org/ajax.json',
] as const;

export const DEFAULT_TGJU_URL = ALLOWED_TGJU_URLS[0];

export const MASTER_ITEMS: MasterItem[] = [
  // Fiat currencies
  {
    code: 'USD',
    key: 'price_dollar_rl',
    name: 'دلار آمریکا',
    nameEn: 'US Dollar',
    category: 'fiat',
    unit: 'toman',
    defaultEnabled: true,
    description: 'دلار بازار آزاد تهران',
  },
  {
    code: 'EUR',
    key: 'price_eur',
    name: 'یورو',
    nameEn: 'Euro',
    category: 'fiat',
    unit: 'toman',
    defaultEnabled: true,
    description: 'یورو اتحادیه اروپا',
  },
  {
    code: 'GBP',
    key: 'price_gbp',
    name: 'پوند انگلیس',
    nameEn: 'British Pound',
    category: 'fiat',
    unit: 'toman',
    defaultEnabled: true,
    description: 'پوند بریتانیا',
  },
  {
    code: 'AED',
    key: 'price_aed',
    name: 'درهم امارات',
    nameEn: 'UAE Dirham',
    category: 'fiat',
    unit: 'toman',
    defaultEnabled: true,
    description: 'درهم امارات متحده عربی',
  },
  {
    code: 'TRY',
    key: 'price_try',
    name: 'لیر ترکیه',
    nameEn: 'Turkish Lira',
    category: 'fiat',
    unit: 'toman',
    defaultEnabled: true,
    description: 'لیر ترکیه',
  },
  {
    code: 'CNY',
    key: 'price_cny',
    name: 'یوان چین',
    nameEn: 'Chinese Yuan',
    category: 'fiat',
    unit: 'toman',
    defaultEnabled: true,
    description: 'یوان چین',
  },
  {
    code: 'CAD',
    key: 'price_cad',
    name: 'دلار کانادا',
    nameEn: 'Canadian Dollar',
    category: 'fiat',
    unit: 'toman',
    defaultEnabled: true,
    description: 'دلار کانادا',
  },
  {
    code: 'AUD',
    key: 'price_aud',
    name: 'دلار استرالیا',
    nameEn: 'Australian Dollar',
    category: 'fiat',
    unit: 'toman',
    defaultEnabled: true,
    description: 'دلار استرالیا',
  },
  {
    code: 'CHF',
    key: 'price_chf',
    name: 'فرانک سوئیس',
    nameEn: 'Swiss Franc',
    category: 'fiat',
    unit: 'toman',
    defaultEnabled: true,
    description: 'فرانک سوئیس',
  },
  {
    code: 'RUB',
    key: 'price_rub',
    name: 'روبل روسیه',
    nameEn: 'Russian Ruble',
    category: 'fiat',
    unit: 'toman',
    defaultEnabled: true,
    description: 'روبل فدراسیون روسیه',
  },
  {
    code: 'JPY',
    key: 'price_jpy',
    name: '۱۰۰ ین ژاپن',
    nameEn: 'Japanese Yen (100)',
    category: 'fiat',
    unit: 'toman',
    defaultEnabled: false,
    description: '۱۰۰ ین ژاپن',
  },
  {
    code: 'IQD',
    key: 'price_iqd',
    name: '۱۰۰ دینار عراق',
    nameEn: 'Iraqi Dinar (100)',
    category: 'fiat',
    unit: 'toman',
    defaultEnabled: false,
    description: '۱۰۰ دینار عراق',
  },
  {
    code: 'KWD',
    key: 'price_kwd',
    name: 'دینار کویت',
    nameEn: 'Kuwaiti Dinar',
    category: 'fiat',
    unit: 'toman',
    defaultEnabled: false,
    description: 'دینار کویت',
  },
  {
    code: 'SAR',
    key: 'price_sar',
    name: 'ریال عربستان',
    nameEn: 'Saudi Riyal',
    category: 'fiat',
    unit: 'toman',
    defaultEnabled: false,
    description: 'ریال عربستان سعودی',
  },
  {
    code: 'QAR',
    key: 'price_qar',
    name: 'ریال قطر',
    nameEn: 'Qatari Rial',
    category: 'fiat',
    unit: 'toman',
    defaultEnabled: false,
    description: 'ریال قطر',
  },
  {
    code: 'AFN',
    key: 'price_afn',
    name: 'افغانی افغانستان',
    nameEn: 'Afghan Afghani',
    category: 'fiat',
    unit: 'toman',
    defaultEnabled: false,
    description: 'افغانی افغانستان',
  },
  {
    code: 'GEL',
    key: 'price_gel',
    name: 'لاری گرجستان',
    nameEn: 'Georgian Lari',
    category: 'fiat',
    unit: 'toman',
    defaultEnabled: false,
    description: 'لاری گرجستان',
  },
  {
    code: 'AZN',
    key: 'price_azn',
    name: 'منات آذربایجان',
    nameEn: 'Azerbaijani Manat',
    category: 'fiat',
    unit: 'toman',
    defaultEnabled: false,
    description: 'منات جمهوری آذربایجان',
  },
  {
    code: 'AMD',
    key: 'price_amd',
    name: 'درام ارمنستان',
    nameEn: 'Armenian Dram',
    category: 'fiat',
    unit: 'toman',
    defaultEnabled: false,
    description: 'درام ارمنستان',
  },
  {
    code: 'INR',
    key: 'price_inr',
    name: 'روپیه هند',
    nameEn: 'Indian Rupee',
    category: 'fiat',
    unit: 'toman',
    defaultEnabled: false,
    description: 'روپیه هند',
  },
  {
    code: 'MYR',
    key: 'price_myr',
    name: 'رینگیت مالزی',
    nameEn: 'Malaysian Ringgit',
    category: 'fiat',
    unit: 'toman',
    defaultEnabled: false,
    description: 'رینگیت مالزی',
  },
  {
    code: 'THB',
    key: 'price_thb',
    name: 'بات تایلند',
    nameEn: 'Thai Baht',
    category: 'fiat',
    unit: 'toman',
    defaultEnabled: false,
    description: 'بات تایلند',
  },
  {
    code: 'SEK',
    key: 'price_sek',
    name: 'کرون سوئد',
    nameEn: 'Swedish Krona',
    category: 'fiat',
    unit: 'toman',
    defaultEnabled: false,
    description: 'کرون سوئد',
  },
  {
    code: 'NOK',
    key: 'price_nok',
    name: 'کرون نروژ',
    nameEn: 'Norwegian Krone',
    category: 'fiat',
    unit: 'toman',
    defaultEnabled: false,
    description: 'کرون نروژ',
  },
  {
    code: 'DKK',
    key: 'price_dkk',
    name: 'کرون دانمارک',
    nameEn: 'Danish Krone',
    category: 'fiat',
    unit: 'toman',
    defaultEnabled: false,
    description: 'کرون دانمارک',
  },

  // Cryptocurrencies
  {
    code: 'BTC',
    key: 'crypto-bitcoin-irr',
    usdKey: 'crypto-bitcoin',
    name: 'بیت‌کوین',
    nameEn: 'Bitcoin',
    category: 'crypto',
    unit: 'toman',
    defaultEnabled: true,
    description: 'بیت‌کوین (BTC)',
  },
  {
    code: 'ETH',
    key: 'crypto-ethereum-irr',
    usdKey: 'crypto-ethereum',
    name: 'اتریوم',
    nameEn: 'Ethereum',
    category: 'crypto',
    unit: 'toman',
    defaultEnabled: true,
    description: 'اتریوم (ETH)',
  },
  {
    code: 'USDT',
    key: 'crypto-tether-irr',
    usdKey: 'crypto-tether',
    name: 'تتر',
    nameEn: 'Tether USDT',
    category: 'crypto',
    unit: 'toman',
    defaultEnabled: true,
    description: 'استیبل‌کوین تتر دلاری (USDT)',
  },
  {
    code: 'SOL',
    key: 'crypto-solana-irr',
    usdKey: 'crypto-solana',
    name: 'سولانا',
    nameEn: 'Solana',
    category: 'crypto',
    unit: 'toman',
    defaultEnabled: true,
    description: 'سولانا (SOL)',
  },
  {
    code: 'TRON',
    key: 'crypto-tron-irr',
    usdKey: 'crypto-tron',
    name: 'ترون',
    nameEn: 'TRON',
    category: 'crypto',
    unit: 'toman',
    defaultEnabled: true,
    description: 'ترون (TRX/TRON)',
  },
  {
    code: 'TRX',
    key: 'crypto-tron-irr',
    usdKey: 'crypto-tron',
    name: 'تی آر ایکس (ترون)',
    nameEn: 'TRX (TRON)',
    category: 'crypto',
    unit: 'toman',
    defaultEnabled: true,
    description: 'نماد اختصاری TRX ترون',
  },
  {
    code: 'DOGE',
    key: 'crypto-dogecoin-irr',
    usdKey: 'crypto-dogecoin',
    name: 'دوج‌کوین',
    nameEn: 'Dogecoin',
    category: 'crypto',
    unit: 'toman',
    defaultEnabled: true,
    description: 'دوج‌کوین (DOGE)',
  },
  {
    code: 'GRAM1',
    key: 'crypto-gram-1',
    usdKey: 'crypto-gram-1-usd',
    rowId: '1764279',
    name: 'گرام کریپتو ۱ (پریو. تُن‌کوین)',
    nameEn: 'Gram Token #1 (prev. Toncoin)',
    category: 'crypto',
    subgroup: 'three_grams',
    unit: 'toman',
    defaultEnabled: true,
    description: 'توکن گرام ردیف ۱ در صفحه کریپتو TGJU (شناسه ۱۷۶۴۲۷۹)',
  },
  {
    code: 'GRAM2',
    key: 'crypto-gram-2',
    usdKey: 'crypto-gram-2-usd',
    rowId: '1764293',
    name: 'گرام کریپتو ۲ (پریو.تُن‌کوین)',
    nameEn: 'Gram Token #2 (prev. Toncoin)',
    category: 'crypto',
    subgroup: 'three_grams',
    unit: 'toman',
    defaultEnabled: true,
    description: 'توکن گرام ردیف ۲ در صفحه کریپتو TGJU (شناسه ۱۷۶۴۲۹۳)',
  },
  {
    code: 'TON',
    key: 'crypto-toncoin-irr',
    usdKey: 'crypto-toncoin',
    rowId: '764637',
    name: 'تون‌کوین / گرام ۳ (TON)',
    nameEn: 'Toncoin / Gram #3 (TON)',
    category: 'crypto',
    subgroup: 'three_grams',
    unit: 'toman',
    defaultEnabled: true,
    description: 'تون‌کوین تلگرام (ردیف ۳ کریپتو TGJU)',
  },
  {
    code: 'GRAM_CRYPTO',
    key: 'crypto-gram-1',
    usdKey: 'crypto-gram-1-usd',
    rowId: '1764279',
    name: 'گرام کریپتو (عمومی)',
    nameEn: 'Gram Crypto (Token #1 Alias)',
    category: 'crypto',
    subgroup: 'three_grams',
    unit: 'toman',
    defaultEnabled: true,
    description: 'نماد عمومی گرام کریپتو (منطبق بر توکن ۱)',
  },
  {
    code: 'BNB',
    key: 'crypto-binance-coin-irr',
    usdKey: 'crypto-binance-coin',
    name: 'بایننس کوین',
    nameEn: 'Binance Coin (BNB)',
    category: 'crypto',
    unit: 'toman',
    defaultEnabled: false,
    description: 'بایننس کوین (BNB)',
  },
  {
    code: 'XRP',
    key: 'crypto-ripple-irr',
    usdKey: 'crypto-ripple',
    name: 'ریپل',
    nameEn: 'XRP (Ripple)',
    category: 'crypto',
    unit: 'toman',
    defaultEnabled: false,
    description: 'ریپل (XRP)',
  },
  {
    code: 'ADA',
    key: 'crypto-cardano-irr',
    usdKey: 'crypto-cardano',
    name: 'کاردانو',
    nameEn: 'Cardano (ADA)',
    category: 'crypto',
    unit: 'toman',
    defaultEnabled: false,
    description: 'کاردانو (ADA)',
  },
  {
    code: 'LTC',
    key: 'crypto-litecoin-irr',
    usdKey: 'crypto-litecoin',
    name: 'لایت‌کوین',
    nameEn: 'Litecoin (LTC)',
    category: 'crypto',
    unit: 'toman',
    defaultEnabled: false,
    description: 'لایت‌کوین (LTC)',
  },
  {
    code: 'SHIB',
    key: 'crypto-shiba-inu-irr',
    usdKey: 'crypto-shiba-inu',
    name: 'شیبا اینو',
    nameEn: 'Shiba Inu (SHIB)',
    category: 'crypto',
    unit: 'toman',
    defaultEnabled: false,
    description: 'شیبا اینو (SHIB)',
  },
  {
    code: 'DOT',
    key: 'crypto-polkadot-irr',
    usdKey: 'crypto-polkadot',
    name: 'پولکادات',
    nameEn: 'Polkadot (DOT)',
    category: 'crypto',
    unit: 'toman',
    defaultEnabled: false,
    description: 'پولکادات (DOT)',
  },
  {
    code: 'AVAX',
    key: 'crypto-avalanche-irr',
    usdKey: 'crypto-avalanche',
    name: 'آوالانچ',
    nameEn: 'Avalanche (AVAX)',
    category: 'crypto',
    unit: 'toman',
    defaultEnabled: false,
    description: 'آوالانچ (AVAX)',
  },
  {
    code: 'LINK',
    key: 'crypto-chainlink-irr',
    usdKey: 'crypto-chainlink',
    name: 'چین‌لینک',
    nameEn: 'Chainlink (LINK)',
    category: 'crypto',
    unit: 'toman',
    defaultEnabled: false,
    description: 'چین‌لینک (LINK)',
  },

  // Gold and coins
  {
    code: 'GERAM18',
    key: 'geram18',
    name: 'گرم طلای ۱۸ عیار',
    nameEn: '18K Gold Gram',
    category: 'gold',
    subgroup: 'three_grams',
    unit: 'toman',
    defaultEnabled: true,
    description: 'گرم طلای ۱۸ عیار',
  },
  {
    code: 'GERAM24',
    key: 'geram24',
    name: 'گرم طلای ۲۴ عیار',
    nameEn: '24K Gold Gram',
    category: 'gold',
    subgroup: 'three_grams',
    unit: 'toman',
    defaultEnabled: true,
    description: 'گرم طلای ۲۴ عیار خالص',
  },
  {
    code: 'GERAMI',
    key: 'gerami',
    name: 'سکه گرمی',
    nameEn: 'Gerami Coin',
    category: 'coin',
    subgroup: 'three_grams',
    unit: 'toman',
    defaultEnabled: true,
    description: 'سکه گرمی بانک مرکزی',
  },
  {
    code: 'RETAIL_GERAMI',
    key: 'retail_gerami',
    name: 'سکه گرمی (تک‌فروشی)',
    nameEn: 'Retail Gerami Coin',
    category: 'coin',
    subgroup: 'three_grams',
    unit: 'toman',
    defaultEnabled: true,
    description: 'سکه گرمی در بازار تک‌فروشی',
  },
  {
    code: 'MESGHAL',
    key: 'mesghal',
    name: 'مثقال طلا',
    nameEn: 'Gold Mesghal',
    category: 'gold',
    unit: 'toman',
    defaultEnabled: true,
    description: 'یک مثقال طلا (۴.۶۰۸ گرم طلای ۱۷ عیار)',
  },
  {
    code: 'GOLD_MELTED',
    key: 'gold_melted_wholesale',
    name: 'طلا آبشده نقدی',
    nameEn: 'Melted Gold Wholesale',
    category: 'gold',
    unit: 'toman',
    defaultEnabled: true,
    description: 'طلای آبشده نقدی عمده',
  },
  {
    code: 'TGJU_GOLD18',
    key: 'tgju_gold_irg18',
    name: 'طلای ۱۸ عیار / ۷۵۰',
    nameEn: 'Gold 18K / 750',
    category: 'gold',
    unit: 'toman',
    defaultEnabled: true,
    description: 'مظنه طلای ۱۸ عیار استاندارد ۷۵۰',
  },
  {
    code: 'GOLD_740K',
    key: 'gold_740k',
    name: 'طلای دست دوم (۷۴۰)',
    nameEn: 'Second-hand Gold 740',
    category: 'gold',
    unit: 'toman',
    defaultEnabled: false,
    description: 'طلای دست دوم و مستعمل ۷۴۰',
  },
  {
    code: 'GOLD_MINI',
    key: 'gold_mini_size',
    name: 'آبشده کمتر از کیلو',
    nameEn: 'Melted Gold Mini',
    category: 'gold',
    unit: 'toman',
    defaultEnabled: false,
    description: 'طلای آبشده در اوزان خرد',
  },
  {
    code: 'SEKEE',
    key: 'sekee',
    name: 'سکه امامی (طرح جدید)',
    nameEn: 'Emami Coin',
    category: 'coin',
    unit: 'toman',
    defaultEnabled: true,
    description: 'تمام سکه بهار آزادی طرح جدید (امامی)',
  },
  {
    code: 'SEKEB',
    key: 'sekeb',
    name: 'سکه بهار آزادی (طرح قدیم)',
    nameEn: 'Bahar Azadi Coin',
    category: 'coin',
    unit: 'toman',
    defaultEnabled: true,
    description: 'تمام سکه بهار آزادی طرح قدیم',
  },
  {
    code: 'NIM',
    key: 'nim',
    name: 'نیم سکه بهار آزادی',
    nameEn: 'Half Bahar Azadi Coin',
    category: 'coin',
    unit: 'toman',
    defaultEnabled: true,
    description: 'نیم سکه بهار آزادی',
  },
  {
    code: 'ROB',
    key: 'rob',
    name: 'ربع سکه بهار آزادی',
    nameEn: 'Quarter Bahar Azadi Coin',
    category: 'coin',
    unit: 'toman',
    defaultEnabled: true,
    description: 'ربع سکه بهار آزادی',
  },
  {
    code: 'RETAIL_SEKEE',
    key: 'retail_sekee',
    name: 'سکه امامی (تک‌فروشی)',
    nameEn: 'Retail Emami Coin',
    category: 'coin',
    unit: 'toman',
    defaultEnabled: false,
    description: 'سکه امامی بازار تک‌فروشی',
  },
  {
    code: 'RETAIL_SEKEB',
    key: 'retail_sekeb',
    name: 'سکه بهار آزادی (تک‌فروشی)',
    nameEn: 'Retail Bahar Azadi Coin',
    category: 'coin',
    unit: 'toman',
    defaultEnabled: false,
    description: 'سکه بهار آزادی بازار تک‌فروشی',
  },
  {
    code: 'RETAIL_NIM',
    key: 'retail_nim',
    name: 'نیم سکه (تک‌فروشی)',
    nameEn: 'Retail Half Coin',
    category: 'coin',
    unit: 'toman',
    defaultEnabled: false,
    description: 'نیم سکه بازار تک‌فروشی',
  },
  {
    code: 'RETAIL_ROB',
    key: 'retail_rob',
    name: 'ربع سکه (تک‌فروشی)',
    nameEn: 'Retail Quarter Coin',
    category: 'coin',
    unit: 'toman',
    defaultEnabled: false,
    description: 'ربع سکه بازار تک‌فروشی',
  },
  {
    code: 'SEKEB_BLUBBER',
    key: 'sekeb_blubber',
    name: 'حباب سکه بهار آزادی',
    nameEn: 'Bahar Azadi Bubble',
    category: 'coin',
    unit: 'toman',
    defaultEnabled: false,
    description: 'میزان حباب قیمت سکه بهار آزادی',
  },
  {
    code: 'NIM_BLUBBER',
    key: 'nim_blubber',
    name: 'حباب نیم سکه',
    nameEn: 'Half Coin Bubble',
    category: 'coin',
    unit: 'toman',
    defaultEnabled: false,
    description: 'میزان حباب قیمت نیم سکه',
  },
  {
    code: 'ROB_BLUBBER',
    key: 'rob_blubber',
    name: 'حباب ربع سکه',
    nameEn: 'Quarter Coin Bubble',
    category: 'coin',
    unit: 'toman',
    defaultEnabled: false,
    description: 'میزان حباب قیمت ربع سکه',
  },
  {
    code: 'GERAMI_BLUBBER',
    key: 'gerami_blubber',
    name: 'حباب سکه گرمی',
    nameEn: 'Gerami Coin Bubble',
    category: 'coin',
    unit: 'toman',
    defaultEnabled: false,
    description: 'میزان حباب قیمت سکه گرمی',
  },
  {
    code: 'ONS',
    key: 'ons',
    name: 'انس جهانی طلا',
    nameEn: 'Gold Ounce (USD)',
    category: 'gold',
    unit: 'usd',
    defaultEnabled: true,
    description: 'قیمت هر انس جهانی طلا به دلار آمریکا',
  },
  {
    code: 'SILVER_ONS',
    key: 'silver',
    name: 'انس جهانی نقره',
    nameEn: 'Silver Ounce (USD)',
    category: 'gold',
    unit: 'usd',
    defaultEnabled: true,
    description: 'قیمت هر انس جهانی نقره به دلار آمریکا',
  },
  {
    code: 'SILVER_999',
    key: 'silver_999',
    name: 'نقره ۹۹۹ (گرم)',
    nameEn: 'Silver 999 Gram',
    category: 'gold',
    unit: 'toman',
    defaultEnabled: true,
    description: 'هر گرم نقره خالص ۹۹۹ در ایران به تومان',
  },
  {
    code: 'SILVER_925',
    key: 'silver_925',
    name: 'نقره ۹۲۵ (گرم)',
    nameEn: 'Silver 925 Gram',
    category: 'gold',
    unit: 'toman',
    defaultEnabled: false,
    description: 'هر گرم نقره عیار ۹۲۵ به تومان',
  },
  {
    code: 'PLATINUM',
    key: 'platinum',
    name: 'انس پلاتین',
    nameEn: 'Platinum Ounce (USD)',
    category: 'gold',
    unit: 'usd',
    defaultEnabled: false,
    description: 'قیمت هر انس پلاتین جهانی به دلار آمریکا',
  },
  {
    code: 'PALLADIUM',
    key: 'palladium',
    name: 'انس پالادیوم',
    nameEn: 'Palladium Ounce (USD)',
    category: 'gold',
    unit: 'usd',
    defaultEnabled: false,
    description: 'قیمت هر انس پالادیوم جهانی به دلار آمریکا',
  },
  {
    code: 'PAXG',
    key: 'crypto_paxg_gold',
    name: 'پکس گلد (کریپتو طلا)',
    nameEn: 'PAX Gold (PAXG)',
    category: 'gold',
    unit: 'usd',
    defaultEnabled: true,
    description: 'ارز دیجیتال با پشتوانه یک انس طلا (PAXG)',
  },
  {
    code: 'XAUT',
    key: 'tether_gold_xaut',
    name: 'تتر طلا (XAUT)',
    nameEn: 'Tether Gold (XAUT)',
    category: 'gold',
    unit: 'usd',
    defaultEnabled: true,
    description: 'ارز دیجیتال طلای تتر (XAUT)',
  },
];

export const MASTER_ITEMS_BY_CODE = new Map<string, MasterItem>(
  MASTER_ITEMS.map((item) => [item.code, item]),
);

export const DEFAULT_SOURCE_IDS = [
  'tgju',
  'nobitex',
  'wallex',
  'bitpin',
  'tabdeal',
  'ramzinex',
  'okexchange',
  'ompfinex',
  'abantether',
  'tetherland',
  'bit24',
  'exir',
  'sarmayex',
  'milligold',
  'wallgold',
  'goldika',
  'talasea',
  'daric',
  'melligold',
  'fawaz_currency',
  'fawaz_crypto',
  'frankfurter',
  'exchangerate_api',
  'coingecko',
  'gold_api',
] as const;

export type ProviderId = (typeof DEFAULT_SOURCE_IDS)[number];

export function buildDefaultConfig(): ScraperConfig {
  const enabledItems: Record<string, boolean> = {};
  const envEnabled = process.env.ENABLED_ITEMS
    ? new Set(
        process.env.ENABLED_ITEMS.split(',')
          .map((s) => s.trim().toUpperCase())
          .filter(Boolean),
      )
    : null;

  for (const item of MASTER_ITEMS) {
    enabledItems[item.code] = envEnabled ? envEnabled.has(item.code) : item.defaultEnabled;
  }

  const enabledSources: Record<string, boolean> = {};
  const envSources = process.env.ENABLED_SOURCES
    ? new Set(
        process.env.ENABLED_SOURCES.split(',')
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean),
      )
    : null;

  for (const id of DEFAULT_SOURCE_IDS) {
    enabledSources[id] = envSources ? envSources.has(id) : true;
  }

  const envInterval = Number.parseInt(process.env.SCRAPE_INTERVAL_SECONDS || '', 10);
  const scrapeIntervalSeconds =
    Number.isFinite(envInterval) && envInterval >= 5 && envInterval <= 3600 ? envInterval : 60;

  const envTimeout = Number.parseInt(process.env.SCRAPE_TIMEOUT_SECONDS || '', 10);
  const timeoutSeconds =
    Number.isFinite(envTimeout) && envTimeout >= 3 && envTimeout <= 60 ? envTimeout : 15;

  const envOutlier = Number.parseFloat(process.env.OUTLIER_THRESHOLD_PERCENT || '');
  const outlierThresholdPercent =
    Number.isFinite(envOutlier) && envOutlier >= 1 && envOutlier <= 50 ? envOutlier : 15;

  return {
    scrapeIntervalSeconds,
    autoScrape: process.env.AUTO_SCRAPE !== 'false',
    tgjuUrl: DEFAULT_TGJU_URL,
    timeoutSeconds,
    outlierThresholdPercent,
    enabledItems,
    enabledSources,
  };
}

export function normalizeConfig(raw: Partial<ScraperConfig> | null | undefined): ScraperConfig {
  const defaults = buildDefaultConfig();
  if (!raw || typeof raw !== 'object') {
    return defaults;
  }

  const enabledItems: Record<string, boolean> = {};
  for (const item of MASTER_ITEMS) {
    if (raw.enabledItems && Object.prototype.hasOwnProperty.call(raw.enabledItems, item.code)) {
      enabledItems[item.code] = Boolean(raw.enabledItems[item.code]);
    } else {
      enabledItems[item.code] = defaults.enabledItems[item.code];
    }
  }

  const enabledSources: Record<string, boolean> = {};
  for (const id of DEFAULT_SOURCE_IDS) {
    if (raw.enabledSources && Object.prototype.hasOwnProperty.call(raw.enabledSources, id)) {
      enabledSources[id] = Boolean(raw.enabledSources[id]);
    } else {
      enabledSources[id] = defaults.enabledSources[id];
    }
  }

  const interval = Number(raw.scrapeIntervalSeconds);
  const scrapeIntervalSeconds =
    Number.isFinite(interval) && interval >= 5 && interval <= 3600
      ? Math.floor(interval)
      : defaults.scrapeIntervalSeconds;

  const timeout = Number(raw.timeoutSeconds);
  const timeoutSeconds =
    Number.isFinite(timeout) && timeout >= 3 && timeout <= 60
      ? Math.floor(timeout)
      : defaults.timeoutSeconds;

  const outlier = Number(raw.outlierThresholdPercent);
  const outlierThresholdPercent =
    Number.isFinite(outlier) && outlier >= 1 && outlier <= 50
      ? Number(outlier.toFixed(1))
      : defaults.outlierThresholdPercent;

  const tgjuUrl = isAllowedTgjuUrl(raw.tgjuUrl) ? raw.tgjuUrl : defaults.tgjuUrl;

  return {
    scrapeIntervalSeconds,
    autoScrape: raw.autoScrape !== undefined ? Boolean(raw.autoScrape) : defaults.autoScrape,
    tgjuUrl,
    timeoutSeconds,
    outlierThresholdPercent,
    enabledItems,
    enabledSources,
  };
}

export function isAllowedTgjuUrl(candidate: unknown): candidate is string {
  if (typeof candidate !== 'string') return false;
  const trimmed = candidate.trim();
  return (ALLOWED_TGJU_URLS as readonly string[]).includes(trimmed);
}
