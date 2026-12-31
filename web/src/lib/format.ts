import type { DisplayUnit, HistoryGranularity, HistoryRange, Lang, ParsedRate } from '@/types/market';

const numberFormatCache = new Map<string, Intl.NumberFormat>();
const dateFormatCache = new Map<string, Intl.DateTimeFormat>();

function getNumberFormatter(
  locale: string,
  minFraction: number,
  maxFraction: number,
): Intl.NumberFormat {
  const key = `${locale}:${minFraction}:${maxFraction}`;
  let fmt = numberFormatCache.get(key);
  if (!fmt) {
    fmt = new Intl.NumberFormat(locale, {
      minimumFractionDigits: minFraction,
      maximumFractionDigits: maxFraction,
    });
    numberFormatCache.set(key, fmt);
  }
  return fmt;
}

function getDateFormatter(
  locale: string,
  variant: 'hm' | 'md' | 'ym' | 'ymd' | 'mdhm' | 'hms',
): Intl.DateTimeFormat {
  const key = `${locale}:${variant}`;
  let fmt = dateFormatCache.get(key);
  if (!fmt) {
    const opts: Intl.DateTimeFormatOptions =
      variant === 'hm'
        ? { hour: '2-digit', minute: '2-digit', hour12: false }
        : variant === 'md'
          ? { month: 'short', day: 'numeric' }
          : variant === 'ym'
            ? { year: '2-digit', month: 'short' }
            : variant === 'ymd'
              ? { year: 'numeric', month: 'short', day: 'numeric' }
              : variant === 'mdhm'
                ? { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }
                : { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false };
    fmt = new Intl.DateTimeFormat(locale, opts);
    dateFormatCache.set(key, fmt);
  }
  return fmt;
}

export function formatNumber(value: number | null | undefined, lang: Lang, maxFraction = 0): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '--';
  const locale = lang === 'fa' ? 'fa-IR' : 'en-US';
  return getNumberFormatter(locale, 0, maxFraction).format(value);
}

export function convertTomanToDisplayUnit(
  tomanValue: number | null | undefined,
  displayUnit: DisplayUnit,
  usdToman: number | null,
): { value: number | null; decimals: number } {
  if (tomanValue === null || tomanValue === undefined || !Number.isFinite(tomanValue)) {
    return { value: null, decimals: 0 };
  }
  if (displayUnit === 'rial') {
    return { value: Math.round(tomanValue * 10), decimals: 0 };
  }
  if (displayUnit === 'usd') {
    if (!usdToman || usdToman <= 0) return { value: null, decimals: 2 };
    const val = tomanValue / usdToman;
    return { value: val, decimals: val >= 100 ? 2 : val >= 1 ? 4 : 6 };
  }
  return { value: Math.round(tomanValue), decimals: 0 };
}

export function formatSignedPercent(
  value: number | null | undefined,
  lang: Lang,
  decimals = 2,
): string {
  const n = Number(value ?? 0);
  if (!Number.isFinite(n)) return lang === 'fa' ? '۰٪' : '0.00%';
  const locale = lang === 'fa' ? 'fa-IR' : 'en-US';
  const absStr = getNumberFormatter(locale, decimals, decimals).format(Math.abs(n));
  const sign = n > 0.0001 ? '+' : n < -0.0001 ? '-' : '';
  return lang === 'fa' ? `\u2066${sign}${absStr}٪\u2069` : `${sign}${absStr}%`;
}

export function formatLatency(ms: number | null | undefined, lang: Lang): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return '--';
  const num = formatNumber(Math.round(ms), lang);
  return lang === 'fa' ? `${num} میلی‌ثانیه` : `${num}ms`;
}

export function formatCompactPrice(
  value: number | null | undefined,
  lang: Lang,
  displayUnit: DisplayUnit,
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '--';
  const abs = Math.abs(value);
  const locale = lang === 'fa' ? 'fa-IR' : 'en-US';
  const prefix = displayUnit === 'usd' ? '$' : '';

  if (abs >= 1_000_000_000) {
    const scaled = value / 1_000_000_000;
    const num = getNumberFormatter(locale, 0, abs >= 100_000_000_000 ? 1 : 2).format(scaled);
    return lang === 'fa' ? `${prefix}${num} میلیارد` : `${prefix}${num}B`;
  }
  if (abs >= 1_000_000) {
    const scaled = value / 1_000_000;
    const num = getNumberFormatter(locale, 0, abs >= 100_000_000 ? 1 : 2).format(scaled);
    return lang === 'fa' ? `${prefix}${num} میلیون` : `${prefix}${num}M`;
  }
  if (abs >= 10_000) {
    const scaled = value / 1_000;
    const num = getNumberFormatter(locale, 0, 1).format(scaled);
    return lang === 'fa' ? `${prefix}${num} هزار` : `${prefix}${num}K`;
  }
  if (abs >= 100) {
    return `${prefix}${getNumberFormatter(locale, 0, displayUnit === 'usd' ? 2 : 0).format(value)}`;
  }
  return `${prefix}${getNumberFormatter(locale, 0, 3).format(value)}`;
}

