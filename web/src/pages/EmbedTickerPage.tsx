import { useApp } from '@/context/AppContext';
import { formatDelta, formatNumber, getRateInDisplayUnit } from '@/lib/format';

export function EmbedTickerPage() {
  const { market, lang, unit } = useApp();
  const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams();
  const symbolsParam = params.get('symbols') || 'USD,USDT,BTC,GERAM18,SEKEE';
  const requested = Array.from(
    new Set(
      symbolsParam
        .split(',')
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean),
    ),
  );

  const rates = market?.rates ?? {};
  const usdToman = rates.USD?.toman ?? rates.USDT?.toman ?? null;

  return (
    <main className="p-2.5 bg-[var(--bg-canvas)] min-h-[72px] flex items-center" dir={lang === 'fa' ? 'rtl' : 'ltr'}>
      <div className="w-full flex flex-wrap sm:flex-nowrap items-center gap-2 sm:gap-2.5 sm:overflow-x-auto no-scrollbar">
        <a
          href="/"
          target="_blank"
          rel="noopener noreferrer"
          className="text-xs font-bold text-[var(--accent)] whitespace-nowrap pe-2 sm:border-e sm:border-[var(--border-subtle)] shrink-0"
        >
          {lang === 'fa' ? 'چند شد؟' : 'Chand Shod?'}
        </a>
        {requested.map((code) => {
          const item = rates[code];
          if (!item) return null;
          const disp = getRateInDisplayUnit(item, unit, usdToman);
          const delta = formatDelta(item.change_percent, lang);
          return (
            <div
              key={code}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] whitespace-nowrap text-xs font-mono-tabular shrink-0"
            >
              <span className="font-bold text-[var(--text-primary)]">{code}</span>
              <span className="font-semibold text-[var(--text-primary)]">
                {formatNumber(disp.value, lang, disp.decimals)}
              </span>
              <span
                dir="ltr"
                className="inline-block"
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
            </div>
          );
        })}
      </div>
    </main>
  );
}
