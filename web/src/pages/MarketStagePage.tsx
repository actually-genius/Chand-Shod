import { RefreshCw, Search, Share2, Star } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { PriceChart } from '@/components/charts/PriceChart';
import { MagneticConverter } from '@/components/crafted/MagneticConverter';
import { SpringNumberTicker } from '@/components/crafted/SpringNumberTicker';
import { TactileTimeScrubber } from '@/components/crafted/TactileTimeScrubber';
import { ShareRateCardModal } from '@/components/ShareRateCardModal';
import { useApp } from '@/context/AppContext';
import { formatDelta, formatNumber, getRateInDisplayUnit } from '@/lib/format';
import { t } from '@/lib/i18n';
import { playTactileTick } from '@/lib/tactileAudio';
import type { AssetCategory, HistoryRange, HistorySeries, ParsedRate } from '@/types/market';

type CategoryFilter = 'all' | 'pinned' | AssetCategory;

const PRIORITY_ORDER = ['USD', 'USDT', 'EUR', 'GBP', 'AED', 'BTC', 'ETH', 'TON', 'SOL', 'GERAM18', 'SEKEE', 'NIM', 'ROB', 'ONS'];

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
    pinnedCodes,
    togglePin,
    soundEnabled,
  } = useApp();

  const initialSymbol = route.kind === 'markets' && route.symbol ? route.symbol : 'USD';
  const [selectedCode, setSelectedCode] = useState<string>(initialSymbol);
  const [range, setRange] = useState<HistoryRange>('7D');
  const [chartMode, setChartMode] = useState<'area' | 'candles'>('area');
  const [history, setHistory] = useState<HistorySeries | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [query, setQuery] = useState('');
  const [shareOpen, setShareOpen] = useState(false);

  useEffect(() => {
    if (route.kind === 'markets' && route.symbol) {
      setSelectedCode(route.symbol);
    }
  }, [route]);

  const rates = market?.rates ?? {};
  const usdToman = rates.USD?.toman ?? rates.USDT?.toman ?? null;

  const activeRate: ParsedRate | null = useMemo(() => {
    if (rates[selectedCode]) return rates[selectedCode];
    if (rates.USD) return rates.USD;
    if (rates.USDT) return rates.USDT;
    const firstKey = Object.keys(rates)[0];
    return firstKey ? rates[firstKey] : null;
  }, [rates, selectedCode]);

  const activeSymbol = activeRate?.code ?? selectedCode;

  useEffect(() => {
    if (!activeSymbol) return;
    let cancelled = false;
    setHistoryLoading(true);
    fetch(`/api/public/history/${encodeURIComponent(activeSymbol)}?range=${range}`)
      .then((res) => res.json())
      .then((data: HistorySeries) => {
        if (!cancelled) setHistory(data);
      })
      .catch(() => {
        if (!cancelled) setHistory(null);
      })
      .finally(() => {
        if (!cancelled) setHistoryLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeSymbol, range]);

  const sortedWatchlist = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = Object.values(rates).filter((r) => {
      if (category === 'pinned' && !pinnedCodes.includes(r.code)) return false;
      if (category !== 'all' && category !== 'pinned' && r.category !== category) return false;
      if (q) {
        const hay = `${r.code} ${r.name_en} ${r.name} ${r.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return list.sort((a, b) => {
      const aPin = pinnedCodes.includes(a.code) ? 0 : 1;
      const bPin = pinnedCodes.includes(b.code) ? 0 : 1;
      if (aPin !== bPin) return aPin - bPin;
      const aIdx = PRIORITY_ORDER.indexOf(a.code);
      const bIdx = PRIORITY_ORDER.indexOf(b.code);
      if (aIdx !== -1 || bIdx !== -1) {
        return (aIdx === -1 ? 999 : aIdx) - (bIdx === -1 ? 999 : bIdx);
      }
      return (b.sources_count ?? 0) - (a.sources_count ?? 0);
    });
  }, [rates, category, query, pinnedCodes]);

  const handleSelectAsset = (code: string) => {
    setSelectedCode(code);
    playTactileTick(soundEnabled, 'select');
    if (window.location.pathname !== `/asset/${code}`) {
      window.history.replaceState({}, '', `/asset/${code}`);
    }
    if (window.innerWidth < 1024) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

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

  const activeDisplay = getRateInDisplayUnit(activeRate ?? undefined, unit, usdToman);
  const activeDelta = formatDelta(activeRate?.change_percent, lang);
  const consensus = activeRate?.consensus;
  const activeQuotes = (consensus?.quotes ?? []).filter((q) => q.toman !== null || q.usd !== null);
  const inlierQuotes = activeQuotes.filter((q) => !q.isOutlier);
  const minVal = consensus?.minToman ?? activeRate?.min_toman ?? null;
  const maxVal = consensus?.maxToman ?? activeRate?.max_toman ?? null;
  const hasRealRange = minVal !== null && maxVal !== null && minVal !== maxVal;
  const chartScale =
    history?.unit === 'toman'
      ? unit === 'rial'
        ? 10
        : unit === 'usd' && usdToman
          ? 1 / usdToman
          : 1
      : 1;
  const hasCandles = Boolean(history?.points?.some((p) => p.open !== undefined && p.high !== undefined));

  const categories: Array<{ id: CategoryFilter; label: string }> = [
    { id: 'all', label: t(lang, 'catAll') },
    { id: 'pinned', label: `${t(lang, 'catPinned')} (${pinnedCodes.length})` },
    { id: 'fiat', label: t(lang, 'catFiat') },
    { id: 'crypto', label: t(lang, 'catCrypto') },
    { id: 'gold', label: t(lang, 'catGold') },
    { id: 'coin', label: t(lang, 'catCoin') },
  ];

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6 lg:py-8 space-y-6 sm:space-y-8">
      {/* Three-state layout: Phone (stacked compact), Tablet (hero + 2-col tools), Desktop (7:5 split stage) */}
      <section aria-label="Selected market consensus stage" className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
        {/* Hero Chart & Consensus Price Stage */}
        <div className="lg:col-span-7 min-w-0 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-6 flex flex-col justify-between gap-4 sm:gap-5">
          <div className="space-y-2.5 sm:space-y-3">
            {/* Row 1: Asset Name + Share Action */}
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <span className="font-mono-tabular text-xs font-bold px-2 py-0.5 rounded-md bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--accent)]">
                    {activeSymbol}
                  </span>
                  <span className="text-xs text-[var(--text-secondary)]">
                    {t(lang, 'medianOfSources', {
                      count: formatNumber(consensus?.activeSourcesCount ?? activeRate?.sources_count ?? 1, lang),
                    })}
                  </span>
                </div>
                <h1 className="text-lg sm:text-2xl font-bold tracking-tight text-[var(--text-primary)] truncate">
                  {activeRate ? (lang === 'fa' ? activeRate.name : activeRate.name_en) : activeSymbol}
                </h1>
              </div>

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

            {/* Row 2: Fluid Hero Consensus Price + Delta */}
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1.5">
              <div className="hero-price-fluid font-bold tracking-tight text-[var(--text-primary)] break-all">
                <SpringNumberTicker
                  value={activeDisplay.value}
                  lang={lang}
                  decimals={activeDisplay.decimals}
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
            </div>

            {/* Row 3: Compact Range Stats + Chart Mode Switch */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs text-[var(--text-secondary)] font-mono-tabular">
                {hasRealRange && (
                  <span>
                    {t(lang, 'lowestSource')}:{' '}
                    <strong className="text-[var(--text-primary)]">
                      {formatNumber(unit === 'rial' ? minVal! * 10 : minVal!, lang)}
                    </strong>
                  </span>
                )}
                {hasRealRange && (
                  <span>
                    {t(lang, 'highestSource')}:{' '}
                    <strong className="text-[var(--text-primary)]">
                      {formatNumber(unit === 'rial' ? maxVal! * 10 : maxVal!, lang)}
                    </strong>
                  </span>
                )}
                {consensus && consensus.spreadPercent > 0 && (
                  <span>
                    {t(lang, 'marketSpread')}:{' '}
                    <strong className="text-[var(--accent)]">
                      {formatNumber(consensus.spreadPercent, lang, 2)}%
                    </strong>
                  </span>
                )}
                {history?.source && (
                  <span>{t(lang, 'chartSourceLabel', { source: history.source })}</span>
                )}
              </div>

              {hasCandles && (
                <div className="inline-flex p-0.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-xs shrink-0">
                  <button
                    type="button"
                    onClick={() => setChartMode('area')}
                    className="min-h-[34px] px-2.5 rounded-md font-medium"
                    style={{
                      backgroundColor: chartMode === 'area' ? 'var(--bg-elevated)' : 'transparent',
                      color: chartMode === 'area' ? 'var(--accent)' : 'var(--text-secondary)',
                    }}
                  >
                    {t(lang, 'chartArea')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartMode('candles')}
                    className="min-h-[34px] px-2.5 rounded-md font-medium"
                    style={{
                      backgroundColor: chartMode === 'candles' ? 'var(--bg-elevated)' : 'transparent',
                      color: chartMode === 'candles' ? 'var(--accent)' : 'var(--text-secondary)',
                    }}
                  >
                    {t(lang, 'chartCandles')}
                  </button>
                </div>
              )}
            </div>
          </div>

          <PriceChart
            symbol={activeSymbol}
            range={range}
            mode={chartMode}
            series={history}
            loading={historyLoading}
            scaleFactor={chartScale}
          />

          <TactileTimeScrubber value={range} onChange={setRange} />
        </div>

        {/* Tablet 2-Column Side-by-Side Tools -> Desktop 5-Column Vertical Stack */}
        <div className="lg:col-span-5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-1 gap-4 sm:gap-5 min-w-0">
          <MagneticConverter rates={rates} defaultFrom={activeSymbol} />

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
                onClick={() => navigate('/sources')}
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
                  const val =
                    activeRate?.unit === 'usd'
                      ? q.usd
                      : q.toman !== null
                        ? unit === 'rial'
                          ? q.toman * 10
                          : q.toman
                        : q.usd;
                  const rangeMin =
                    activeRate?.unit === 'usd'
                      ? Math.min(...inlierQuotes.map((x) => x.usd ?? Infinity))
                      : (minVal ?? 0);
                  const rangeMax =
                    activeRate?.unit === 'usd'
                      ? Math.max(...inlierQuotes.map((x) => x.usd ?? 0))
                      : (maxVal ?? 0);
                  const rawNumeric = activeRate?.unit === 'usd' ? (q.usd ?? 0) : (q.toman ?? 0);
                  const span = Math.max(0.0001, rangeMax - rangeMin);
                  const positionPct =
                    rangeMax > rangeMin
                      ? Math.min(96, Math.max(4, ((rawNumeric - rangeMin) / span) * 100))
                      : 50;
                  const devPrefix = q.deviationPercent > 0 ? '+' : '';

                  return (
                    <div key={q.sourceId} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="font-medium text-[var(--text-primary)] truncate">
                            {lang === 'fa' ? q.sourceNameFa : q.sourceName}
                          </span>
                          <span className="font-mono-tabular text-[11px] text-[var(--text-secondary)] shrink-0">
                            {q.latencyMs}ms
                          </span>
                          {q.isOutlier && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[var(--down-soft)] text-[var(--down)] shrink-0">
                              {t(lang, 'outlierTag')}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 font-mono-tabular shrink-0">
                          <span className="font-semibold text-[var(--text-primary)]">
                            {formatNumber(val, lang, activeRate?.unit === 'usd' ? 2 : 0)}
                          </span>
                          <span
                            className="w-13 text-end text-[11px]"
                            style={{
                              color: q.isOutlier
                                ? 'var(--down)'
                                : Math.abs(q.deviationPercent) < 0.05
                                  ? 'var(--text-secondary)'
                                  : q.deviationPercent < 0
                                    ? 'var(--up)'
                                    : 'var(--accent)',
                            }}
                          >
                            {devPrefix}
                            {q.deviationPercent.toFixed(2)}%
                          </span>
                        </div>
                      </div>

                      <div className="relative h-1.5 rounded-full bg-[var(--bg-elevated)]" aria-hidden="true">
                        <span
                          className="absolute top-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full"
                          style={{
                            left: `${positionPct}%`,
                            transform: 'translate(-50%, -50%)',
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
        </div>
      </section>

      {/* Watchlist & Categorized Asset Directory */}
      <section aria-label={t(lang, 'watchlistTitle')} className="space-y-3.5 sm:space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Single-row swipeable strip on mobile; wrapped pill group on tablet/desktop */}
          <div
            className="flex flex-nowrap sm:flex-wrap items-center gap-1.5 overflow-x-auto no-scrollbar -mx-3 px-3 sm:mx-0 sm:px-0 pb-0.5 sm:pb-0"
            role="group"
            aria-label="Asset categories"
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
                  const isPinned = pinnedCodes.includes(item.code);
                  const disp = getRateInDisplayUnit(item, unit, usdToman);
                  const delta = formatDelta(item.change_percent, lang);
                  const srcCount = item.consensus?.activeSourcesCount ?? item.sources_count ?? 1;

                  return (
                    <div
                      key={item.code}
                      style={{
                        backgroundColor: isSelected ? 'var(--bg-elevated)' : 'transparent',
                      }}
                      className="flex items-center gap-1.5 pe-3.5 ps-1.5 py-2.5 active:bg-[var(--bg-hover)] transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => togglePin(item.code)}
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
                        onClick={() => handleSelectAsset(item.code)}
                        className="flex-1 min-w-0 min-h-[48px] flex items-center justify-between gap-3 text-start"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span
                              className="font-mono-tabular text-xs font-bold"
                              style={{ color: isSelected ? 'var(--accent)' : 'var(--text-primary)' }}
                            >
                              {item.code}
                            </span>
                            <span className="text-[11px] font-mono-tabular text-[var(--text-secondary)]">
                              · {formatNumber(srcCount, lang)} {t(lang, 'colSources').toLowerCase()}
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
                      const isPinned = pinnedCodes.includes(item.code);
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
                          className="hover:bg-[var(--bg-hover)] transition-colors"
                        >
                          <td className="py-2 ps-3 pe-1">
                            <button
                              type="button"
                              onClick={() => togglePin(item.code)}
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
                              onClick={() => handleSelectAsset(item.code)}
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

                          <td className="py-2 px-3 text-xs text-[var(--text-secondary)] font-mono-tabular">
                            {formatNumber(srcCount, lang)}
                          </td>

                          <td className="py-2 px-3 hidden lg:table-cell text-xs text-[var(--text-secondary)] font-mono-tabular">
                            {rowMin && rowMax && rowMin !== rowMax
                              ? `${formatNumber(unit === 'rial' ? rowMin * 10 : rowMin, lang)} - ${formatNumber(unit === 'rial' ? rowMax * 10 : rowMax, lang)}`
                              : '--'}
                          </td>

                          <td className="py-2 px-3 text-end font-mono-tabular">
                            <button
                              type="button"
                              onClick={() => handleSelectAsset(item.code)}
                              className="text-end w-full min-h-[44px]"
                            >
                              <span className="block text-sm font-bold text-[var(--text-primary)]">
                                {formatNumber(disp.value, lang, disp.decimals)}
                              </span>
                              <span className="block text-[11px] text-[var(--text-secondary)]">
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

      <ShareRateCardModal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        rate={activeRate}
        updatedTehran={market?.updated_at_tehran ?? null}
      />
    </div>
  );
}
