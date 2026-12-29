import { MotionConfig } from 'motion/react';
import { CommandPalette } from '@/components/crafted/CommandPalette';
import { LiquidGlassDock } from '@/components/crafted/LiquidGlassDock';
import { FooterBar } from '@/components/FooterBar';
import { HeaderBar } from '@/components/HeaderBar';
import { AppProvider, useApp } from '@/context/AppContext';
import { t } from '@/lib/i18n';
import { AdminConsolePage } from '@/pages/admin/AdminConsolePage';
import { ArbitragePage } from '@/pages/ArbitragePage';
import { CalculatorPage } from '@/pages/CalculatorPage';
import { EmbedTickerPage } from '@/pages/EmbedTickerPage';
import { MarketStagePage } from '@/pages/MarketStagePage';
import { SourcesPage } from '@/pages/SourcesPage';

function AppShell() {
  const { route, lang } = useApp();

  if (route.kind === 'admin') {
    return <AdminConsolePage />;
  }

  if (route.kind === 'embed') {
    return <EmbedTickerPage />;
  }

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <a href="#main-content" className="skip-link">
        {t(lang, 'skipToContent')}
      </a>

      <HeaderBar />

      <main id="main-content" className="flex-1">
        {route.kind === 'markets' && <MarketStagePage />}
        {route.kind === 'arbitrage' && <ArbitragePage />}
        {route.kind === 'calculator' && <CalculatorPage />}
        {route.kind === 'sources' && <SourcesPage />}
      </main>

      <FooterBar />
      <LiquidGlassDock />
      <CommandPalette />
    </div>
  );
}

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AppProvider>
        <AppShell />
      </AppProvider>
    </MotionConfig>
  );
}
