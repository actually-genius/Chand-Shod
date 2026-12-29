import type { DisplayUnit, Lang, ParsedRate } from '@/types/market';

export function formatNumber(value: number | null | undefined, lang: Lang, maxFraction = 0): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '--';
  const locale = lang === 'fa' ? 'fa-IR' : 'en-US';
  return value.toLocaleString(locale, {
    maximumFractionDigits: maxFraction,
  });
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
