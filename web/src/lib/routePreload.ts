export const loadAdminConsolePage = () =>
  import('@/pages/admin/AdminConsolePage').then((m) => ({ default: m.AdminConsolePage }));
export const loadArbitragePage = () =>
  import('@/pages/ArbitragePage').then((m) => ({ default: m.ArbitragePage }));
export const loadCalculatorPage = () =>
  import('@/pages/CalculatorPage').then((m) => ({ default: m.CalculatorPage }));
export const loadSourcesPage = () =>
  import('@/pages/SourcesPage').then((m) => ({ default: m.SourcesPage }));
export const loadEmbedTickerPage = () =>
  import('@/pages/EmbedTickerPage').then((m) => ({ default: m.EmbedTickerPage }));
export const loadCommandPalette = () =>
  import('@/components/crafted/CommandPalette').then((m) => ({ default: m.CommandPalette }));

export function preloadRoute(id: 'markets' | 'arbitrage' | 'calculator' | 'sources' | 'cmd'): void {
  if (id === 'arbitrage') void loadArbitragePage();
  else if (id === 'calculator') void loadCalculatorPage();
  else if (id === 'sources') void loadSourcesPage();
  else if (id === 'cmd') void loadCommandPalette();
}
