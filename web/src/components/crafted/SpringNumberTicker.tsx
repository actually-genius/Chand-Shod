import { useEffect, useRef, useState } from 'react';
import { formatNumber } from '@/lib/format';
import type { Lang } from '@/types/market';

interface SpringNumberTickerProps {
  value: number | null | undefined;
  lang: Lang;
  decimals?: number;
  className?: string;
}

// Magic UI / React Bits inspired spring tabular ticker that respects prefers-reduced-motion.
export function SpringNumberTicker({ value, lang, decimals = 0, className = '' }: SpringNumberTickerProps) {
  const [displayed, setDisplayed] = useState<number | null>(value ?? null);
  const prevRef = useRef<number | null>(value ?? null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (value === null || value === undefined || !Number.isFinite(value)) {
      setDisplayed(null);
      prevRef.current = null;
      return;
    }

    const prefersReduced =
      typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const from = prevRef.current;

    if (prefersReduced || from === null || from === value) {
      setDisplayed(value);
      prevRef.current = value;
      return;
    }

    const duration = 360;
    const start = performance.now();

    const step = (now: number) => {
      const elapsed = now - start;
      const t = Math.min(1, elapsed / duration);
      // Ease-out cubic spring curve
      const eased = 1 - Math.pow(1 - t, 3);
      const current = from + (value - from) * eased;
      setDisplayed(decimals === 0 ? Math.round(current) : current);
      if (t < 1) {
        rafRef.current = requestAnimationFrame(step);
      } else {
        setDisplayed(value);
        prevRef.current = value;
      }
    };

    rafRef.current = requestAnimationFrame(step);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      prevRef.current = value;
    };
  }, [value, decimals]);

  return <span className={`font-mono-tabular ${className}`}>{formatNumber(displayed, lang, decimals)}</span>;
}
