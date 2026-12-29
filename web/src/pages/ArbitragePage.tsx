import { useMemo, useState } from 'react';
import { useApp } from '@/context/AppContext';
import { convertTomanToDisplayUnit, formatNumber, formatSignedPercent } from '@/lib/format';
import { t } from '@/lib/i18n';
import type { AssetCategory } from '@/types/market';

export function ArbitragePage() {
  const { market, lang, unit, navigate, loading } = useApp();
  const [cat, setCat] = useState<'all' | AssetCategory>('all');
  const [feePercent, setFeePercent] = useState('0.25');
  const [minSpread, setMinSpread] = useState('0');

  const fee = Math.max(0, Number.parseFloat(feePercent) || 0);
  const minSp = Math.max(0, Number.parseFloat(minSpread) || 0);
  const rates = market?.rates ?? {};
  const usdToman = rates.USD?.toman ?? rates.USDT?.toman ?? null;
  const unitLabel =
    unit === 'rial' ? t(lang, 'unitRial') : unit === 'usd' ? t(lang, 'unitUsd') : t(lang, 'unitToman');

  const rows = useMemo(() => {
    const list = market?.arbitrage ?? [];
    const hasTrx = list.some((item) => item.code === 'TRX');
    return list.filter((o) => {
      // Deduplicate TRON alias when TRX is already shown with identical prices.
      if (o.code === 'TRON' && hasTrx) return false;
      if (cat !== 'all' && o.category !== cat) return false;
      if (o.spreadPercent < minSp) return false;
      return true;
    });
  }, [market, cat, minSp]);

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6 lg:py-8 space-y-5 sm:space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
            {t(lang, 'arbitrageTitle')}
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] max-w-2xl">{t(lang, 'arbitrageSubtitle')}</p>
        </div>

        <div className="grid grid-cols-2 sm:flex items-end gap-2.5 sm:gap-3">
          <div className="min-w-0">
            <label htmlFor="arb-fee" className="block text-xs text-[var(--text-secondary)] mb-1 truncate">
              {t(lang, 'feeLabel')}
            </label>
            <input
              id="arb-fee"
              type="number"
              inputMode="decimal"
              step="0.05"
              min="0"
              max="5"
              dir="ltr"
              value={feePercent}
              onChange={(e) => setFeePercent(e.target.value)}
              className="w-full sm:w-28 min-h-[44px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] font-mono-tabular text-sm text-[var(--text-primary)]"
            />
          </div>
          <div className="min-w-0">
            <label htmlFor="arb-min" className="block text-xs text-[var(--text-secondary)] mb-1 truncate">
              {t(lang, 'minSpreadLabel')}
            </label>
            <input
              id="arb-min"
              type="number"
              inputMode="decimal"
              step="0.1"
              min="0"
              max="20"
              dir="ltr"
              value={minSpread}
              onChange={(e) => setMinSpread(e.target.value)}
              className="w-full sm:w-28 min-h-[44px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] font-mono-tabular text-sm text-[var(--text-primary)]"
            />
          </div>
        </div>
      </div>

      {/* Wrapped pill row so zero filter chips clip off-screen on 375px phones */}
      <div
        className="flex flex-wrap items-center gap-1.5"
        role="group"
        aria-label={t(lang, 'ariaFilterArb')}
      >
        {(['all', 'crypto', 'gold', 'coin', 'fiat'] as const).map((c) => {
          const active = cat === c;
          const label =
            c === 'all'
              ? t(lang, 'catAll')
              : c === 'crypto'
                ? t(lang, 'catCrypto')
                : c === 'gold'
                  ? t(lang, 'catGold')
                  : c === 'coin'
                    ? t(lang, 'catCoin')
                    : t(lang, 'catFiat');
          return (
            <button
              key={c}
              type="button"
              aria-pressed={active}
              onClick={() => setCat(c)}
              className="min-h-[40px] sm:min-h-[38px] px-3.5 rounded-xl border text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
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

      {loading && !market ? (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-12 text-center text-sm text-[var(--text-secondary)]">
          {t(lang, 'loadingMarket')}
        </div>
      ) : rows.length === 0 ? (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-12 px-4 text-center text-sm text-[var(--text-secondary)]">
          {t(lang, 'noArbitrage')}
        </div>
      ) : (
        <>
          {/* Mobile-native Arbitrage Cards (< 768px): zero horizontal scroll */}
          <div className="md:hidden space-y-3">
            {rows.map((o) => {
              const netPct = Number((o.spreadPercent - fee * 2).toFixed(2));
              const buyDisp = convertTomanToDisplayUnit(o.buySource.toman, unit, usdToman);
              const sellDisp = convertTomanToDisplayUnit(o.sellSource.toman, unit, usdToman);
              const spreadDisp = convertTomanToDisplayUnit(o.spreadToman, unit, usdToman);
              return (
                <article
                  key={o.code}
                  className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => navigate(`/asset/${o.code}`)}
                      className="text-start min-h-[44px] flex items-center gap-2 min-w-0"
                    >
                      <span className="font-mono-tabular text-xs font-bold px-2 py-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--accent)] shrink-0">
                        {o.code}
                      </span>
                      <span className="text-sm font-semibold text-[var(--text-primary)] truncate">
                        {lang === 'fa' ? o.name : o.nameEn}
                      </span>
                    </button>

                    <div className="text-end shrink-0">
                      <span className="block text-[10px] text-[var(--text-secondary)]">{t(lang, 'netSpread')}</span>
                      <span
                        dir="ltr"
                        className="font-mono-tabular text-sm font-bold inline-block"
                        style={{ color: netPct > 0 ? 'var(--up)' : 'var(--down)' }}
                      >
                        {formatSignedPercent(netPct, lang, 2)}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="p-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] min-w-0">
                      <span className="block text-[11px] text-[var(--text-secondary)] mb-0.5">{t(lang, 'buyAt')}</span>
                      <div className="font-semibold text-[var(--up)] truncate">
                        {lang === 'fa' ? o.buySource.nameFa : o.buySource.name}
                      </div>
                      <div className="font-mono-tabular font-bold text-[var(--text-primary)] mt-0.5 truncate">
                        {formatNumber(buyDisp.value, lang, buyDisp.decimals)}
                      </div>
                    </div>

                    <div className="p-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] min-w-0">
                      <span className="block text-[11px] text-[var(--text-secondary)] mb-0.5">{t(lang, 'sellAt')}</span>
                      <div className="font-semibold text-[var(--accent)] truncate">
                        {lang === 'fa' ? o.sellSource.nameFa : o.sellSource.name}
                      </div>
                      <div className="font-mono-tabular font-bold text-[var(--text-primary)] mt-0.5 truncate">
                        {formatNumber(sellDisp.value, lang, sellDisp.decimals)}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-xs font-mono-tabular text-[var(--text-secondary)] pt-1 border-t border-[var(--border-subtle)]">
                    <span>{t(lang, 'grossSpread')}</span>
                    <span className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                      <span dir="ltr">{formatSignedPercent(o.spreadPercent, lang, 2)}</span>
                      <span className="font-medium text-[var(--text-secondary)]">
                        ({formatNumber(spreadDisp.value, lang, spreadDisp.decimals)} {unitLabel})
                      </span>
                    </span>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Tablet & Desktop structured table (>= 768px) */}
          <div className="hidden md:block rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
            <table className="w-full text-start border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-xs text-[var(--text-secondary)]">
                  <th className="py-3 px-4 font-semibold text-start">{t(lang, 'colAsset')}</th>
                  <th className="py-3 px-3 font-semibold text-start">{t(lang, 'buyAt')}</th>
                  <th className="py-3 px-3 font-semibold text-start">{t(lang, 'sellAt')}</th>
                  <th className="py-3 px-3 font-semibold text-end">{t(lang, 'grossSpread')}</th>
                  <th className="py-3 px-4 font-semibold text-end">{t(lang, 'netSpread')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {rows.map((o) => {
                  const netPct = Number((o.spreadPercent - fee * 2).toFixed(2));
                  const buyDisp = convertTomanToDisplayUnit(o.buySource.toman, unit, usdToman);
                  const sellDisp = convertTomanToDisplayUnit(o.sellSource.toman, unit, usdToman);
                  const spreadDisp = convertTomanToDisplayUnit(o.spreadToman, unit, usdToman);
                  return (
                    <tr key={o.code} className="hover:bg-[var(--bg-hover)] transition-colors">
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => navigate(`/asset/${o.code}`)}
                          className="text-start min-h-[44px] flex items-center gap-2.5"
                        >
                          <span className="font-mono-tabular text-xs font-bold px-2 py-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--accent)]">
                            {o.code}
                          </span>
                          <span className="text-sm font-semibold text-[var(--text-primary)]">
                            {lang === 'fa' ? o.name : o.nameEn}
                          </span>
                        </button>
                      </td>
                      <td className="py-3 px-3 text-xs">
                        <div className="font-semibold text-[var(--up)]">
                          {lang === 'fa' ? o.buySource.nameFa : o.buySource.name}
                        </div>
                        <div className="font-mono-tabular text-[var(--text-primary)] whitespace-nowrap">
                          {formatNumber(buyDisp.value, lang, buyDisp.decimals)} {unitLabel}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-xs">
                        <div className="font-semibold text-[var(--accent)]">
                          {lang === 'fa' ? o.sellSource.nameFa : o.sellSource.name}
                        </div>
                        <div className="font-mono-tabular text-[var(--text-primary)] whitespace-nowrap">
                          {formatNumber(sellDisp.value, lang, sellDisp.decimals)} {unitLabel}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-end font-mono-tabular">
                        <div dir="ltr" className="text-sm font-bold text-[var(--text-primary)] inline-block">
                          {formatSignedPercent(o.spreadPercent, lang, 2)}
                        </div>
                        <div className="text-xs font-medium text-[var(--text-secondary)] whitespace-nowrap">
                          {formatNumber(spreadDisp.value, lang, spreadDisp.decimals)} {unitLabel}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-end font-mono-tabular text-sm font-bold">
                        <span
                          dir="ltr"
                          className="inline-block"
                          style={{ color: netPct > 0 ? 'var(--up)' : 'var(--down)' }}
                        >
                          {formatSignedPercent(netPct, lang, 2)}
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
  );
}
