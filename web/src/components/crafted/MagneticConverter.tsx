import { ArrowUpDown } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useMemo, useState } from 'react';
import { useApp } from '@/context/AppContext';
import { formatNumber } from '@/lib/format';
import { t } from '@/lib/i18n';
import { playTactileTick } from '@/lib/tactileAudio';
import type { ParsedRate } from '@/types/market';

interface MagneticConverterProps {
  rates: Record<string, ParsedRate>;
  defaultFrom?: string;
}

const PINNED_CONVERT_OPTIONS = ['USD', 'USDT', 'EUR', 'GBP', 'AED', 'BTC', 'ETH', 'TON', 'GERAM18', 'SEKEE', 'TOMAN', 'RIAL'];

export function MagneticConverter({ rates, defaultFrom = 'USD' }: MagneticConverterProps) {
  const { lang, unit, soundEnabled } = useApp();
  const unitCode = unit === 'rial' ? 'RIAL' : unit === 'usd' ? 'USD' : 'TOMAN';
  const [amountStr, setAmountStr] = useState('100');
  const [fromCode, setFromCode] = useState(defaultFrom);
  const [toCode, setToCode] = useState(defaultFrom === unitCode ? 'TOMAN' : unitCode);
  const [swapSpin, setSwapSpin] = useState(0);

  // Sync converter target currency when the global Toman/Rial/USD display unit changes.
  useEffect(() => {
    setToCode((prev) => {
      if (prev === 'TOMAN' || prev === 'RIAL' || prev === 'USD') {
        return fromCode === unitCode ? (unitCode === 'TOMAN' ? 'USD' : 'TOMAN') : unitCode;
      }
      return prev;
    });
  }, [unitCode, fromCode]);

  // Sync converter source when the user clicks a different asset on the Market Stage.
  useEffect(() => {
    setFromCode(defaultFrom);
    setToCode((prev) => (prev === defaultFrom ? (defaultFrom === 'TOMAN' ? 'USD' : 'TOMAN') : prev));
  }, [defaultFrom]);

  const options = useMemo(() => {
    const allCodes = Object.keys(rates);
    const ordered = Array.from(new Set([...PINNED_CONVERT_OPTIONS, ...allCodes]));
    return ordered.filter((c) => c === 'TOMAN' || c === 'RIAL' || Boolean(rates[c]));
  }, [rates]);

  const getTomanValue = (code: string): number | null => {
    if (code === 'TOMAN') return 1;
    if (code === 'RIAL') return 0.1;
    const r = rates[code];
    if (!r) return null;
    if (r.toman && r.toman > 0) return r.toman;
    const usdToman = rates.USD?.toman ?? rates.USDT?.toman ?? null;
    if (r.usd && r.usd > 0 && usdToman) return r.usd * usdToman;
    return null;
  };

  const { converted, unitRate } = useMemo(() => {
    const amt = Number.parseFloat(amountStr);
    const fromVal = getTomanValue(fromCode);
    const toVal = getTomanValue(toCode);
    if (!Number.isFinite(amt) || amt < 0 || !fromVal || !toVal) {
      return { converted: null, unitRate: null };
    }
    const ratio = fromVal / toVal;
    return { converted: amt * ratio, unitRate: ratio };
  }, [amountStr, fromCode, toCode, rates]);

  const handleSwap = () => {
    setFromCode(toCode);
    setToCode(fromCode);
    setSwapSpin((s) => s + 180);
    playTactileTick(soundEnabled, 'swap');
  };

  const targetIsIran = toCode === 'TOMAN' || toCode === 'RIAL';
  const decimals = targetIsIran ? 0 : converted !== null && converted >= 100 ? 2 : 5;

  const labelFor = (code: string) => {
    if (code === 'TOMAN') return lang === 'fa' ? 'تومان' : 'TOMAN';
    if (code === 'RIAL') return lang === 'fa' ? 'ریال' : 'RIAL';
    const r = rates[code];
    if (!r) return code;
    return lang === 'fa' ? `${code} · ${r.name}` : `${code} · ${r.name_en}`;
  };

  const shortCodeLabel = (code: string) => {
    if (code === 'TOMAN') return lang === 'fa' ? 'تومان' : 'TOMAN';
    if (code === 'RIAL') return lang === 'fa' ? 'ریال' : 'RIAL';
    if (lang === 'fa') return rates[code]?.name ?? code;
    return code;
  };

  return (
    <section
      aria-label={t(lang, 'converterTitle')}
      className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 sm:p-5 min-w-0"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <h2 className="text-sm font-semibold text-[var(--text-primary)]">{t(lang, 'converterTitle')}</h2>
        {unitRate !== null && (
          <span
            dir={lang === 'fa' ? 'rtl' : 'ltr'}
            className="text-[11px] sm:text-xs font-mono-tabular font-medium text-[var(--text-secondary)] whitespace-nowrap"
          >
            {formatNumber(1, lang)} {shortCodeLabel(fromCode)} = {formatNumber(unitRate, lang, targetIsIran ? 0 : 4)}{' '}
            {shortCodeLabel(toCode)}
          </span>
        )}
      </div>

      <div className="space-y-2.5">
        <div className="grid grid-cols-12 gap-2 items-end">
          <div className="col-span-7 min-w-0">
            <label htmlFor="conv-amount-input" className="block text-xs text-[var(--text-secondary)] mb-1">
              {t(lang, 'converterAmount')}
            </label>
            <input
              id="conv-amount-input"
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              value={amountStr}
              onChange={(e) => setAmountStr(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-primary)] font-mono-tabular text-base font-semibold"
            />
          </div>
          <div className="col-span-5 min-w-0">
            <label htmlFor="conv-from-select" className="block text-xs text-[var(--text-secondary)] mb-1">
              {t(lang, 'converterFrom')}
            </label>
            <select
              id="conv-from-select"
              value={fromCode}
              onChange={(e) => {
                setFromCode(e.target.value);
                playTactileTick(soundEnabled, 'tick');
              }}
              className="w-full h-[44px] px-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-primary)] text-xs font-semibold leading-normal"
            >
              {options.map((code) => (
                <option key={code} value={code}>
                  {labelFor(code)}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex justify-center -my-1">
          <motion.button
            type="button"
            onClick={handleSwap}
            whileTap={{ scale: 0.92 }}
            aria-label={t(lang, 'converterSwap')}
            className="min-w-[44px] min-h-[44px] rounded-full border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] active:bg-[var(--bg-hover)] inline-flex items-center justify-center text-[var(--accent)] transition-colors"
          >
            <motion.span
              animate={{ rotate: swapSpin }}
              transition={{ type: 'spring', stiffness: 360, damping: 24 }}
              className="inline-flex"
            >
              <ArrowUpDown className="w-4 h-4" aria-hidden="true" />
            </motion.span>
          </motion.button>
        </div>

        <div className="grid grid-cols-12 gap-2 items-end">
          <div className="col-span-7 min-w-0">
            <span className="block text-xs text-[var(--text-secondary)] mb-1">{t(lang, 'converterRateNote')}</span>
            <output
              htmlFor="conv-amount-input conv-from-select conv-to-select"
              className="flex items-center w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--accent)] font-mono-tabular text-sm sm:text-base font-bold overflow-x-auto no-scrollbar whitespace-nowrap"
            >
              {converted !== null ? formatNumber(converted, lang, decimals) : '--'}
            </output>
          </div>
          <div className="col-span-5 min-w-0">
            <label htmlFor="conv-to-select" className="block text-xs text-[var(--text-secondary)] mb-1">
              {t(lang, 'converterTo')}
            </label>
            <select
              id="conv-to-select"
              value={toCode}
              onChange={(e) => {
                setToCode(e.target.value);
                playTactileTick(soundEnabled, 'tick');
              }}
              className="w-full h-[44px] px-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-primary)] text-xs font-semibold leading-normal"
            >
              {options.map((code) => (
                <option key={code} value={code}>
                  {labelFor(code)}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>
    </section>
  );
}
