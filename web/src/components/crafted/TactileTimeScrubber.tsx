import { useRef } from 'react';
import { useApp } from '@/context/AppContext';
import { playTactileTick } from '@/lib/tactileAudio';
import type { HistoryRange } from '@/types/market';

const RANGES: HistoryRange[] = ['24H', '7D', '30D', '1Y'];

interface TactileTimeScrubberProps {
  value: HistoryRange;
  onChange: (range: HistoryRange) => void;
}

// Bencho-inspired press & pointer-drag timeframe scrubber with spring active indicator.
export function TactileTimeScrubber({ value, onChange }: TactileTimeScrubberProps) {
  const { soundEnabled } = useApp();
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
    const chosen = RANGES[idx];
    if (chosen && chosen !== value) {
      playTactileTick(soundEnabled, 'tick');
      onChange(chosen);
    }
  };

  return (
    <div
      ref={trackRef}
      role="tablist"
      aria-label="Chart time range"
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
      className="grid grid-cols-4 gap-1 p-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] select-none touch-none"
    >
      {RANGES.map((range) => {
        const active = value === range;
        return (
          <button
            key={range}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => {
              if (range !== value) {
                playTactileTick(soundEnabled, 'tick');
                onChange(range);
              }
            }}
            className="relative min-h-[44px] sm:min-h-[38px] rounded-lg text-xs font-mono-tabular font-semibold transition-colors"
            style={{
              backgroundColor: active ? 'var(--accent)' : 'transparent',
              color: active ? 'var(--accent-ink)' : 'var(--text-secondary)',
            }}
          >
            <span className="relative z-10">{range}</span>
          </button>
        );
      })}
    </div>
  );
}
