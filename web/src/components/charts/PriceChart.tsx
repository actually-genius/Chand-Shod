import { RotateCw } from 'lucide-react';
import { memo, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useApp } from '@/context/AppContext';
import { formatChartTimestamp, formatCompactPrice, formatNumber } from '@/lib/format';
import { t } from '@/lib/i18n';
import type { DisplayUnit, HistoryGranularity, HistoryRange, HistorySeries } from '@/types/market';

export interface ScrubbedChartPoint {
  time: number;
  value: number;
  open?: number;
  high?: number;
  low?: number;
  deltaPercent: number;
}

interface PriceChartProps {
  symbol: string;
  range: HistoryRange;
  mode: 'area' | 'candles';
  displayUnit: DisplayUnit;
  series: HistorySeries | null;
  loading: boolean;
  error?: string | null;
  scaleFactor?: number;
  onRetry?: () => void;
  onScrub?: (point: ScrubbedChartPoint | null) => void;
}

interface ScaledPoint {
  time: number;
  close: number;
  open?: number;
  high?: number;
  low?: number;
}

function buildLinearPath(coords: Array<{ x: number; y: number }>): string {
  if (coords.length === 0) return '';
  let d = `M ${coords[0].x.toFixed(2)} ${coords[0].y.toFixed(2)}`;
  for (let i = 1; i < coords.length; i++) {
    d += ` L ${coords[i].x.toFixed(2)} ${coords[i].y.toFixed(2)}`;
  }
  return d;
}

// Monotone cubic Hermite spline (Fritsch-Carlson) so smooth curves never overshoot real peaks/troughs.
function buildMonotoneSmoothPath(coords: Array<{ x: number; y: number }>): string {
  const n = coords.length;
  if (n === 0) return '';
  if (n === 1) return `M ${coords[0].x.toFixed(2)} ${coords[0].y.toFixed(2)}`;
  if (n === 2) {
    return `M ${coords[0].x.toFixed(2)} ${coords[0].y.toFixed(2)} L ${coords[1].x.toFixed(2)} ${coords[1].y.toFixed(2)}`;
  }

  const dx: number[] = new Array(n - 1);
  const dy: number[] = new Array(n - 1);
  const m: number[] = new Array(n - 1);
  for (let i = 0; i < n - 1; i++) {
    dx[i] = coords[i + 1].x - coords[i].x;
    dy[i] = coords[i + 1].y - coords[i].y;
    m[i] = dx[i] !== 0 ? dy[i] / dx[i] : 0;
  }

  const tangents: number[] = new Array(n);
  tangents[0] = m[0];
  tangents[n - 1] = m[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (m[i - 1] * m[i] <= 0) {
      tangents[i] = 0;
    } else {
      const w1 = 2 * dx[i] + dx[i - 1];
      const w2 = dx[i] + 2 * dx[i - 1];
      tangents[i] = (w1 + w2) / (w1 / m[i - 1] + w2 / m[i]);
    }
  }

  let d = `M ${coords[0].x.toFixed(2)} ${coords[0].y.toFixed(2)}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3;
    const cp1x = coords[i].x + h;
    const cp1y = coords[i].y + tangents[i] * h;
    const cp2x = coords[i + 1].x - h;
    const cp2y = coords[i + 1].y - tangents[i + 1] * h;
    d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${coords[i + 1].x.toFixed(2)} ${coords[i + 1].y.toFixed(2)}`;
  }
  return d;
}

