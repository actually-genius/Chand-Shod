import { RefreshCw, Search, Share2, Star } from 'lucide-react';
import { lazy, memo, Suspense, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { PriceChart, type ScrubbedChartPoint } from '@/components/charts/PriceChart';
import { MagneticConverter } from '@/components/crafted/MagneticConverter';
import { SpringNumberTicker } from '@/components/crafted/SpringNumberTicker';
import { TactileTimeScrubber } from '@/components/crafted/TactileTimeScrubber';
import { useApp } from '@/context/AppContext';
import {
  convertTomanToDisplayUnit,
  formatChartTimestamp,
  formatDelta,
  formatLatency,
  formatNumber,
  formatSignedPercent,
  getRateInDisplayUnit,
} from '@/lib/format';
import { t } from '@/lib/i18n';
import { playTactileTick } from '@/lib/tactileAudio';
import type {
  AssetCategory,
  DisplayUnit,
  HistoryRange,
  HistorySeries,
  Lang,
  ParsedRate,
  SourceQuote,
} from '@/types/market';

const ShareRateCardModal = lazy(() =>
  import('@/components/ShareRateCardModal').then((m) => ({ default: m.ShareRateCardModal })),
);

type CategoryFilter = 'all' | 'pinned' | AssetCategory;

const PRIORITY_ORDER = ['USD', 'USDT', 'EUR', 'GBP', 'AED', 'BTC', 'ETH', 'TON', 'SOL', 'GERAM18', 'SEKEE', 'NIM', 'ROB', 'ONS'];
const PRIORITY_INDEX = new Map<string, number>(PRIORITY_ORDER.map((code, idx) => [code, idx]));

interface SourceConsensusPanelProps {
  activeRate: ParsedRate | null;
  activeQuotes: SourceQuote[];
  inlierQuotes: SourceQuote[];
  minVal: number | null;
  maxVal: number | null;
  unit: DisplayUnit;
  usdToman: number | null;
  lang: Lang;
  onNavigateSources: () => void;
}

const SourceConsensusPanel = memo(function SourceConsensusPanel({
  activeRate,
  activeQuotes,
  inlierQuotes,
  minVal,
  maxVal,
  unit,
  usdToman,
  lang,
  onNavigateSources,
}: SourceConsensusPanelProps) {
  const { rangeMin, rangeMax } = useMemo(() => {
    if (activeRate?.unit !== 'usd') {
      return { rangeMin: minVal ?? 0, rangeMax: maxVal ?? 0 };
    }
    let lo = Infinity;
    let hi = 0;
    for (const q of inlierQuotes) {
      if (q.usd !== null) {
        if (q.usd < lo) lo = q.usd;
        if (q.usd > hi) hi = q.usd;
      }
    }
    return { rangeMin: Number.isFinite(lo) ? lo : 0, rangeMax: hi };
  }, [activeRate?.unit, inlierQuotes, minVal, maxVal]);

  const span = Math.max(0.0001, rangeMax - rangeMin);
  const showUsdSuffix = activeRate?.unit === 'usd' || unit === 'usd';

  return (
    <section
      aria-label={t(lang, 'sourceConsensusTitle')}
      className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 sm:p-5 flex-1 flex flex-col min-w-0"
    >
      <div className="flex items-center justify-between gap-2 mb-3">
        <h2 className="text-sm font-semibold text-[var(--text-primary)]">
          {t(lang, 'sourceConsensusTitle')}
        </h2>
        <button
          type="button"
          onClick={onNavigateSources}
          className="text-xs font-medium text-[var(--accent)] hover:underline underline-offset-4 min-h-[36px] px-1"
        >
          {t(lang, 'navSources')}
        </button>
      </div>

      {activeQuotes.length === 0 ? (
        <p className="text-xs text-[var(--text-secondary)] py-6 text-center">
          {t(lang, 'sourceConsensusEmpty')}
        </p>
      ) : (
        <div className="space-y-3 overflow-y-auto max-h-[320px] pe-1">
          {activeQuotes.map((q) => {
            const quoteConverted =
              activeRate?.unit === 'usd'
                ? { value: q.usd, decimals: q.usd !== null && q.usd >= 100 ? 2 : 4 }
                : unit === 'usd' && q.usd !== null
                  ? { value: q.usd, decimals: q.usd >= 100 ? 2 : 4 }
                  : q.toman !== null
                    ? convertTomanToDisplayUnit(q.toman, unit, usdToman)
                    : { value: q.usd, decimals: 2 };
            const rawNumeric = activeRate?.unit === 'usd' ? (q.usd ?? 0) : (q.toman ?? 0);
            const positionPct =
              rangeMax > rangeMin
                ? Math.min(96, Math.max(4, ((rawNumeric - rangeMin) / span) * 100))
                : 50;
            const devColor = q.isOutlier
              ? 'var(--down)'
              : Math.abs(q.deviationPercent) < 0.05
                ? 'var(--text-secondary)'
                : q.deviationPercent < 0
                  ? 'var(--up)'
                  : 'var(--accent)';

            return (
              <div key={q.sourceId} className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-medium text-[var(--text-primary)] truncate">
                      {lang === 'fa' ? q.sourceNameFa : q.sourceName}
                    </span>
                    <span className="font-mono-tabular text-[11px] text-[var(--text-secondary)] shrink-0">
                      {formatLatency(q.latencyMs, lang)}
                    </span>
                    {q.isOutlier ? (
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[var(--down-soft)] text-[var(--down)] shrink-0">
                        {t(lang, 'outlierTag')}
                      </span>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-2 font-mono-tabular shrink-0">
                    <span className="font-semibold text-[var(--text-primary)] whitespace-nowrap">
                      {showUsdSuffix && quoteConverted.value !== null && lang === 'en' ? '$' : ''}
                      {formatNumber(quoteConverted.value, lang, quoteConverted.decimals)}
                      {showUsdSuffix && quoteConverted.value !== null && lang === 'fa' ? ' دلار' : ''}
                    </span>
                    <span
                      dir="ltr"
                      className="min-w-[54px] text-end text-[11px] font-medium"
                      style={{ color: devColor }}
                    >
                      {formatSignedPercent(q.deviationPercent, lang, 2)}
                    </span>
                  </div>
                </div>

                <div className="relative h-2.5 flex items-center" aria-hidden="true">
                  <div className="w-full h-1.5 rounded-full bg-[var(--bg-elevated)]" />
                  <span
                    className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full ring-2 ring-[var(--bg-surface)]"
                    style={{
                      left: `${positionPct}%`,
                      backgroundColor: q.isOutlier ? 'var(--down)' : 'var(--accent)',
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
});

interface WatchlistSectionProps {
  rates: Record<string, ParsedRate>;
  activeSymbol: string;
  pinnedCodes: string[];
  unit: DisplayUnit;
  usdToman: number | null;
  lang: Lang;
  soundEnabled: boolean;
  onSelectAsset: (code: string) => void;
  onTogglePin: (code: string) => void;
}

const WatchlistSection = memo(function WatchlistSection({
  rates,
  activeSymbol,
  pinnedCodes,
  unit,
  usdToman,
  lang,
  soundEnabled,
  onSelectAsset,
  onTogglePin,
}: WatchlistSectionProps) {
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);

  const pinnedSet = useMemo(() => new Set(pinnedCodes), [pinnedCodes]);

  const sortedWatchlist = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    const list = Object.values(rates).filter((r) => {
      if (category === 'pinned' && !pinnedSet.has(r.code)) return false;
      if (category !== 'all' && category !== 'pinned' && r.category !== category) return false;
      if (q) {
        const hay = `${r.code} ${r.name_en} ${r.name} ${r.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return list.sort((a, b) => {
      const aPin = pinnedSet.has(a.code) ? 0 : 1;
      const bPin = pinnedSet.has(b.code) ? 0 : 1;
      if (aPin !== bPin) return aPin - bPin;
      const aIdx = PRIORITY_INDEX.get(a.code);
      const bIdx = PRIORITY_INDEX.get(b.code);
      if (aIdx !== undefined || bIdx !== undefined) {
        return (aIdx ?? 999) - (bIdx ?? 999);
      }
      return (b.sources_count ?? 0) - (a.sources_count ?? 0);
    });
  }, [rates, category, deferredQuery, pinnedSet]);

  const categories: Array<{ id: CategoryFilter; label: string }> = [
    { id: 'all', label: t(lang, 'catAll') },
    { id: 'pinned', label: `${t(lang, 'catPinned')} (${formatNumber(pinnedCodes.length, lang)})` },
    { id: 'fiat', label: t(lang, 'catFiat') },
    { id: 'crypto', label: t(lang, 'catCrypto') },
    { id: 'gold', label: t(lang, 'catGold') },
    { id: 'coin', label: t(lang, 'catCoin') },
  ];

  return (
    <section aria-label={t(lang, 'watchlistTitle')} className="space-y-3.5 sm:space-y-4">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        {/* Wrapped pill group so every category (incl. Coins / سکه) stays visible on 375px phones */}
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label={t(lang, 'ariaCategories')}
        >
          {categories.map((c) => {
            const active = category === c.id;
            return (
              <button
                key={c.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setCategory(c.id);
                  playTactileTick(soundEnabled, 'tick');
                }}
                className="min-h-[44px] sm:min-h-[38px] px-3.5 rounded-xl border text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
                style={{
                  backgroundColor: active ? 'var(--accent)' : 'var(--bg-surface)',
                  borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                  color: active ? 'var(--accent-ink)' : 'var(--text-primary)',
                }}
              >
                {c.label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full md:w-72 lg:w-80">
          <label htmlFor="watchlist-search" className="sr-only">
            {t(lang, 'watchlistSearchPlaceholder')}
          </label>
          <Search
            className="w-4 h-4 text-[var(--text-secondary)] absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none"
            aria-hidden="true"
          />
          <input
            id="watchlist-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t(lang, 'watchlistSearchPlaceholder')}
            className="w-full min-h-[44px] ps-10 pe-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]"
          />
        </div>
      </div>

      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
        {sortedWatchlist.length === 0 ? (
          <div className="py-12 px-4 text-center space-y-3">
            <p className="text-sm text-[var(--text-secondary)]">{t(lang, 'noAssetsMatch')}</p>
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setCategory('all');
              }}
              className="min-h-[44px] px-4 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-xs font-semibold text-[var(--text-primary)]"
            >
              {t(lang, 'clearFilter')}
            </button>
          </div>
        ) : (
          <>
            {/* Mobile-native stacked watchlist rows (< 768px): zero horizontal table scroll */}
            <div className="md:hidden divide-y divide-[var(--border-subtle)]">
              {sortedWatchlist.map((item) => {
                const isSelected = item.code === activeSymbol;
                const isPinned = pinnedSet.has(item.code);
                const disp = getRateInDisplayUnit(item, unit, usdToman);
                const delta = formatDelta(item.change_percent, lang);
                const srcCount = item.consensus?.activeSourcesCount ?? item.sources_count ?? 1;

                return (
                  <div
                    key={item.code}
                    style={{
                      backgroundColor: isSelected ? 'var(--bg-elevated)' : 'transparent',
                    }}
                    className="cv-row flex items-center gap-1.5 pe-3.5 ps-1.5 py-2.5 active:bg-[var(--bg-hover)] transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => onTogglePin(item.code)}
                      aria-label={isPinned ? t(lang, 'unpinAsset') : t(lang, 'pinAsset')}
                      aria-pressed={isPinned}
                      className="min-w-[44px] min-h-[44px] rounded-lg inline-flex items-center justify-center shrink-0"
                      style={{ color: isPinned ? 'var(--accent)' : 'var(--text-secondary)' }}
                    >
                      <Star
                        className="w-4 h-4"
                        fill={isPinned ? 'currentColor' : 'none'}
                        aria-hidden="true"
                      />
                    </button>

                    <button
                      type="button"
                      onClick={() => onSelectAsset(item.code)}
                      className="flex-1 min-w-0 min-h-[48px] flex items-center justify-between gap-3 text-start"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                          <span
                            className="font-mono-tabular text-xs font-bold truncate"
                            style={{ color: isSelected ? 'var(--accent)' : 'var(--text-primary)' }}
                          >
                            {item.code}
                          </span>
                          <span className="text-[11px] font-mono-tabular text-[var(--text-secondary)] whitespace-nowrap shrink-0">
                            · {formatNumber(srcCount, lang)}{' '}
                            {srcCount === 1 ? t(lang, 'sourceSingular') : t(lang, 'sourcePlural')}
                          </span>
                        </div>
                        <span className="block text-xs text-[var(--text-secondary)] truncate mt-0.5">
                          {lang === 'fa' ? item.name : item.name_en}
                        </span>
                      </div>

                      <div className="text-end shrink-0 font-mono-tabular">
                        <div className="text-sm font-bold text-[var(--text-primary)]">
                          {formatNumber(disp.value, lang, disp.decimals)}{' '}
                          <span className="text-[11px] font-normal text-[var(--text-secondary)]">
                            {lang === 'fa' ? disp.suffixFa : disp.suffixEn}
                          </span>
                        </div>
                        <div
                          className="text-xs font-semibold mt-0.5"
                          style={{
                            color:
                              delta.direction === 'down'
                                ? 'var(--down)'
                                : delta.direction === 'up'
                                  ? 'var(--up)'
                                  : 'var(--text-secondary)',
                          }}
                        >
                          {delta.label}
                        </div>
                      </div>
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Tablet (768px+) & Desktop (1024px+) structured table */}
            <div className="hidden md:block">
              <table className="w-full text-start border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-xs text-[var(--text-secondary)]">
                    <th className="py-3 ps-4 pe-2 font-medium text-start w-12">
                      <span className="sr-only">Pin</span>
                    </th>
                    <th className="py-3 px-3 font-medium text-start">{t(lang, 'colAsset')}</th>
                    <th className="py-3 px-3 font-medium text-start">{t(lang, 'colSources')}</th>
                    <th className="py-3 px-3 font-medium text-start hidden lg:table-cell">{t(lang, 'colRange')}</th>
                    <th className="py-3 px-3 font-medium text-end">{t(lang, 'colPrice')}</th>
                    <th className="py-3 ps-3 pe-4 font-medium text-end">{t(lang, 'colChange')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {sortedWatchlist.map((item) => {
                    const isSelected = item.code === activeSymbol;
                    const isPinned = pinnedSet.has(item.code);
                    const disp = getRateInDisplayUnit(item, unit, usdToman);
                    const delta = formatDelta(item.change_percent, lang);
                    const srcCount = item.consensus?.activeSourcesCount ?? item.sources_count ?? 1;
                    const rowMin = item.consensus?.minToman ?? item.min_toman;
                    const rowMax = item.consensus?.maxToman ?? item.max_toman;

                    return (
                      <tr
                        key={item.code}
                        style={{
                          backgroundColor: isSelected ? 'var(--bg-elevated)' : 'transparent',
                        }}
                        className="cv-row hover:bg-[var(--bg-hover)] transition-colors"
                      >
                        <td className="py-2 ps-3 pe-1">
                          <button
                            type="button"
                            onClick={() => onTogglePin(item.code)}
                            aria-label={isPinned ? t(lang, 'unpinAsset') : t(lang, 'pinAsset')}
                            aria-pressed={isPinned}
                            className="min-w-[44px] min-h-[44px] rounded-lg inline-flex items-center justify-center"
                            style={{ color: isPinned ? 'var(--accent)' : 'var(--text-secondary)' }}
                          >
                            <Star
                              className="w-4 h-4"
                              fill={isPinned ? 'currentColor' : 'none'}
                              aria-hidden="true"
                            />
                          </button>
                        </td>

                        <td className="py-2 px-3">
                          <button
                            type="button"
                            onClick={() => onSelectAsset(item.code)}
                            className="w-full text-start min-h-[44px] flex items-center gap-3"
                          >
                            <span
                              className="font-mono-tabular text-xs font-bold px-2 py-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] shrink-0"
                              style={{ color: isSelected ? 'var(--accent)' : 'var(--text-primary)' }}
                            >
                              {item.code}
                            </span>
                            <span className="min-w-0">
                              <span className="block text-sm font-semibold text-[var(--text-primary)] truncate">
                                {lang === 'fa' ? item.name : item.name_en}
                              </span>
                              <span className="block text-xs text-[var(--text-secondary)] truncate">
                                {lang === 'fa' ? item.name_en : item.name}
                              </span>
                            </span>
                          </button>
                        </td>

                        <td className="py-2 px-3 text-xs font-medium text-[var(--text-secondary)] font-mono-tabular">
                          {formatNumber(srcCount, lang)}
                        </td>

                        <td className="py-2 px-3 hidden lg:table-cell text-[13px] font-medium text-[var(--text-secondary)] font-mono-tabular whitespace-nowrap">
                          {rowMin && rowMax && rowMin !== rowMax
                            ? (() => {
                                const lo = convertTomanToDisplayUnit(rowMin, unit, usdToman);
                                const hi = convertTomanToDisplayUnit(rowMax, unit, usdToman);
                                return lo.value !== null && hi.value !== null
                                  ? `${formatNumber(lo.value, lang, lo.decimals)} - ${formatNumber(hi.value, lang, hi.decimals)}`
                                  : '--';
                              })()
                            : '--'}
                        </td>

                        <td className="py-2 px-3 text-end font-mono-tabular">
                          <button
                            type="button"
                            onClick={() => onSelectAsset(item.code)}
                            className="text-end w-full min-h-[44px]"
                          >
                            <span className="block text-sm font-bold text-[var(--text-primary)]">
                              {formatNumber(disp.value, lang, disp.decimals)}
                            </span>
                            <span className="block text-xs font-medium text-[var(--text-secondary)]">
                              {lang === 'fa' ? disp.suffixFa : disp.suffixEn}
                            </span>
                          </button>
                        </td>

                        <td className="py-2 ps-3 pe-4 text-end font-mono-tabular text-xs font-semibold whitespace-nowrap">
                          <span
                            style={{
                              color:
                                delta.direction === 'down'
                                  ? 'var(--down)'
                                  : delta.direction === 'up'
                                    ? 'var(--up)'
                                    : 'var(--text-secondary)',
                            }}
                          >
                            {delta.label}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </section>
  );
});

const EMPTY_RATES: Record<string, ParsedRate> = {};

export function MarketStagePage() {
  const {
    route,
    navigate,
    market,
    loading,
    error,
    refreshMarket,
    lang,
    unit,
    setUnit,
    pinnedCodes,
    togglePin,
    soundEnabled,
  } = useApp();

  const initialSymbol = route.kind === 'markets' && route.symbol ? route.symbol : 'USD';
  const [selectedCode, setSelectedCode] = useState<string>(initialSymbol);
  const [range, setRange] = useState<HistoryRange>('7D');
  const [chartMode, setChartMode] = useState<'area' | 'candles'>('area');
  const [chartSource, setChartSource] = useState<string>('auto');
  const [history, setHistory] = useState<HistorySeries | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [historyRetryNonce, setHistoryRetryNonce] = useState(0);
  const [scrubPoint, setScrubPoint] = useState<ScrubbedChartPoint | null>(null);
  const [shareOpen, setShareOpen] = useState(false);

  const langRef = useRef(lang);
  langRef.current = lang;
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;

  useEffect(() => {
    if (route.kind === 'markets' && route.symbol) {
      setSelectedCode(route.symbol);
      setChartSource('auto');
      setScrubPoint(null);
    }
  }, [route]);

  const rates = market?.rates ?? EMPTY_RATES;
  const usdToman = rates.USD?.toman ?? rates.USDT?.toman ?? null;

  const activeRate: ParsedRate | null = useMemo(() => {
    if (rates[selectedCode]) return rates[selectedCode];
    if (rates.USD) return rates.USD;
    if (rates.USDT) return rates.USDT;
    const firstKey = Object.keys(rates)[0];
    return firstKey ? rates[firstKey] : null;
  }, [rates, selectedCode]);

  const activeSymbol = activeRate?.code ?? selectedCode;
  const prevSymbolRef = useRef<string>(activeSymbol);
  const effectiveChartSource = prevSymbolRef.current !== activeSymbol ? 'auto' : chartSource;

  useEffect(() => {
    if (prevSymbolRef.current !== activeSymbol) {
      prevSymbolRef.current = activeSymbol;
      setChartSource('auto');
      setScrubPoint(null);
    }
  }, [activeSymbol]);

  useEffect(() => {
    if (!activeSymbol) return;
    let cancelled = false;
    setHistoryLoading(true);
    setHistoryError(null);
    const params = new URLSearchParams({ range });
    if (effectiveChartSource !== 'auto') params.set('source', effectiveChartSource);
    fetch(`/api/public/history/${encodeURIComponent(activeSymbol)}?${params.toString()}`)
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return (await res.json()) as HistorySeries;
      })
      .then((data: HistorySeries) => {
        if (!cancelled) {
          setHistory(data);
          setHistoryError(data.available ? null : (data.reason ?? null));
        }
      })
      .catch(() => {
        if (!cancelled) {
          setHistory((prev) =>
            prev && prev.symbol === activeSymbol
              ? { ...prev, available: false, points: [] }
              : null,
          );
          setHistoryError(t(langRef.current, 'chartUnavailable', { symbol: activeSymbol, range }));
        }
      })
      .finally(() => {
        if (!cancelled) setHistoryLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeSymbol, range, effectiveChartSource, historyRetryNonce]);

  const handleSelectAsset = useCallback((code: string) => {
    setSelectedCode(code);
    setChartSource('auto');
    setScrubPoint(null);
    playTactileTick(soundEnabledRef.current, 'select');
    if (window.location.pathname !== `/asset/${code}`) {
      window.history.replaceState({}, '', `/asset/${code}`);
    }
    if (window.innerWidth < 1024) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const handleRetryHistory = useCallback(() => {
    setHistoryRetryNonce((n) => n + 1);
  }, []);

  const handleNavigateSources = useCallback(() => {
    navigate('/sources');
  }, [navigate]);

  const handleCloseShare = useCallback(() => {
    setShareOpen(false);
  }, []);

  const activeDisplay = getRateInDisplayUnit(activeRate ?? undefined, unit, usdToman);
  const activeDelta = formatDelta(scrubPoint ? scrubPoint.deltaPercent : activeRate?.change_percent, lang);
  const heroPriceValue = scrubPoint ? scrubPoint.value : activeDisplay.value;
  const heroPriceDecimals =
    activeRate?.unit === 'usd' || unit === 'usd'
      ? heroPriceValue !== null && heroPriceValue >= 100
        ? 2
        : 4
      : activeDisplay.decimals;
  const consensus = activeRate?.consensus;
  const activeQuotes = useMemo(
    () => (consensus?.quotes ?? []).filter((q) => q.toman !== null || q.usd !== null),
    [consensus?.quotes],
  );
  const inlierQuotes = useMemo(() => activeQuotes.filter((q) => !q.isOutlier), [activeQuotes]);
  const minVal = consensus?.minToman ?? activeRate?.min_toman ?? null;
  const maxVal = consensus?.maxToman ?? activeRate?.max_toman ?? null;
  const hasRealRange = minVal !== null && maxVal !== null && minVal !== maxVal;
  const minDisplay = convertTomanToDisplayUnit(minVal, unit, usdToman);
  const maxDisplay = convertTomanToDisplayUnit(maxVal, unit, usdToman);

  // Keep USD's own historical chart in Toman (1 USD = $1.00 always, so dividing past Toman rates by today's USD creates a fake $0.97 chart).
  const isUsdBaseChart = activeSymbol === 'USD' && unit === 'usd';
  const effectiveChartUnit: DisplayUnit = isUsdBaseChart
    ? 'toman'
    : activeRate?.unit === 'usd'
      ? 'usd'
      : unit;
  const chartScale =
    !isUsdBaseChart && history?.unit === 'toman'
      ? unit === 'rial'
        ? 10
        : unit === 'usd' && usdToman
          ? 1 / usdToman
          : 1
      : 1;
  const statsPriceDecimals = isUsdBaseChart ? 0 : heroPriceDecimals;
  const hasCandles = Boolean(history?.points?.some((p) => p.open !== undefined && p.high !== undefined));

  const periodStats = useMemo(() => {
    if (!history?.available || !history.points?.length) return null;
    let hi = -Infinity;
    let lo = Infinity;
    for (const p of history.points) {
      const h = (p.high ?? p.close) * chartScale;
      const l = (p.low ?? p.close) * chartScale;
      if (h > hi) hi = h;
      if (l < lo) lo = l;
    }
    if (!Number.isFinite(hi) || !Number.isFinite(lo) || hi <= 0 || lo <= 0) return null;
    const latest = history.points[history.points.length - 1].close * chartScale;
    const hiDiff = latest > 0 ? ((hi - latest) / latest) * 100 : 0;
    const loDiff = latest > 0 ? ((lo - latest) / latest) * 100 : 0;
    return { hi, lo, hiDiff, loDiff };
  }, [history, chartScale]);

  const historySources = history?.symbol === activeSymbol ? (history.availableSources ?? []) : [];
  const historySpanSeconds =
    history?.points && history.points.length >= 2
      ? Math.max(0, history.points[history.points.length - 1].time - history.points[0].time)
      : undefined;

  if (loading && !market) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-14 text-center space-y-3" role="status" aria-live="polite">
        <div className="w-8 h-8 rounded-full border-2 border-[var(--accent)] border-t-transparent animate-spin mx-auto" />
        <p className="text-sm text-[var(--text-secondary)]">{t(lang, 'loadingMarket')}</p>
      </div>
    );
  }

  if (error && !market) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-14 text-center space-y-4">
        <h1 className="text-xl font-bold text-[var(--text-primary)]">{t(lang, 'brand')}</h1>
        <p className="text-sm text-[var(--down)]">{t(lang, 'errorMarket')}</p>
        <p className="text-xs font-mono-tabular text-[var(--text-secondary)]">{error}</p>
        <button
          type="button"
          onClick={() => void refreshMarket()}
          className="min-h-[44px] px-5 rounded-xl bg-[var(--accent)] text-[var(--accent-ink)] text-sm font-semibold inline-flex items-center gap-2"
        >
          <RefreshCw className="w-4 h-4" aria-hidden="true" />
          <span>{t(lang, 'retry')}</span>
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6 lg:py-8 space-y-6 sm:space-y-8">
      {/* Three-state layout: Phone (stacked compact), Tablet (hero + 2-col tools), Desktop (7:5 split stage) */}
      <section aria-label={t(lang, 'ariaMarketStage')} className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
        {/* Hero Chart & Consensus Price Stage */}
        <div className="lg:col-span-7 min-w-0 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-6 flex flex-col justify-between gap-4 sm:gap-5">
          <div className="space-y-2.5 sm:space-y-3">
            {/* Row 1: Asset Name + Unit Switcher + Share Action */}
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <span className="font-mono-tabular text-xs font-bold px-2 py-0.5 rounded-md bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--accent)]">
                    {activeSymbol}
                  </span>
                  <span className="text-xs text-[var(--text-secondary)]">
                    {(() => {
                      const srcN = consensus?.activeSourcesCount ?? activeRate?.sources_count ?? 1;
                      return t(lang, srcN === 1 ? 'medianOfSource' : 'medianOfSources', {
                        count: formatNumber(srcN, lang),
                      });
                    })()}
                  </span>
                </div>
                <h1 className="text-lg sm:text-2xl font-bold tracking-tight text-[var(--text-primary)] truncate">
                  {activeRate ? (lang === 'fa' ? activeRate.name : activeRate.name_en) : activeSymbol}
                </h1>
              </div>

              <div className="flex items-center gap-2 shrink-0 ms-auto">
                {activeRate?.unit !== 'usd' ? (
                  <div
                    role="group"
                    aria-label={t(lang, 'ariaUnitGroup')}
                    className="inline-flex p-0.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[11px] shrink-0"
                  >
                    {(['toman', 'rial', 'usd'] as DisplayUnit[]).map((u) => {
                      const active = unit === u;
                      const label =
                        u === 'toman' ? t(lang, 'unitToman') : u === 'rial' ? t(lang, 'unitRial') : t(lang, 'unitUsd');
                      return (
                        <button
                          key={u}
                          type="button"
                          onClick={() => {
                            setUnit(u);
                            playTactileTick(soundEnabled, 'tick');
                          }}
                          aria-pressed={active}
                          className="min-h-[38px] px-2.5 rounded-lg font-semibold transition-colors"
                          style={{
                            backgroundColor: active ? 'var(--bg-elevated)' : 'transparent',
                            color: active ? 'var(--accent)' : 'var(--text-secondary)',
                          }}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                ) : null}

                <button
                  type="button"
                  onClick={() => setShareOpen(true)}
                  aria-label={t(lang, 'shareCard')}
                  className="min-w-[44px] min-h-[44px] sm:px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] active:bg-[var(--bg-hover)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center justify-center gap-1.5 transition-colors shrink-0"
                >
                  <Share2 className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
                  <span className="hidden sm:inline">{t(lang, 'shareCard')}</span>
                </button>
              </div>
            </div>

            {/* Row 2: Fluid Hero Consensus Price + Delta */}
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1.5 min-w-0">
              <div className="hero-price-fluid font-bold tracking-tight text-[var(--text-primary)] break-all">
                <SpringNumberTicker
                  value={heroPriceValue}
                  lang={lang}
                  decimals={heroPriceDecimals}
                />{' '}
                <span className="text-sm sm:text-base font-normal text-[var(--text-secondary)]">
                  {lang === 'fa' ? activeDisplay.suffixFa : activeDisplay.suffixEn}
                </span>
              </div>

              <span
                className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-mono-tabular font-semibold shrink-0"
                style={{
                  backgroundColor:
                    activeDelta.direction === 'down'
                      ? 'var(--down-soft)'
                      : activeDelta.direction === 'up'
                        ? 'var(--up-soft)'
                        : 'var(--bg-elevated)',
                  color:
                    activeDelta.direction === 'down'
                      ? 'var(--down)'
                      : activeDelta.direction === 'up'
                        ? 'var(--up)'
                        : 'var(--text-secondary)',
                }}
              >
                {activeDelta.label}
              </span>

              {scrubPoint ? (
                <span className="text-xs font-mono-tabular text-[var(--text-secondary)] shrink-0">
                  {formatChartTimestamp(scrubPoint.time, range, lang, 'detail', {
                    granularity: history?.granularity,
                    spanSeconds: historySpanSeconds,
                  })}
                </span>
              ) : null}
            </div>

            {/* Row 3: Period High/Low + Source Range Stats */}
            <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs text-[var(--text-secondary)] font-mono-tabular pt-0.5">
              {periodStats ? (
                <span>
                  {t(lang, 'chartPeriodHigh')}:{' '}
                  <strong className="text-[var(--text-primary)]">
                    {formatNumber(periodStats.hi, lang, statsPriceDecimals)}
                  </strong>
                </span>
              ) : null}
              {periodStats ? (
                <span>
                  {t(lang, 'chartPeriodLow')}:{' '}
                  <strong className="text-[var(--text-primary)]">
                    {formatNumber(periodStats.lo, lang, statsPriceDecimals)}
                  </strong>
                </span>
              ) : null}
              {hasRealRange && minDisplay.value !== null ? (
                <span>
                  {t(lang, 'lowestSource')}:{' '}
                  <strong className="text-[var(--text-primary)]">
                    {formatNumber(minDisplay.value, lang, minDisplay.decimals)}
                  </strong>
                </span>
              ) : null}
              {hasRealRange && maxDisplay.value !== null ? (
                <span>
                  {t(lang, 'highestSource')}:{' '}
                  <strong className="text-[var(--text-primary)]">
                    {formatNumber(maxDisplay.value, lang, maxDisplay.decimals)}
                  </strong>
                </span>
              ) : null}
              {consensus && consensus.spreadPercent > 0 ? (
                <span>
                  {t(lang, 'marketSpread')}:{' '}
                  <strong dir="ltr" className="text-[var(--accent)] inline-block">
                    {formatSignedPercent(consensus.spreadPercent, lang, 2).replace('+', '')}
                  </strong>
                </span>
              ) : null}
            </div>

            {/* Row 4: Per-source chart selector + Mode (Line/Candles) */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
                {historySources.length > 1 ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setChartSource('auto');
                        playTactileTick(soundEnabled, 'tick');
                      }}
                      className="min-h-[30px] px-2.5 rounded-lg border text-[11px] font-medium transition-colors shrink-0"
                      style={{
                        borderColor: chartSource === 'auto' ? 'var(--accent)' : 'var(--border-subtle)',
                        backgroundColor: chartSource === 'auto' ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                        color: chartSource === 'auto' ? 'var(--accent)' : 'var(--text-secondary)',
                      }}
                    >
                      {t(lang, 'chartSourceAuto')}
                    </button>
                    {historySources.map((src) => {
                      const active = chartSource === src.id || (chartSource === 'auto' && history?.sourceId === src.id);
                      const explicitlySelected = chartSource === src.id;
                      return (
                        <button
                          key={src.id}
                          type="button"
                          onClick={() => {
                            setChartSource(src.id);
                            playTactileTick(soundEnabled, 'tick');
                          }}
                          className="min-h-[30px] px-2.5 rounded-lg border text-[11px] font-medium transition-colors shrink-0"
                          style={{
                            borderColor: explicitlySelected ? 'var(--accent)' : 'var(--border-subtle)',
                            backgroundColor: explicitlySelected
                              ? 'var(--accent-soft)'
                              : active
                                ? 'var(--bg-elevated)'
                                : 'var(--bg-canvas)',
                            color: explicitlySelected
                              ? 'var(--accent)'
                              : active
                                ? 'var(--text-primary)'
                                : 'var(--text-secondary)',
                          }}
                        >
                          {lang === 'fa' ? src.labelFa : src.label}
                        </button>
                      );
                    })}
                  </>
                ) : history?.source ? (
                  <span className="text-[11px] text-[var(--text-secondary)]">
                    {t(lang, 'chartSourceLabel', {
                      source:
                        historySources.find((s) => s.id === history.sourceId)?.[lang === 'fa' ? 'labelFa' : 'label'] ??
                        history.source,
                    })}
                  </span>
                ) : null}
                {history?.available && history.granularity === 'daily' && range === '24H' ? (
                  <span className="text-[11px] text-[var(--text-secondary)] whitespace-nowrap px-1.5 shrink-0">
                    · {t(lang, 'chartDailyOnlyHint')}
                  </span>
                ) : null}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {history?.available ? (
                  <div className="inline-flex p-0.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[11px]">
                    <button
                      type="button"
                      onClick={() => {
                        setChartMode('area');
                        playTactileTick(soundEnabled, 'tick');
                      }}
                      className="min-h-[30px] px-2.5 rounded-md font-medium"
                      style={{
                        backgroundColor: chartMode === 'area' || !hasCandles ? 'var(--bg-elevated)' : 'transparent',
                        color: chartMode === 'area' || !hasCandles ? 'var(--accent)' : 'var(--text-secondary)',
                      }}
                    >
                      {t(lang, 'chartArea')}
                    </button>
                    <button
                      type="button"
                      disabled={!hasCandles}
                      title={!hasCandles ? t(lang, 'chartCandlesUnavailable') : undefined}
                      onClick={() => {
                        setChartMode('candles');
                        playTactileTick(soundEnabled, 'tick');
                      }}
                      className="min-h-[30px] px-2.5 rounded-md font-medium disabled:opacity-45"
                      style={{
                        backgroundColor: chartMode === 'candles' && hasCandles ? 'var(--bg-elevated)' : 'transparent',
                        color: chartMode === 'candles' && hasCandles ? 'var(--accent)' : 'var(--text-secondary)',
                      }}
                    >
                      {t(lang, 'chartCandles')}
                    </button>
                  </div>
                ) : null}
              </div>
            </div>
          </div>

          <PriceChart
            symbol={activeSymbol}
            range={range}
            mode={chartMode}
            displayUnit={effectiveChartUnit}
            series={history}
            loading={historyLoading}
            error={historyError}
            scaleFactor={chartScale}
            onRetry={handleRetryHistory}
            onScrub={setScrubPoint}
          />

          <TactileTimeScrubber value={range} onChange={setRange} />
        </div>

        {/* Tablet 2-Column Side-by-Side Tools -> Desktop 5-Column Vertical Stack */}
        <div className="lg:col-span-5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-1 gap-4 sm:gap-5 min-w-0">
          <MagneticConverter rates={rates} defaultFrom={activeSymbol} />

          <SourceConsensusPanel
            activeRate={activeRate}
            activeQuotes={activeQuotes}
            inlierQuotes={inlierQuotes}
            minVal={minVal}
            maxVal={maxVal}
            unit={unit}
            usdToman={usdToman}
            lang={lang}
            onNavigateSources={handleNavigateSources}
          />
        </div>
      </section>

      {/* Watchlist & Categorized Asset Directory */}
      <WatchlistSection
        rates={rates}
        activeSymbol={activeSymbol}
        pinnedCodes={pinnedCodes}
        unit={unit}
        usdToman={usdToman}
        lang={lang}
        soundEnabled={soundEnabled}
        onSelectAsset={handleSelectAsset}
        onTogglePin={togglePin}
      />

      {shareOpen ? (
        <Suspense fallback={null}>
          <ShareRateCardModal
            open={shareOpen}
            onClose={handleCloseShare}
            rate={activeRate}
            updatedTehran={market?.updated_at_tehran ?? null}
          />
        </Suspense>
      ) : null}
    </div>
  );
}
