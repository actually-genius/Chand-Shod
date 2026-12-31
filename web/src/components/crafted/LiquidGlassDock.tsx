import { ArrowLeftRight, BarChart3, Calculator, Code2, Radio, Search } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useApp } from '@/context/AppContext';
import { t } from '@/lib/i18n';
import { preloadRoute } from '@/lib/routePreload';

interface PillRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

// Refractive Liquid Glass navigation dock with zero-dependency sliding active pill.
// Mobile (<640px): 5 clearly labeled thumb-friendly destinations; Tablet/Desktop (>=640px): sleek floating pill dock.
export function LiquidGlassDock() {
  const { route, navigate, lang, setCmdOpen } = useApp();
  const dockRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Record<string, HTMLAnchorElement | null>>({});
  const routeKindRef = useRef<string>(route.kind);
  const lastRouteRef = useRef<string>(route.kind);
  const lastDockWidthRef = useRef<number>(0);
  const hasMeasuredRef = useRef(false);

  const [pill, setPill] = useState<PillRect | null>(null);
  const [animatePill, setAnimatePill] = useState(false);

  const items = [
    { id: 'markets', href: '/', label: t(lang, 'navMarkets'), short: t(lang, 'navMarkets'), icon: BarChart3 },
    { id: 'arbitrage', href: '/arbitrage', label: t(lang, 'navArbitrage'), short: t(lang, 'navArbitrageShort'), icon: ArrowLeftRight },
    { id: 'calculator', href: '/calculator', label: t(lang, 'navCalculator'), short: t(lang, 'navCalculatorShort'), icon: Calculator },
    { id: 'sources', href: '/sources', label: t(lang, 'navSources'), short: t(lang, 'navSources'), icon: Radio },
  ] as const;

  const measureActivePill = useCallback((shouldAnimate: boolean) => {
    const activeEl = itemRefs.current[routeKindRef.current];
    if (!activeEl) {
      setPill(null);
      return;
    }
    const next: PillRect = {
      left: activeEl.offsetLeft,
      top: activeEl.offsetTop,
      width: activeEl.offsetWidth,
      height: activeEl.offsetHeight,
    };
    setAnimatePill(shouldAnimate && hasMeasuredRef.current);
    setPill((prev) =>
      prev &&
      prev.left === next.left &&
      prev.top === next.top &&
      prev.width === next.width &&
      prev.height === next.height
        ? prev
        : next,
    );
    hasMeasuredRef.current = true;
  }, []);

  useLayoutEffect(() => {
    routeKindRef.current = route.kind;
    const routeChanged = lastRouteRef.current !== route.kind;
    lastRouteRef.current = route.kind;
    measureActivePill(routeChanged);
  }, [route.kind, lang, measureActivePill]);

  useEffect(() => {
    const dockEl = dockRef.current;
    if (!dockEl) return;
    lastDockWidthRef.current = dockEl.offsetWidth;

    const handleResize = () => measureActivePill(false);
    window.addEventListener('resize', handleResize);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => {
        const nextWidth = dockEl.offsetWidth;
        if (nextWidth !== lastDockWidthRef.current) {
          lastDockWidthRef.current = nextWidth;
          measureActivePill(false);
        }
      });
      observer.observe(dockEl);
    }

    let cancelled = false;
    if (document.fonts) {
      void document.fonts.ready.then(() => {
        if (!cancelled) measureActivePill(false);
      });
    }

    return () => {
      cancelled = true;
      window.removeEventListener('resize', handleResize);
      observer?.disconnect();
    };
  }, [measureActivePill]);

  return (
    <nav
      aria-label={t(lang, 'ariaPrimaryNav')}
      className="fixed bottom-3 sm:bottom-4 left-1/2 -translate-x-1/2 z-30 w-[calc(100vw-1.25rem)] max-w-[420px] sm:w-auto sm:max-w-[calc(100vw-2rem)]"
      style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
    >
      <div
        ref={dockRef}
        className="relative liquid-glass-dock rounded-2xl sm:rounded-full px-1.5 py-1.5 grid grid-cols-5 sm:flex items-center gap-1"
      >
        {pill ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-0 left-0 rounded-xl sm:rounded-full bg-[var(--accent)]"
            style={{
              width: `${pill.width}px`,
              height: `${pill.height}px`,
              transform: `translate3d(${pill.left}px, ${pill.top}px, 0)`,
              transition: animatePill
                ? 'transform 280ms cubic-bezier(0.34, 1.32, 0.64, 1), width 280ms cubic-bezier(0.34, 1.32, 0.64, 1)'
                : 'none',
              willChange: 'transform, width',
            }}
          />
        ) : null}

        {items.map((item) => {
          const active = route.kind === item.id;
          const Icon = item.icon;
          return (
            <a
              key={item.id}
              ref={(node) => {
                itemRefs.current[item.id] = node;
              }}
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
              {active && !pill ? (
                <span
                  className="absolute inset-0 rounded-xl sm:rounded-full bg-[var(--accent)]"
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