export const PriceChart = memo(function PriceChart({
  symbol,
  range,
  mode,
  displayUnit,
  series,
  loading,
  error,
  scaleFactor = 1,
  onRetry,
  onScrub,
}: PriceChartProps) {
  const { theme, lang } = useApp();
  const uid = useId().replace(/:/g, '');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ width: 640, height: 276 });
  const [scrubIdx, setScrubIdx] = useState<number | null>(null);
  const isPointerDownRef = useRef(false);
  const lastScrubIdxRef = useRef<number | null>(null);
  const containerLeftRef = useRef<number | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const measure = () => {
      const w = Math.max(260, Math.floor(el.clientWidth));
      const h = window.innerWidth < 640 ? 224 : 284;
      containerLeftRef.current = null;
      setSize((prev) => (prev.width === w && prev.height === h ? prev : { width: w, height: h }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Reset scrub whenever symbol, range, or series changes.
  useEffect(() => {
    lastScrubIdxRef.current = null;
    setScrubIdx(null);
    onScrub?.(null);
  }, [series, symbol, range, onScrub]);

  const points: ScaledPoint[] = useMemo(() => {
    if (!series?.available || !series.points?.length) return [];
    return series.points
      .map((p) => ({
        time: p.time,
        close: p.close * scaleFactor,
        open: p.open !== undefined ? p.open * scaleFactor : undefined,
        high: p.high !== undefined ? p.high * scaleFactor : undefined,
        low: p.low !== undefined ? p.low * scaleFactor : undefined,
      }))
      .filter((p) => Number.isFinite(p.close) && p.close > 0);
  }, [series, scaleFactor]);

  const hasOhlc = useMemo(
    () => points.some((p) => p.open !== undefined && p.high !== undefined && p.low !== undefined),
    [points],
  );
  const effectiveMode = mode === 'candles' && hasOhlc ? 'candles' : 'area';

  const seriesMeta = useMemo(() => {
    const spanSeconds = points.length >= 2 ? Math.max(0, points[points.length - 1].time - points[0].time) : 0;
    let granularity: HistoryGranularity = series?.granularity ?? 'intraday';
    if (!series?.granularity && points.length >= 2) {
      const diffs: number[] = [];
      for (let i = 1; i < points.length; i++) {
        const dt = points[i].time - points[i - 1].time;
        if (dt > 0) diffs.push(dt);
      }
      diffs.sort((a, b) => a - b);
      const medianStep = diffs.length ? diffs[Math.floor(diffs.length / 2)] : 0;
      granularity = medianStep >= 20 * 3600 ? 'daily' : 'intraday';
    }
    return { granularity, spanSeconds };
  }, [points, series?.granularity]);

  const padLeft = 8;
  const basePadRight = lang === 'fa' ? (size.width < 460 ? 78 : 88) : size.width < 460 ? 58 : 74;
  const padTop = 16;
  const padBottom = 26;

  const layout = useMemo(() => {
    if (points.length < 2) return null;

    let minV = Infinity;
    let maxV = -Infinity;
    for (const p of points) {
      const lo = effectiveMode === 'candles' && p.low !== undefined ? p.low : p.close;
      const hi = effectiveMode === 'candles' && p.high !== undefined ? p.high : p.close;
      if (lo < minV) minV = lo;
      if (hi > maxV) maxV = hi;
    }

    const baselineValue =
      effectiveMode === 'candles' ? (points[0].open ?? points[0].close) : points[0].close;
    if (baselineValue < minV) minV = baselineValue;
    if (baselineValue > maxV) maxV = baselineValue;

    let dMin = minV;
    let dMax = maxV;
    if (dMax - dMin < 1e-9) {
      const pad = Math.max(Math.abs(dMin) * 0.01, 1e-4);
      dMin -= pad;
      dMax += pad;
    } else {
      const pad = (dMax - dMin) * 0.08;
      dMin -= pad;
      dMax += pad;
    }

    const yTickCount = 4;
    const rawTickValues = Array.from({ length: yTickCount }, (_, idx) => {
      const ratio = idx / (yTickCount - 1);
      return { ratio, value: dMin + ratio * (dMax - dMin) };
    });

    const compactLabels = rawTickValues.map((tItem) => formatCompactPrice(tItem.value, lang, displayUnit));
    const hasDuplicateCompact = new Set(compactLabels).size < compactLabels.length;
    const exactDecimals = displayUnit === 'usd' ? (dMax >= 100 ? 2 : 4) : dMax < 100 ? 3 : 0;
    const yLabels = hasDuplicateCompact
      ? rawTickValues.map(
          (tItem) => `${displayUnit === 'usd' ? '$' : ''}${formatNumber(tItem.value, lang, exactDecimals)}`,
        )
      : compactLabels;

    const maxLabelChars = yLabels.reduce((acc, s) => Math.max(acc, s.length), 0);
    const padRight = Math.min(118, Math.max(basePadRight, Math.ceil(maxLabelChars * 6.8) + 14));
    const plotW = Math.max(60, size.width - padLeft - padRight);
    const plotH = Math.max(80, size.height - padTop - padBottom);

    const toY = (v: number) => {
      const ratio = (v - dMin) / (dMax - dMin);
      return padTop + plotH - ratio * plotH;
    };

    const n = points.length;
    const stepX = n > 1 ? plotW / (n - 1) : 0;
    const coords = points.map((p, idx) => ({
      x: padLeft + idx * stepX,
      y: toY(p.close),
      point: p,
    }));

    const baselineY = Math.min(padTop + plotH, Math.max(padTop, toY(baselineValue)));

    // Use crisp straight segments for sparse daily series so spline curvature doesn't fabricate intermediate peaks.
    const linePath = n <= 15 ? buildLinearPath(coords) : buildMonotoneSmoothPath(coords);
    const bottomY = padTop + plotH;
    const areaPath = `${linePath} L ${coords[n - 1].x.toFixed(2)} ${bottomY.toFixed(2)} L ${coords[0].x.toFixed(2)} ${bottomY.toFixed(2)} Z`;

    const yTicks = rawTickValues.map((tItem, idx) => ({
      value: tItem.value,
      label: yLabels[idx],
      y: padTop + plotH - tItem.ratio * plotH,
    }));

    const xTickTarget = size.width < 420 ? 3 : 4;
    const xTicks: Array<{ x: number; label: string; anchor: 'start' | 'middle' | 'end' }> = [];
    for (let i = 0; i < xTickTarget; i++) {
      const idx = Math.round((i / (xTickTarget - 1)) * (n - 1));
      const c = coords[idx];
      if (!c) continue;
      const label = formatChartTimestamp(c.point.time, range, lang, 'axis', seriesMeta);
      if (xTicks.length > 0 && xTicks[xTicks.length - 1].label === label) continue;
      xTicks.push({
        x: c.x,
        label,
        anchor: i === 0 ? 'start' : i === xTickTarget - 1 ? 'end' : 'middle',
      });
    }

    const candleWidth = Math.max(2, Math.min(10, (plotW / Math.max(n, 1)) * 0.62));

    return {
      coords,
      baselineValue,
      baselineY,
      linePath,
      areaPath,
      yTicks,
      xTicks,
      toY,
      candleWidth,
      bottomY,
      plotW,
    };
  }, [points, effectiveMode, size.width, size.height, basePadRight, padLeft, padTop, range, lang, displayUnit, seriesMeta]);

  const emitScrub = useCallback(
    (idx: number | null) => {
      if (lastScrubIdxRef.current === idx) return;
      lastScrubIdxRef.current = idx;
      setScrubIdx(idx);
      if (idx === null || !layout || !points[idx]) {
        onScrub?.(null);
        return;
      }
      const p = points[idx];
      const base = layout.baselineValue;
      const deltaPercent = base > 0 ? ((p.close - base) / base) * 100 : 0;
      onScrub?.({
        time: p.time,
        value: p.close,
        open: p.open,
        high: p.high,
        low: p.low,
        deltaPercent,
      });
    },
    [layout, onScrub, points],
  );

  const pickIndexFromClientX = useCallback(
    (clientX: number, forceMeasure = false) => {
      const el = containerRef.current;
      if (!el || !layout || points.length < 2) return;
      if (forceMeasure || containerLeftRef.current === null) {
        containerLeftRef.current = el.getBoundingClientRect().left;
      }
      const relX = clientX - containerLeftRef.current - padLeft;
      const ratio = Math.min(1, Math.max(0, relX / layout.plotW));
      const idx = Math.round(ratio * (points.length - 1));
      emitScrub(idx);
    },
    [emitScrub, layout, padLeft, points.length],
  );

  const isDark = theme === 'dark';
  const upColor = isDark ? '#34d399' : '#047857';
  const downColor = isDark ? '#f87171' : '#b91c1c';
  const gridColor = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(18,18,20,0.07)';
  const axisColor = isDark ? '#9ca3af' : '#57534e';
  const baselineColor = isDark ? 'rgba(255,255,255,0.22)' : 'rgba(18,18,20,0.22)';
  const svgFontFamily =
    lang === 'fa'
      ? "'Vazirmatn', 'JetBrains Mono', sans-serif"
      : "'JetBrains Mono', 'Vazirmatn', ui-monospace, monospace";

  if (loading) {
    return (
      <div
        ref={containerRef}
        className="h-[224px] sm:h-[284px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] flex items-center justify-center px-4 text-center text-xs text-[var(--text-secondary)]"
        role="status"
        aria-live="polite"
      >
        {t(lang, 'chartLoading', { symbol })}
      </div>
    );
  }

  if (error || !series?.available || !layout || points.length < 2) {
    return (
      <div
        ref={containerRef}
        className="h-[224px] sm:h-[284px] rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-canvas)] flex flex-col items-center justify-center px-5 text-center gap-3"
      >
        <p className="text-xs text-[var(--text-secondary)] max-w-md leading-relaxed">
          {error || t(lang, 'chartUnavailable', { symbol, range })}
        </p>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="min-h-[40px] px-3.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5 transition-colors"
          >
            <RotateCw className="w-3.5 h-3.5 text-[var(--accent)]" aria-hidden="true" />
            {t(lang, 'retry')}
          </button>
        )}
      </div>
    );
  }

  const activeIdx = scrubIdx !== null ? scrubIdx : points.length - 1;
  const activeCoord = layout.coords[activeIdx] ?? layout.coords[layout.coords.length - 1];
  const isUp = activeCoord.point.close >= layout.baselineValue;
  const strokeColor = isUp ? upColor : downColor;
  const isScrubbing = scrubIdx !== null;
  const priceDecimals = displayUnit === 'usd' ? (activeCoord.point.close >= 100 ? 2 : 4) : 0;

  const detailTimestamp = formatChartTimestamp(activeCoord.point.time, range, lang, 'detail', seriesMeta);
  const priceText = `${displayUnit === 'usd' ? '$' : ''}${formatNumber(activeCoord.point.close, lang, priceDecimals)}`;
  const estimatedPillWidth = Math.max(
    effectiveMode === 'candles' ? 215 : 170,
    Math.ceil((priceText.length + detailTimestamp.length + 4) * 7.2) + 24,
  );
  const maxPillWidth = Math.max(120, layout.plotW - 12);
  const pillWidth = Math.min(estimatedPillWidth, maxPillWidth);
  const pillLeft = Math.min(
    Math.max(padLeft + 4, activeCoord.x - pillWidth / 2),
    Math.max(padLeft + 4, padLeft + layout.plotW - pillWidth - 8),
  );

  return (
    <div
      ref={containerRef}
      dir="ltr"
      role="slider"
      tabIndex={0}
      aria-label={`${symbol} ${range} price chart`}
      aria-valuemin={0}
      aria-valuemax={points.length - 1}
      aria-valuenow={activeIdx}
      aria-valuetext={`${priceText}, ${detailTimestamp}`}
      onPointerEnter={() => {
        if (containerRef.current) {
          containerLeftRef.current = containerRef.current.getBoundingClientRect().left;
        }
      }}
      onPointerDown={(e) => {
        isPointerDownRef.current = true;
        pickIndexFromClientX(e.clientX, true);
      }}
      onPointerMove={(e) => {
        if (e.pointerType === 'mouse' || isPointerDownRef.current) {
          pickIndexFromClientX(e.clientX);
        }
      }}
      onPointerUp={() => {
        isPointerDownRef.current = false;
      }}
      onPointerLeave={() => {
        isPointerDownRef.current = false;
        containerLeftRef.current = null;
        emitScrub(null);
      }}
      onPointerCancel={() => {
        isPointerDownRef.current = false;
        emitScrub(null);
      }}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          emitScrub(Math.max(0, activeIdx - 1));
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          emitScrub(Math.min(points.length - 1, activeIdx + 1));
        } else if (e.key === 'Home') {
          e.preventDefault();
          emitScrub(0);
        } else if (e.key === 'End') {
          e.preventDefault();
          emitScrub(points.length - 1);
        } else if (e.key === 'Escape') {
          emitScrub(null);
        }
      }}
      onBlur={() => emitScrub(null)}
      className="relative w-full min-w-0 select-none rounded-xl focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)] cursor-crosshair"
      style={{ touchAction: 'pan-y' }}
    >
      {/* Desktop subtle floating crosshair pill */}
      {isScrubbing && (
        <div
          aria-hidden="true"
          className="hidden sm:flex flex-col gap-0.5 pointer-events-none absolute top-1.5 z-10 px-2.5 py-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)]/95 backdrop-blur-sm shadow-lg overflow-hidden"
          style={{ left: `${pillLeft}px`, width: `${pillWidth}px`, maxWidth: `${maxPillWidth}px` }}
        >
          <div className="flex items-center justify-between gap-2 text-[11px] font-mono-tabular whitespace-nowrap">
            <span className="font-bold text-[var(--text-primary)] truncate">{priceText}</span>
            <span className="text-[var(--text-secondary)] shrink-0">{detailTimestamp}</span>
          </div>
          {effectiveMode === 'candles' &&
            activeCoord.point.open !== undefined &&
            activeCoord.point.high !== undefined &&
            activeCoord.point.low !== undefined && (
              <div className="flex items-center gap-2 text-[10px] font-mono-tabular text-[var(--text-secondary)]">
                <span>O {formatCompactPrice(activeCoord.point.open, lang, displayUnit)}</span>
                <span>H {formatCompactPrice(activeCoord.point.high, lang, displayUnit)}</span>
                <span>L {formatCompactPrice(activeCoord.point.low, lang, displayUnit)}</span>
              </div>
            )}
        </div>
      )}

      <svg
        width={size.width}
        height={size.height}
        viewBox={`0 0 ${size.width} ${size.height}`}
        className="block w-full overflow-hidden"
        style={{ fontFamily: svgFontFamily }}
      >
        <defs>
          <linearGradient id={`grad-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={strokeColor} stopOpacity={isDark ? 0.24 : 0.18} />
            <stop offset="100%" stopColor={strokeColor} stopOpacity="0" />
          </linearGradient>
          <clipPath id={`clip-past-${uid}`}>
            <rect
              x={0}
              y={0}
              width={isScrubbing ? Math.max(0, activeCoord.x) : size.width}
              height={size.height}
            />
          </clipPath>
          <clipPath id={`clip-future-${uid}`}>
            <rect
              x={isScrubbing ? activeCoord.x : size.width}
              y={0}
              width={isScrubbing ? Math.max(0, size.width - activeCoord.x) : 0}
              height={size.height}
            />
          </clipPath>
        </defs>

        {/* Horizontal subtle grid lines + compact Y-axis labels */}
        {layout.yTicks.map((tick, idx) => (
          <g key={idx}>
            <line
              x1={padLeft}
              x2={padLeft + layout.plotW}
              y1={tick.y}
              y2={tick.y}
              stroke={gridColor}
              strokeWidth={1}
            />
            <text
              x={padLeft + layout.plotW + 8}
              y={tick.y + 3.5}
              fill={axisColor}
              fontSize={10.5}
              textAnchor="start"
            >
              {tick.label}
            </text>
          </g>
        ))}

        {/* Period open dotted baseline reference */}
        <line
          x1={padLeft}
          x2={padLeft + layout.plotW}
          y1={layout.baselineY}
          y2={layout.baselineY}
          stroke={baselineColor}
          strokeWidth={1}
          strokeDasharray="3 4"
        />

        {effectiveMode === 'area' ? (
          <>
            {/* Past / active portion at 100% */}
            <g clipPath={`url(#clip-past-${uid})`}>
              <path d={layout.areaPath} fill={`url(#grad-${uid})`} />
              <path
                d={layout.linePath}
                fill="none"
                stroke={strokeColor}
                strokeWidth={2.25}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>

            {/* Future portion dimmed during scrub (Nabzesh / Apple Stocks style) */}
            {isScrubbing && (
              <g clipPath={`url(#clip-future-${uid})`} opacity={0.24}>
                <path d={layout.areaPath} fill={`url(#grad-${uid})`} />
                <path
                  d={layout.linePath}
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </g>
            )}
          </>
        ) : (
          <g>
            {layout.coords.map((c, idx) => {
              const p = c.point;
              const open = p.open ?? p.close;
              const high = p.high ?? Math.max(open, p.close);
              const low = p.low ?? Math.min(open, p.close);
              const yOpen = layout.toY(open);
              const yClose = layout.toY(p.close);
              const yHigh = layout.toY(high);
              const yLow = layout.toY(low);
              const candleUp = p.close >= open;
              const color = candleUp ? upColor : downColor;
              const bodyTop = Math.min(yOpen, yClose);
              const bodyHeight = Math.max(1.5, Math.abs(yClose - yOpen));
              const dimmed = isScrubbing && idx > activeIdx;

              return (
                <g key={p.time} opacity={dimmed ? 0.25 : 1}>
                  <line
                    x1={c.x}
                    x2={c.x}
                    y1={yHigh}
                    y2={yLow}
                    stroke={color}
                    strokeWidth={1.25}
                  />
                  <rect
                    x={c.x - layout.candleWidth / 2}
                    y={bodyTop}
                    width={layout.candleWidth}
                    height={bodyHeight}
                    rx={1}
                    fill={color}
                  />
                </g>
              );
            })}
          </g>
        )}

        {/* Active crosshair line & glowing marker */}
        {isScrubbing && (
          <g pointerEvents="none">
            <line
              x1={activeCoord.x}
              x2={activeCoord.x}
              y1={padTop}
              y2={layout.bottomY}
              stroke={strokeColor}
              strokeOpacity={0.65}
              strokeWidth={1.25}
              strokeDasharray="3 4"
            />
            <circle
              cx={activeCoord.x}
              cy={activeCoord.y}
              r={9}
              fill={strokeColor}
              fillOpacity={0.18}
            />
            <circle
              cx={activeCoord.x}
              cy={activeCoord.y}
              r={4.5}
              fill={strokeColor}
              stroke={isDark ? '#121317' : '#ffffff'}
              strokeWidth={2}
            />
          </g>
        )}

        {/* Live end dot when idle in area mode */}
        {!isScrubbing && effectiveMode === 'area' && (
          <circle
            cx={activeCoord.x}
            cy={activeCoord.y}
            r={3.5}
            fill={strokeColor}
            stroke={isDark ? '#121317' : '#ffffff'}
            strokeWidth={1.75}
          />
        )}

        {/* Sparse localized X-axis date ticks */}
        {layout.xTicks.map((tick, idx) => (
          <text
            key={idx}
            x={tick.x}
            y={size.height - 6}
            fill={axisColor}
            fontSize={10.5}
            textAnchor={tick.anchor}
          >
            {tick.label}
          </text>
        ))}
      </svg>
    </div>
  );
});
