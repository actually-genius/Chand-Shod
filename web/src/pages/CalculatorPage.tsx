import { MagneticConverter } from '@/components/crafted/MagneticConverter';
import { useApp } from '@/context/AppContext';
import { convertTomanToDisplayUnit, formatNumber, formatSignedPercent } from '@/lib/format';
import { t, type TranslationKey } from '@/lib/i18n';

const COMMON_CONVERSIONS: Array<{ labelKey: TranslationKey; from: string; amt: number }> = [
  { labelKey: 'conv100Usd', from: 'USD', amt: 100 },
  { labelKey: 'conv1000Usdt', from: 'USDT', amt: 1000 },
  { labelKey: 'conv10gGold', from: 'GERAM18', amt: 10 },
  { labelKey: 'conv1Emami', from: 'SEKEE', amt: 1 },
  { labelKey: 'conv01Btc', from: 'BTC', amt: 0.1 },
];

export function CalculatorPage() {
  const { market, lang, unit, navigate } = useApp();
  const bubbles = market?.bubbles ?? [];
  const rates = market?.rates ?? {};
  const usdToman = rates.USD?.toman ?? rates.USDT?.toman ?? null;
  const unitLabel =
    unit === 'rial' ? t(lang, 'unitRial') : unit === 'usd' ? t(lang, 'unitUsd') : t(lang, 'unitToman');

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6 lg:py-8 space-y-6 sm:space-y-8">
      <div className="space-y-1">
        <h1 className="text-xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
          {t(lang, 'calcTitle')}
        </h1>
        <p className="text-xs sm:text-sm text-[var(--text-secondary)] max-w-2xl">{t(lang, 'calcSubtitle')}</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
        {/* Coin Intrinsic Value & Bubble Breakdown (full width on tablet so numbers never truncate!) */}
        <div className="lg:col-span-7 grid grid-cols-1 gap-3">
          {bubbles.length === 0 ? (
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center text-sm text-[var(--text-secondary)]">
              {t(lang, 'loadingMarket')}
            </div>
          ) : (
            bubbles.map((b) => {
              const positiveBubble = b.bubbleToman >= 0;
              const barPct = Math.min(100, Math.max(8, (b.intrinsicToman / Math.max(1, b.marketToman)) * 100));
              const intr = convertTomanToDisplayUnit(b.intrinsicToman, unit, usdToman);
              const mkt = convertTomanToDisplayUnit(b.marketToman, unit, usdToman);
              const bub = convertTomanToDisplayUnit(b.bubbleToman, unit, usdToman);
              return (
                <article
                  key={b.code}
                  className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => navigate(`/asset/${b.code}`)}
                      className="text-start min-h-[44px] flex items-center gap-2.5"
                    >
                      <span className="font-mono-tabular text-xs font-bold px-2 py-0.5 rounded bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--accent)]">
                        {b.code}
                      </span>
                      <h2 className="text-sm sm:text-base font-bold text-[var(--text-primary)]">
                        {lang === 'fa' ? b.name : b.nameEn}
                      </h2>
                    </button>
                    <span className="text-xs font-mono-tabular text-[var(--text-secondary)] whitespace-nowrap">
                      {t(lang, 'pureGold')}: {formatNumber(b.pureGoldGrams, lang, 3)} {t(lang, 'gramUnit')}
                    </span>
                  </div>

                  {/* Mobile 2-col + full-width bubble callout -> Tablet/Desktop clean 3-col with no truncation */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3 text-xs">
                    <div className="p-2.5 sm:p-0 rounded-xl sm:rounded-none bg-[var(--bg-canvas)] sm:bg-transparent border sm:border-0 border-[var(--border-subtle)] min-w-0">
                      <span className="block text-[var(--text-secondary)] mb-0.5">{t(lang, 'intrinsicValue')}</span>
                      <strong className="font-mono-tabular text-xs sm:text-sm text-[var(--text-primary)] block whitespace-nowrap">
                        {formatNumber(intr.value, lang, intr.decimals)}{' '}
                        <span className="text-[11px] font-medium text-[var(--text-secondary)]">{unitLabel}</span>
                      </strong>
                    </div>
                    <div className="p-2.5 sm:p-0 rounded-xl sm:rounded-none bg-[var(--bg-canvas)] sm:bg-transparent border sm:border-0 border-[var(--border-subtle)] min-w-0">
                      <span className="block text-[var(--text-secondary)] mb-0.5">{t(lang, 'marketPrice')}</span>
                      <strong className="font-mono-tabular text-xs sm:text-sm text-[var(--text-primary)] block whitespace-nowrap">
                        {formatNumber(mkt.value, lang, mkt.decimals)}{' '}
                        <span className="text-[11px] font-medium text-[var(--text-secondary)]">{unitLabel}</span>
                      </strong>
                    </div>
                    <div className="col-span-2 sm:col-span-1 p-2.5 sm:p-0 rounded-xl sm:rounded-none bg-[var(--bg-canvas)] sm:bg-transparent border sm:border-0 border-[var(--border-subtle)] flex sm:block items-center justify-between gap-2 min-w-0">
                      <span className="block text-[var(--text-secondary)] sm:mb-0.5">{t(lang, 'bubbleAmount')}</span>
                      <strong
                        className="font-mono-tabular text-xs sm:text-sm flex flex-wrap items-center gap-x-1.5"
                        style={{ color: positiveBubble ? 'var(--accent)' : 'var(--up)' }}
                      >
                        <span dir="ltr">{formatSignedPercent(b.bubblePercent, lang, 2)}</span>
                        <span className="text-xs font-medium text-[var(--text-secondary)] whitespace-nowrap">
                          ({formatNumber(bub.value, lang, bub.decimals)})
                        </span>
                      </strong>
                    </div>
                  </div>

                  <div className="h-2 rounded-full bg-[var(--bg-elevated)] overflow-hidden flex" aria-hidden="true">
                    <div
                      className="h-full bg-[var(--up)]"
                      style={{ width: `${barPct}%` }}
                      title={t(lang, 'intrinsicValue')}
                    />
                    <div
                      className="h-full bg-[var(--accent)] flex-1"
                      title={t(lang, 'bubbleAmount')}
                    />
                  </div>
                </article>
              );
            })
          )}
        </div>

        {/* Right Magnetic Cross-Converter & Matrix */}
        <div className="lg:col-span-5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-1 gap-4 sm:gap-5">
          <MagneticConverter rates={rates} defaultFrom="SEKEE" />

          <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-3">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">{t(lang, 'crossMatrixTitle')}</h2>
            <div className="divide-y divide-[var(--border-subtle)] text-xs font-mono-tabular">
              {COMMON_CONVERSIONS.map((row) => {
                const tomanUnit = rates[row.from]?.toman;
                const conv = tomanUnit ? convertTomanToDisplayUnit(tomanUnit * row.amt, unit, usdToman) : null;
                return (
                  <div key={row.labelKey} className="py-2.5 flex items-center justify-between gap-3">
                    <span className="text-[var(--text-secondary)]">{t(lang, row.labelKey)}</span>
                    <strong className="text-[var(--text-primary)] whitespace-nowrap">
                      {conv && conv.value !== null
                        ? `${formatNumber(conv.value, lang, conv.decimals)} ${unitLabel}`
                        : '--'}
                    </strong>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
