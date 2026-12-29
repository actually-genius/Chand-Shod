import { useRef } from 'react';
import { useApp } from '@/context/AppContext';
import { t, type TranslationKey } from '@/lib/i18n';
import { playTactileTick } from '@/lib/tactileAudio';
import type { HistoryRange } from '@/types/market';

const RANGES: Array<{ id: HistoryRange; labelKey: TranslationKey }> = [
  { id: '24H', labelKey: 'chartRange24H' },
  { id: '7D', labelKey: 'chartRange7D' },
  { id: '1M', labelKey: 'chartRange1M' },
  { id: '6M', labelKey: 'chartRange6M' },
  { id: '1Y', labelKey: 'chartRange1Y' },
  { id: 'ALL', labelKey: 'chartRangeALL' },
];

interface TactileTimeScrubberProps {
  value: HistoryRange;
  onChange: (range: HistoryRange) => void;
}

export function TactileTimeScrubber({ value, onChange }: TactileTimeScrubberProps) {
  const { lang, soundEnabled } = useApp();
  const trackRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  const pickByPointer = (clientX: number) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const isRtl = document.documentElement.dir === 'rtl';
    const ratio = Math.min(0.999, Math.max(0, (clientX - rect.left) / rect.width));
    const idx = isRtl
      ? RANGES.length - 1 - Math.floor(ratio * RANGES.length)
      : Math.floor(ratio * RANGES.length);
    const chosen = RANGES[idx]?.id;
    if (chosen && chosen !== value) {
      playTactileTick(soundEnabled, 'tick');
      onChange(chosen);
    }
  };

  return (
    <div
      ref={trackRef}
      role="tablist"
      aria-label={t(lang, 'ariaChartRange')}
      onPointerDown={(e) => {
        draggingRef.current = true;
        pickByPointer(e.clientX);
      }}
      onPointerMove={(e) => {
        if (draggingRef.current) pickByPointer(e.clientX);
      }}
      onPointerUp={() => {
        draggingRef.current = false;
      }}
      onPointerLeave={() => {
        draggingRef.current = false;
      }}
      className="grid grid-cols-6 gap-1 p-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] select-none touch-none"
    >
      {RANGES.map((item) => {
        const active = value === item.id;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => {
              if (item.id !== value) {
                playTactileTick(soundEnabled, 'tick');
                onChange(item.id);
              }
            }}
            className="relative min-h-[40px] sm:min-h-[36px] px-1 rounded-lg text-[11px] sm:text-xs font-mono-tabular font-semibold transition-colors truncate"
            style={{
              backgroundColor: active ? 'var(--accent)' : 'transparent',
              color: active ? 'var(--accent-ink)' : 'var(--text-secondary)',
            }}
          >
            <span className="relative z-10">{t(lang, item.labelKey)}</span>
          </button>
        );
      })}
    </div>
  );
}
