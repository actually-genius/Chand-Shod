import type { DisplayUnit, HistoryRange, Lang, ParsedRate } from '@/types/market';

export function formatNumber(value: number | null | undefined, lang: Lang, maxFraction = 0): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '--';
  const locale = lang === 'fa' ? 'fa-IR' : 'en-US';
  return value.toLocaleString(locale, {
    maximumFractionDigits: maxFraction,
  });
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
    return { value: val, decimals: val >= 100 ? 2 : 4 };
  }
  return { value: Math.round(tomanValue), decimals: 0 };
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
    const num = scaled.toLocaleString(locale, { maximumFractionDigits: abs >= 100_000_000_000 ? 1 : 2 });
    return lang === 'fa' ? `${prefix}${num} م` : `${prefix}${num}B`;
  }
  if (abs >= 1_000_000) {
    const scaled = value / 1_000_000;
    const num = scaled.toLocaleString(locale, { maximumFractionDigits: abs >= 100_000_000 ? 1 : 2 });
    return lang === 'fa' ? `${prefix}${num} م‌ت` : `${prefix}${num}M`;
  }
  if (abs >= 10_000) {
    const scaled = value / 1_000;
    const num = scaled.toLocaleString(locale, { maximumFractionDigits: 1 });
    return lang === 'fa' ? `${prefix}${num} ه` : `${prefix}${num}K`;
  }
  if (abs >= 100) {
    return `${prefix}${value.toLocaleString(locale, { maximumFractionDigits: displayUnit === 'usd' ? 2 : 0 })}`;
  }
  return `${prefix}${value.toLocaleString(locale, { maximumFractionDigits: 3 })}`;
}

export function formatChartTimestamp(
  unixSeconds: number,
  range: HistoryRange,
  lang: Lang,
  mode: 'axis' | 'detail' = 'detail',
): string {
  const date = new Date(unixSeconds * 1000);
  if (Number.isNaN(date.getTime())) return '--';

  const locale = lang === 'fa' ? 'fa-IR-u-ca-persian' : 'en-US';

  if (mode === 'axis') {
    if (range === '24H') {
      return new Intl.DateTimeFormat(locale, {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).format(date);
    }
    if (range === '7D' || range === '1M') {
      return new Intl.DateTimeFormat(locale, {
        month: 'short',
        day: 'numeric',
      }).format(date);
    }
    return new Intl.DateTimeFormat(locale, {
      year: '2-digit',
      month: 'short',
    }).format(date);
  }

  if (range === '24H' || range === '7D' || range === '1M') {
    return new Intl.DateTimeFormat(locale, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(date);
  }

  return new Intl.DateTimeFormat(locale, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(date);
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
        decimals: rate.usd >= 100 ? 2 : 4,
      };
    }
    if (rate.toman !== null && usdToman && usdToman > 0) {
      const val = rate.toman / usdToman;
      return {
        value: val,
        suffixEn: 'USD',
        suffixFa: 'دلار',
        decimals: val >= 100 ? 2 : 4,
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
    return { label: lang === 'fa' ? '۰.۰۰٪' : '0.00%', direction: 'flat' };
  }
  const absStr = Math.abs(n).toLocaleString(lang === 'fa' ? 'fa-IR' : 'en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  if (n > 0) {
    return { label: `▲ +${absStr}${lang === 'fa' ? '٪' : '%'}`, direction: 'up' };
  }
  return { label: `▼ -${absStr}${lang === 'fa' ? '٪' : '%'}`, direction: 'down' };
}

export function formatShortTime(isoUtc: string | null | undefined, lang: Lang): string {
  if (!isoUtc) return '--';
  const d = new Date(isoUtc);
  if (Number.isNaN(d.getTime())) return '--';
  return d.toLocaleTimeString(lang === 'fa' ? 'fa-IR' : 'en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}
