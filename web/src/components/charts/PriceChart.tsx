import { AreaSeries, CandlestickSeries, ColorType, createChart, type IChartApi, type UTCTimestamp } from 'lightweight-charts';
import { useEffect, useRef } from 'react';
import { useApp } from '@/context/AppContext';
import { t } from '@/lib/i18n';
import type { HistoryRange, HistorySeries } from '@/types/market';

interface PriceChartProps {
  symbol: string;
  range: HistoryRange;
  mode: 'area' | 'candles';
  series: HistorySeries | null;
  loading: boolean;
  scaleFactor?: number;
}

export function PriceChart({ symbol, range, mode, series, loading, scaleFactor = 1 }: PriceChartProps) {
  const { theme, lang } = useApp();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);

  const hasOhlc = Boolean(
    series?.points?.length && series.points.some((p) => p.open !== undefined && p.high !== undefined && p.low !== undefined),
  );

  useEffect(() => {
    const container = containerRef.current;
    if (!container || !series?.available || series.points.length < 2) return;

    const getChartHeight = () => (window.innerWidth < 640 ? 208 : 270);
    const isDark = theme === 'dark';
    const textColor = isDark ? '#9ca3af' : '#57534e';
    const gridColor = isDark ? 'rgba(255,255,255,0.05)' : 'rgba(18,18,20,0.06)';
    const accent = isDark ? '#eab308' : '#9a5b04';
    const upColor = isDark ? '#34d399' : '#047857';
    const downColor = isDark ? '#f87171' : '#b91c1c';

    const chart = createChart(container, {
      width: container.clientWidth,
      height: getChartHeight(),
      layout: {
        background: { type: ColorType.Solid, color: 'transparent' },
        textColor,
        fontFamily: "'JetBrains Mono', ui-monospace, monospace",
        fontSize: 11,
      },
      grid: {
        vertLines: { visible: false },
        horzLines: { color: gridColor },
      },
      rightPriceScale: {
        borderVisible: false,
      },
      timeScale: {
        borderVisible: false,
        timeVisible: range === '24H' || range === '7D',
        secondsVisible: false,
      },
      crosshair: {
        vertLine: { color: accent, width: 1, style: 2 },
        horzLine: { color: accent, width: 1, style: 2 },
      },
    });

    if (mode === 'candles' && hasOhlc) {
      const candleSeries = chart.addSeries(CandlestickSeries, {
        upColor,
        downColor,
        borderVisible: false,
        wickUpColor: upColor,
        wickDownColor: downColor,
      });
      candleSeries.setData(
        series.points.map((p) => ({
          time: p.time as UTCTimestamp,
          open: (p.open ?? p.close) * scaleFactor,
          high: (p.high ?? p.close) * scaleFactor,
          low: (p.low ?? p.close) * scaleFactor,
          close: p.close * scaleFactor,
        })),
      );
    } else {
      const areaSeries = chart.addSeries(AreaSeries, {
        lineColor: accent,
        topColor: isDark ? 'rgba(234, 179, 8, 0.28)' : 'rgba(154, 91, 4, 0.20)',
        bottomColor: isDark ? 'rgba(234, 179, 8, 0.0)' : 'rgba(154, 91, 4, 0.0)',
        lineWidth: 2,
      });
      areaSeries.setData(
        series.points.map((p) => ({
          time: p.time as UTCTimestamp,
          value: p.close * scaleFactor,
        })),
      );
    }

    chart.timeScale().fitContent();
    chartRef.current = chart;

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.floor(entry.contentRect.width);
        if (w > 0) chart.applyOptions({ width: w, height: getChartHeight() });
      }
    });
    ro.observe(container);

    return () => {
      ro.disconnect();
      chart.remove();
      chartRef.current = null;
    };
  }, [series, theme, mode, range, hasOhlc, scaleFactor]);

  if (loading) {
    return (
      <div
        className="h-[208px] sm:h-[270px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] flex items-center justify-center px-4 text-center text-xs text-[var(--text-secondary)]"
        role="status"
        aria-live="polite"
      >
        {t(lang, 'chartLoading', { symbol })}
      </div>
    );
  }

  if (!series?.available || series.points.length < 2) {
    return (
      <div className="h-[208px] sm:h-[270px] rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-canvas)] flex flex-col items-center justify-center px-5 text-center gap-2">
        <p className="text-xs text-[var(--text-secondary)] max-w-md leading-relaxed">
          {t(lang, 'chartUnavailable', { symbol, range })}
        </p>
      </div>
    );
  }

  return (
    <div className="w-full min-w-0" dir="ltr">
      <div ref={containerRef} className="w-full min-h-[208px] sm:min-h-[270px]" />
    </div>
  );
}
