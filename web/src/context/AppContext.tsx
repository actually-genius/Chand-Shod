import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { playTactileTick } from '@/lib/tactileAudio';
import type { DisplayUnit, Lang, MarketBundle, ProviderStatus, Theme } from '@/types/market';

export type AppRoute =
  | { kind: 'markets'; symbol?: string }
  | { kind: 'arbitrage' }
  | { kind: 'calculator' }
  | { kind: 'sources' }
  | { kind: 'embed' }
  | { kind: 'admin' };

export function parseRoute(pathname: string): AppRoute {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/admin' || clean.startsWith('/admin/')) return { kind: 'admin' };
  if (clean === '/arbitrage') return { kind: 'arbitrage' };
  if (clean === '/calculator') return { kind: 'calculator' };
  if (clean === '/sources') return { kind: 'sources' };
  if (clean === '/embed') return { kind: 'embed' };
  if (clean.startsWith('/asset/')) {
    const sym = decodeURIComponent(clean.slice('/asset/'.length)).trim().toUpperCase();
    return { kind: 'markets', symbol: sym || undefined };
  }
  return { kind: 'markets' };
}

interface AppContextValue {
  route: AppRoute;
  navigate: (to: string) => void;
  theme: Theme;
  toggleTheme: () => void;
  lang: Lang;
  toggleLang: () => void;
  unit: DisplayUnit;
  setUnit: (unit: DisplayUnit) => void;
  soundEnabled: boolean;
  toggleSound: () => void;
  pinnedCodes: string[];
  togglePin: (code: string) => void;
  cmdOpen: boolean;
  setCmdOpen: (open: boolean) => void;
  market: MarketBundle | null;
  sources: ProviderStatus[];
  loading: boolean;
  error: string | null;
  sseConnected: boolean;
  refreshMarket: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

function detectIsDaemonRuntime(): boolean {
  if (typeof document === 'undefined') return false;
  return document.querySelector('meta[name="cs-runtime"]')?.getAttribute('content') === 'daemon';
}

function detectInitialLang(): Lang {
  if (typeof window === 'undefined') return 'en';
  const params = new URLSearchParams(window.location.search);
  const q = params.get('lang');
  if (q === 'fa' || q === 'en') return q;
  const saved = localStorage.getItem('cs_lang');
  if (saved === 'fa' || saved === 'en') return saved;
  return (navigator.language || '').toLowerCase().startsWith('fa') ? 'fa' : 'en';
}

function detectInitialTheme(): Theme {
  if (typeof window === 'undefined') return 'dark';
  const params = new URLSearchParams(window.location.search);
  const q = params.get('theme');
  if (q === 'light' || q === 'dark') return q;
  const saved = localStorage.getItem('cs_theme');
  return saved === 'light' || saved === 'dark' ? saved : 'dark';
}

function loadPinned(): string[] {
  if (typeof window === 'undefined') return ['USD', 'USDT', 'BTC', 'GERAM18', 'SEKEE'];
  try {
    const raw = localStorage.getItem('cs_pinned');
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) return arr.filter((x): x is string => typeof x === 'string');
    }
  } catch {}
  return ['USD', 'USDT', 'BTC', 'GERAM18', 'SEKEE'];
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [pathname, setPathname] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/',
  );
  const [theme, setTheme] = useState<Theme>(detectInitialTheme);
  const [lang, setLang] = useState<Lang>(detectInitialLang);
  const [unit, setUnitState] = useState<DisplayUnit>(() => {
    if (typeof window === 'undefined') return 'toman';
    const q = new URLSearchParams(window.location.search).get('unit');
    if (q === 'toman' || q === 'rial' || q === 'usd') return q;
    const saved = localStorage.getItem('cs_unit');
    return saved === 'toman' || saved === 'rial' || saved === 'usd' ? saved : 'toman';
  });
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem('cs_sound') === '1';
  });
  const [pinnedCodes, setPinnedCodes] = useState<string[]>(loadPinned);
  const [cmdOpen, setCmdOpen] = useState(false);

  const [market, setMarket] = useState<MarketBundle | null>(null);
  const [sources, setSources] = useState<ProviderStatus[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sseConnected, setSseConnected] = useState(false);

  const route = useMemo(() => parseRoute(pathname), [pathname]);
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;
  const lastFetchedMsRef = useRef(0);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('cs_theme', theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.setAttribute('lang', lang);
    document.documentElement.setAttribute('dir', lang === 'fa' ? 'rtl' : 'ltr');
    localStorage.setItem('cs_lang', lang);
  }, [lang]);

  useEffect(() => {
    const onPop = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Global Cmd+K / Ctrl+K listener
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const navigate = useCallback((to: string) => {
    if (to === '/docs') {
      window.location.href = '/docs';
      return;
    }
    if (to !== window.location.pathname) {
      window.history.pushState({}, '', to);
      setPathname(to);
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
    playTactileTick(soundEnabledRef.current, 'tick');
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
    playTactileTick(soundEnabledRef.current, 'tick');
  }, []);

  const toggleLang = useCallback(() => {
    setLang((prev) => (prev === 'en' ? 'fa' : 'en'));
    playTactileTick(soundEnabledRef.current, 'tick');
  }, []);

  const setUnit = useCallback((next: DisplayUnit) => {
    setUnitState(next);
    localStorage.setItem('cs_unit', next);
    playTactileTick(soundEnabledRef.current, 'tick');
  }, []);

  const toggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      localStorage.setItem('cs_sound', next ? '1' : '0');
      if (next) playTactileTick(true, 'select');
      return next;
    });
  }, []);

  const togglePin = useCallback((code: string) => {
    setPinnedCodes((prev) => {
      const next = prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code];
      localStorage.setItem('cs_pinned', JSON.stringify(next));
      return next;
    });
    playTactileTick(soundEnabledRef.current, 'select');
  }, []);

  const refreshMarket = useCallback(async () => {
    try {
      const mRes = await fetch('/api/public/market');
      if (!mRes.ok) throw new Error(`HTTP ${mRes.status}`);
      const mData = (await mRes.json()) as MarketBundle;
      setMarket(mData);
      lastFetchedMsRef.current = Date.now();
      if (Array.isArray(mData.sources)) {
        setSources(mData.sources);
      } else {
        // Fallback for older servers that do not embed sources inside /api/public/market.
        fetch('/api/public/sources')
          .then((r) => (r.ok ? r.json() : null))
          .then((sData: { sources?: ProviderStatus[] } | null) => {
            if (Array.isArray(sData?.sources)) setSources(sData.sources);
          })
          .catch(() => {});
      }
      setError(null);
    } catch (err) {
      setError((err as Error).message || 'Network error');
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshRef = useRef(refreshMarket);
  refreshRef.current = refreshMarket;
  const isAdminRoute = route.kind === 'admin';

  useEffect(() => {
    if (isAdminRoute) {
      setLoading(false);
      return;
    }

    void refreshRef.current();

    // Only keep an open SSE connection on long-lived daemon deployments; on serverless (Vercel)
    // SSE cannot receive cross-instance background pushes and needlessly holds function invocations open.
    let es: EventSource | null = null;
    if (detectIsDaemonRuntime()) {
      try {
        es = new EventSource('/api/public/stream');
        es.addEventListener('connected', (evt) => {
          setSseConnected(true);
          try {
            const payload = JSON.parse((evt as MessageEvent).data) as MarketBundle;
            if (payload?.rates && Object.keys(payload.rates).length > 0) {
              setMarket(payload);
              if (Array.isArray(payload.sources)) setSources(payload.sources);
              lastFetchedMsRef.current = Date.now();
              setLoading(false);
              setError(null);
            }
          } catch {}
        });
        es.addEventListener('rates_updated', (evt) => {
          setSseConnected(true);
          try {
            const payload = JSON.parse((evt as MessageEvent).data) as {
              rates?: MarketBundle['rates'];
              bubbles?: MarketBundle['bubbles'];
              arbitrage?: MarketBundle['arbitrage'];
              sources?: ProviderStatus[];
              stale?: boolean;
              updatedAt?: string;
              timeTehran?: string;
            };
            if (Array.isArray(payload.sources)) setSources(payload.sources);
            if (payload.rates) {
              lastFetchedMsRef.current = Date.now();
              setMarket((prev) => {
                const srcs = payload.sources ?? [];
                const summary = srcs.length
                  ? {
                      total: srcs.length,
                      enabled: srcs.filter((s) => s.enabled).length,
                      healthy: srcs.filter((s) => s.enabled && s.state === 'healthy').length,
                      degraded: srcs.filter((s) => s.enabled && s.state === 'degraded').length,
                      down: srcs.filter((s) => s.enabled && s.state === 'down').length,
                    }
                  : prev?.sourcesSummary ?? { total: 25, enabled: 25, healthy: 0, degraded: 0, down: 0 };
                return {
                  success: true,
                  stale: Boolean(payload.stale),
                  unit: 'toman',
                  updated_at_utc: payload.updatedAt ?? new Date().toISOString(),
                  updated_at_tehran: payload.timeTehran ?? prev?.updated_at_tehran ?? null,
                  sourcesSummary: summary,
                  sources: payload.sources ?? prev?.sources,
                  count: Object.keys(payload.rates!).length,
                  rates: payload.rates!,
                  bubbles: payload.bubbles ?? prev?.bubbles ?? [],
                  arbitrage: payload.arbitrage ?? prev?.arbitrage ?? [],
                };
              });
            }
          } catch {}
        });
        es.onerror = () => {
          setSseConnected(false);
        };
      } catch {
        setSseConnected(false);
      }
    }

    const poll = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      void refreshRef.current();
    }, 30_000);

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastFetchedMsRef.current >= 20_000) {
        void refreshRef.current();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      clearInterval(poll);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      es?.close();
    };
  }, [isAdminRoute]);

  const value = useMemo<AppContextValue>(
    () => ({
      route,
      navigate,
      theme,
      toggleTheme,
      lang,
      toggleLang,
      unit,
      setUnit,
      soundEnabled,
      toggleSound,
      pinnedCodes,
      togglePin,
      cmdOpen,
      setCmdOpen,
      market,
      sources,
      loading,
      error,
      sseConnected,
      refreshMarket,
    }),
    [
      route,
      navigate,
      theme,
      toggleTheme,
      lang,
      toggleLang,
      unit,
      setUnit,
      soundEnabled,
      toggleSound,
      pinnedCodes,
      togglePin,
      cmdOpen,
      setCmdOpen,
      market,
      sources,
      loading,
      error,
      sseConnected,
      refreshMarket,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
