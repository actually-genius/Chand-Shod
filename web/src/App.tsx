import { lazy, Suspense } from 'react';
import { LiquidGlassDock } from '@/components/crafted/LiquidGlassDock';
import { FooterBar } from '@/components/FooterBar';
import { HeaderBar } from '@/components/HeaderBar';
import { AppProvider, useApp } from '@/context/AppContext';
import { t } from '@/lib/i18n';
import {
  loadAdminConsolePage,
  loadArbitragePage,
  loadCalculatorPage,
  loadCommandPalette,
  loadEmbedTickerPage,
  loadSourcesPage,
} from '@/lib/routePreload';
import { MarketStagePage } from '@/pages/MarketStagePage';

const AdminConsolePage = lazy(loadAdminConsolePage);
const ArbitragePage = lazy(loadArbitragePage);
const CalculatorPage = lazy(loadCalculatorPage);
const SourcesPage = lazy(loadSourcesPage);
const EmbedTickerPage = lazy(loadEmbedTickerPage);
const CommandPalette = lazy(loadCommandPalette);

function RouteFallback() {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-14 flex items-center justify-center" role="status" aria-live="polite">
      <div className="w-7 h-7 rounded-full border-2 border-[var(--accent)] border-t-transparent animate-spin" />
    </div>
  );
}

function AppShell() {
  const { route, lang, cmdOpen } = useApp();

  if (route.kind === 'admin') {
    return (
      <Suspense fallback={<RouteFallback />}>
        <AdminConsolePage />
      </Suspense>
    );
  }

  if (route.kind === 'embed') {
    return (
      <Suspense fallback={<div className="min-h-[72px] bg-[var(--bg-canvas)]" />}>
        <EmbedTickerPage />
      </Suspense>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <a href="#main-content" className="skip-link">
        {t(lang, 'skipToContent')}
      </a>

      <HeaderBar />

      <main id="main-content" className="flex-1">
        {route.kind === 'markets' ? (
          <MarketStagePage />
        ) : (
          <Suspense fallback={<RouteFallback />}>
            {route.kind === 'arbitrage' ? <ArbitragePage /> : null}
            {route.kind === 'calculator' ? <CalculatorPage /> : null}
            {route.kind === 'sources' ? <SourcesPage /> : null}
          </Suspense>
        )}
      </main>

      <FooterBar />
      <LiquidGlassDock />
      {cmdOpen ? (
        <Suspense fallback={null}>
          <CommandPalette />
        </Suspense>
      ) : null}
    </div>
  );
}

export function App() {
  return (
    <AppProvider>
      <AppShell />
    </AppProvider>
  );
}
