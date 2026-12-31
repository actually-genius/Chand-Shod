import { ArrowLeftRight, BarChart3, Calculator, Code2, Radio, Search } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { t } from '@/lib/i18n';
import { preloadRoute } from '@/lib/routePreload';

// Strictly 1 dose-capped refractive Liquid Glass navigation dock (antislop R-10).
// Mobile (<640px): 5 clearly labeled thumb-friendly destinations; Tablet/Desktop (>=640px): sleek floating pill dock.
export function LiquidGlassDock() {
  const { route, navigate, lang, setCmdOpen } = useApp();

  const items = [
    { id: 'markets', href: '/', label: t(lang, 'navMarkets'), short: t(lang, 'navMarkets'), icon: BarChart3 },
    { id: 'arbitrage', href: '/arbitrage', label: t(lang, 'navArbitrage'), short: t(lang, 'navArbitrageShort'), icon: ArrowLeftRight },
    { id: 'calculator', href: '/calculator', label: t(lang, 'navCalculator'), short: t(lang, 'navCalculatorShort'), icon: Calculator },
    { id: 'sources', href: '/sources', label: t(lang, 'navSources'), short: t(lang, 'navSources'), icon: Radio },
  ] as const;

  return (
    <nav
      aria-label={t(lang, 'ariaPrimaryNav')}
      className="fixed bottom-3 sm:bottom-4 left-1/2 -translate-x-1/2 z-30 w-[calc(100vw-1.25rem)] max-w-[420px] sm:w-auto sm:max-w-[calc(100vw-2rem)]"
      style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
    >
      <div className="liquid-glass-dock rounded-2xl sm:rounded-full px-1.5 py-1.5 grid grid-cols-5 sm:flex items-center gap-1">
        {items.map((item) => {
          const active = route.kind === item.id;
          const Icon = item.icon;
          return (
            <a
              key={item.id}
              href={item.href}
              onMouseEnter={() => preloadRoute(item.id)}
              onFocus={() => preloadRoute(item.id)}
              onClick={(e) => {
                e.preventDefault();
                navigate(item.href);
              }}
              aria-current={active ? 'page' : undefined}
              className="relative min-w-[44px] min-h-[50px] sm:min-h-[44px] px-1.5 sm:px-3.5 rounded-xl sm:rounded-full flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 text-[10px] sm:text-xs font-semibold whitespace-nowrap transition-colors"
              style={{ color: active ? 'var(--accent-ink)' : 'var(--text-primary)' }}
            >
              {active ? (
                <span
                  className="absolute inset-0 rounded-xl sm:rounded-full bg-[var(--accent)] transition-opacity duration-200"
                  aria-hidden="true"
                />
              ) : null}
              <Icon className="w-4 h-4 relative z-10 shrink-0" aria-hidden="true" />
              <span className="relative z-10 sm:hidden leading-tight">{item.short}</span>
              <span className="relative z-10 hidden sm:inline">{item.label}</span>
            </a>
          );
        })}

        <span className="hidden sm:block w-px h-5 bg-[var(--border-strong)] mx-0.5 shrink-0" aria-hidden="true" />

        <a
          href="/docs"
          aria-label={t(lang, 'navDocs')}
          className="hidden sm:inline-flex min-w-[44px] min-h-[44px] px-3 rounded-full items-center justify-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] whitespace-nowrap transition-colors"
        >
          <Code2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span className="hidden md:inline">{t(lang, 'navDocs')}</span>
        </a>

        <button
          type="button"
          onMouseEnter={() => preloadRoute('cmd')}
          onFocus={() => preloadRoute('cmd')}
          onClick={() => setCmdOpen(true)}
          aria-label={t(lang, 'navSearch')}
          className="min-w-[44px] min-h-[50px] sm:min-h-[44px] px-1.5 sm:px-3 rounded-xl sm:rounded-full flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 text-[10px] sm:text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] whitespace-nowrap transition-colors"
        >
          <Search className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span className="sm:hidden leading-tight">{t(lang, 'navSearch')}</span>
          <kbd className="hidden sm:inline font-mono-tabular text-[11px] px-1.5 py-0.5 rounded border border-[var(--border-strong)]">
            ⌘K
          </kbd>
        </button>
      </div>
    </nav>
  );
}