export function formatTehranTimeLocalized(timeStr: string | null | undefined, lang: Lang): string {
  if (!timeStr) return '';
  if (lang !== 'fa') return timeStr;
  return timeStr.replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)] ?? d);
}

export function formatChartTimestamp(
  unixSeconds: number,
  range: HistoryRange,
  lang: Lang,
  mode: 'axis' | 'detail' = 'detail',
  options?: { granularity?: HistoryGranularity; spanSeconds?: number },
): string {
  const date = new Date(unixSeconds * 1000);
  if (Number.isNaN(date.getTime())) return '--';

  const locale = lang === 'fa' ? 'fa-IR-u-ca-persian' : 'en-US';
  const isDaily = options?.granularity === 'daily';
  const span = options?.spanSeconds;

  if (mode === 'axis') {
    const showHours = !isDaily && (span !== undefined ? span <= 36 * 3600 : range === '24H');
    if (showHours) {
      return getDateFormatter(locale, 'hm').format(date);
    }
    const showMonthDay = span !== undefined ? span <= 45 * 86400 : range === '24H' || range === '7D' || range === '1M';
    if (showMonthDay) {
      return getDateFormatter(locale, 'md').format(date);
    }
    return getDateFormatter(locale, 'ym').format(date);
  }

  if (isDaily) {
    if (range === '24H' || range === '7D' || range === '1M') {
      return getDateFormatter(locale, 'md').format(date);
    }
    return getDateFormatter(locale, 'ymd').format(date);
  }

  if (range === '24H' || range === '7D' || range === '1M') {
    return getDateFormatter(locale, 'mdhm').format(date);
  }

  return getDateFormatter(locale, 'ymd').format(date);
}

export function getRateInDisplayUnit(
  rate: ParsedRate | undefined,
  displayUnit: DisplayUnit,
  usdToman: number | null,
): { value: number | null; suffixEn: string; suffixFa: string; decimals: number } {
  if (!rate) return { value: null, suffixEn: 'Toman', suffixFa: 'تومان', decimals: 0 };

  if (displayUnit === 'usd' || rate.unit === 'usd') {
    if (rate.usd !== null && rate.usd > 0) {
      return {
        value: rate.usd,
        suffixEn: 'USD',
        suffixFa: 'دلار',
        decimals: rate.usd >= 100 ? 2 : rate.usd >= 1 ? 4 : 6,
      };
    }
    if (rate.toman !== null && usdToman && usdToman > 0) {
      const val = rate.toman / usdToman;
      return {
        value: val,
        suffixEn: 'USD',
        suffixFa: 'دلار',
        decimals: val >= 100 ? 2 : val >= 1 ? 4 : 6,
      };
    }
  }

  if (displayUnit === 'rial') {
    const rial =
      rate.rial !== null
        ? rate.rial
        : rate.toman !== null
          ? rate.toman * 10
          : rate.usd !== null && usdToman
            ? Math.round(rate.usd * usdToman * 10)
            : null;
    return { value: rial, suffixEn: 'Rial', suffixFa: 'ریال', decimals: 0 };
  }

  const toman =
    rate.toman !== null
      ? rate.toman
      : rate.usd !== null && usdToman
        ? Math.round(rate.usd * usdToman)
        : null;
  return { value: toman, suffixEn: 'Toman', suffixFa: 'تومان', decimals: 0 };
}

export function formatDelta(changePercent: number | null | undefined, lang: Lang): {
  label: string;
  direction: 'up' | 'down' | 'flat';
} {
  const n = Number(changePercent || 0);
  if (!Number.isFinite(n) || Math.abs(n) < 0.005) {
    return { label: lang === 'fa' ? '۰٫۰۰٪' : '0.00%', direction: 'flat' };
  }
  const locale = lang === 'fa' ? 'fa-IR' : 'en-US';
  const absStr = getNumberFormatter(locale, 2, 2).format(Math.abs(n));
  if (n > 0) {
    return { label: lang === 'fa' ? `\u2066▲ +${absStr}٪\u2069` : `▲ +${absStr}%`, direction: 'up' };
  }
  return { label: lang === 'fa' ? `\u2066▼ -${absStr}٪\u2069` : `▼ -${absStr}%`, direction: 'down' };
}

export function formatShortTime(isoUtc: string | null | undefined, lang: Lang): string {
  if (!isoUtc) return '--';
  const d = new Date(isoUtc);
  if (Number.isNaN(d.getTime())) return '--';
  return getDateFormatter(lang === 'fa' ? 'fa-IR' : 'en-US', 'hms').format(d);
}
