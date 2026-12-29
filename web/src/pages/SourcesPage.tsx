import { ExternalLink } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '@/context/AppContext';
import { formatNumber, formatShortTime } from '@/lib/format';
import { t } from '@/lib/i18n';
import type { SourceCategory, SourceHealthState } from '@/types/market';

export function SourcesPage() {
  const { sources, lang, loading } = useApp();
  const [stateFilter, setStateFilter] = useState<'all' | SourceHealthState>('all');
  const [catFilter, setCatFilter] = useState<'all' | SourceCategory>('all');

  const filtered = useMemo(() => {
    return sources.filter((s) => {
      if (stateFilter !== 'all' && s.state !== stateFilter) return false;
      if (catFilter !== 'all' && s.category !== catFilter) return false;
      return true;
    });
  }, [sources, stateFilter, catFilter]);

  const statusMeta = (state: SourceHealthState) => {
    if (state === 'healthy') {
      return { label: t(lang, 'filterHealthy'), color: 'var(--up)', bg: 'var(--up-soft)' };
    }
    if (state === 'degraded') {
      return { label: t(lang, 'filterDegraded'), color: 'var(--accent)', bg: 'var(--accent-soft)' };
    }
    if (state === 'down') {
      return { label: t(lang, 'filterDown'), color: 'var(--down)', bg: 'var(--down-soft)' };
    }
    return { label: t(lang, 'filterDisabled'), color: 'var(--text-secondary)', bg: 'var(--bg-elevated)' };
  };

  const categoryLabel = (cat: SourceCategory) => {
    if (cat === 'crypto_exchange') return t(lang, 'catCryptoEx');
    if (cat === 'gold_platform') return t(lang, 'catGoldPlat');
    if (cat === 'iran_market') return t(lang, 'catIranMarket');
    return t(lang, 'catGlobalApi');
  };

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6 lg:py-8 space-y-5 sm:space-y-6">
      <div className="space-y-1">
        <h1 className="text-xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
          {t(lang, 'sourcesTitle')}
        </h1>
        <p className="text-xs sm:text-sm text-[var(--text-secondary)] max-w-2xl">{t(lang, 'sourcesSubtitle')}</p>
      </div>

      {/* Swipeable single-row filter bars on mobile; clean split row on desktop */}
      <div className="space-y-2.5 lg:space-y-0 lg:flex lg:items-center lg:justify-between gap-3">
        <div
          className="flex flex-nowrap sm:flex-wrap items-center gap-1.5 overflow-x-auto no-scrollbar -mx-3 px-3 sm:mx-0 sm:px-0"
          role="group"
          aria-label="Filter by health state"
        >
          {(['all', 'healthy', 'degraded', 'down', 'disabled'] as const).map((st) => {
            const active = stateFilter === st;
            const label =
              st === 'all'
                ? `${t(lang, 'filterAll')} (${sources.length})`
                : st === 'healthy'
                  ? t(lang, 'filterHealthy')
                  : st === 'degraded'
                    ? t(lang, 'filterDegraded')
                    : st === 'down'
                      ? t(lang, 'filterDown')
                      : t(lang, 'filterDisabled');
            return (
              <button
                key={st}
                type="button"
                aria-pressed={active}
                onClick={() => setStateFilter(st)}
                className="min-h-[44px] sm:min-h-[38px] px-3.5 rounded-xl border text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
                style={{
                  backgroundColor: active ? 'var(--accent)' : 'var(--bg-surface)',
                  borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                  color: active ? 'var(--accent-ink)' : 'var(--text-primary)',
                }}
              >
                {label}
              </button>
            );
          })}
        </div>

        <div
          className="flex flex-nowrap sm:flex-wrap items-center gap-1.5 overflow-x-auto no-scrollbar -mx-3 px-3 sm:mx-0 sm:px-0"
          role="group"
          aria-label="Filter by source category"
        >
          {(['all', 'crypto_exchange', 'gold_platform', 'iran_market', 'global_api'] as const).map((c) => {
            const active = catFilter === c;
            return (
              <button
                key={c}
                type="button"
                aria-pressed={active}
                onClick={() => setCatFilter(c)}
                className="min-h-[40px] sm:min-h-[38px] px-3 rounded-xl border text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
                style={{
                  backgroundColor: active ? 'var(--bg-elevated)' : 'transparent',
                  borderColor: active ? 'var(--border-strong)' : 'var(--border-subtle)',
                  color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                }}
              >
                {c === 'all' ? t(lang, 'catAll') : categoryLabel(c)}
              </button>
            );
          })}
        </div>
      </div>

      {loading && sources.length === 0 ? (
        <div className="py-12 text-center text-sm text-[var(--text-secondary)]">{t(lang, 'loadingMarket')}</div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-3.5">
          {filtered.map((s) => {
            const st = statusMeta(s.state);
            return (
              <article
                key={s.id}
                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 flex flex-col justify-between gap-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="text-sm font-bold text-[var(--text-primary)] truncate">
                      {lang === 'fa' ? s.nameFa : s.name}
                    </h2>
                    <span className="text-xs text-[var(--text-secondary)]">{categoryLabel(s.category)}</span>
                  </div>

                  <span
                    className="px-2 py-0.5 rounded-md text-[11px] font-semibold shrink-0"
                    style={{ backgroundColor: st.bg, color: st.color }}
                  >
                    {st.label}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 text-xs font-mono-tabular text-[var(--text-secondary)] pt-2 border-t border-[var(--border-subtle)]">
                  <span>
                    {formatNumber(s.pairCount, lang)} {t(lang, 'pairsLabel')}
                  </span>
                  <span>
                    {s.latencyMs !== null ? `${formatNumber(s.latencyMs, lang)}ms` : '--'}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]">
                  <span className="truncate">
                    {s.lastSuccessAtUtc
                      ? `${t(lang, 'lastSync')}: ${formatShortTime(s.lastSuccessAtUtc, lang)}`
                      : t(lang, 'neverSynced')}
                  </span>
                  <a
                    href={s.websiteUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Open ${s.name}`}
                    className="min-w-[36px] min-h-[36px] rounded-lg hover:bg-[var(--bg-hover)] inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] shrink-0"
                  >
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  </a>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
