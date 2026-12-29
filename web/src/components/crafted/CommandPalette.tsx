import { Command } from 'cmdk';
import { ArrowLeftRight, BarChart3, Calculator, Code2, Radio, Search, X } from 'lucide-react';
import { useEffect } from 'react';
import { useApp } from '@/context/AppContext';
import { formatNumber, getRateInDisplayUnit } from '@/lib/format';
import { t } from '@/lib/i18n';

export function CommandPalette() {
  const { cmdOpen, setCmdOpen, market, sources, lang, unit, navigate } = useApp();

  useEffect(() => {
    if (!cmdOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCmdOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [cmdOpen, setCmdOpen]);

  if (!cmdOpen) return null;

  const usdToman = market?.rates.USD?.toman ?? market?.rates.USDT?.toman ?? null;
  const rateList = market ? Object.values(market.rates) : [];

  const go = (path: string) => {
    setCmdOpen(false);
    navigate(path);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] px-4 bg-black/65"
      role="dialog"
      aria-modal="true"
      aria-label={t(lang, 'navSearch')}
      onClick={(e) => {
        if (e.target === e.currentTarget) setCmdOpen(false);
      }}
    >
      <Command
        label={t(lang, 'navSearch')}
        className="w-full max-w-xl rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xl overflow-hidden"
      >
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-[var(--border-subtle)]">
          <Search className="w-4 h-4 text-[var(--text-secondary)] shrink-0" aria-hidden="true" />
          <Command.Input
            autoFocus
            placeholder={t(lang, 'cmdPlaceholder')}
            className="w-full bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setCmdOpen(false)}
            aria-label={t(lang, 'close')}
            className="min-w-[36px] min-h-[36px] rounded-lg inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <Command.List className="max-h-[60vh] overflow-y-auto p-2 space-y-2">
          <Command.Empty className="py-8 text-center text-xs text-[var(--text-secondary)]">
            {t(lang, 'cmdEmpty')}
          </Command.Empty>

          <Command.Group
            heading={t(lang, 'cmdGroupPages')}
            className="[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:text-[var(--text-secondary)]"
          >
            <Command.Item
              value="markets overview prices بازارها"
              onSelect={() => go('/')}
              className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm cursor-pointer"
            >
              <BarChart3 className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
              <span>{t(lang, 'navMarkets')}</span>
            </Command.Item>
            <Command.Item
              value="arbitrage spread best rate آربیتراژ"
              onSelect={() => go('/arbitrage')}
              className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm cursor-pointer"
            >
              <ArrowLeftRight className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
              <span>{t(lang, 'arbitrageTitle')}</span>
            </Command.Item>
            <Command.Item
              value="calculator coin bubble حباب سکه"
              onSelect={() => go('/calculator')}
              className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm cursor-pointer"
            >
              <Calculator className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
              <span>{t(lang, 'calcTitle')}</span>
            </Command.Item>
            <Command.Item
              value="sources health status منابع صرافی"
              onSelect={() => go('/sources')}
              className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm cursor-pointer"
            >
              <Radio className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
              <span>{t(lang, 'sourcesTitle')}</span>
            </Command.Item>
            <Command.Item
              value="api docs scalar openapi مستندات"
              onSelect={() => go('/docs')}
              className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm cursor-pointer"
            >
              <Code2 className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
              <span>{t(lang, 'footerDocs')}</span>
            </Command.Item>
          </Command.Group>

          {rateList.length > 0 && (
            <Command.Group
              heading={t(lang, 'cmdGroupAssets')}
              className="[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:text-[var(--text-secondary)]"
            >
              {rateList.map((r) => {
                const disp = getRateInDisplayUnit(r, unit, usdToman);
                return (
                  <Command.Item
                    key={r.code}
                    value={`${r.code} ${r.name_en} ${r.name} ${r.category}`}
                    onSelect={() => go(`/asset/${r.code}`)}
                    className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-sm cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="font-mono-tabular text-xs font-bold px-2 py-0.5 rounded bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--accent)]">
                        {r.code}
                      </span>
                      <span className="truncate">{lang === 'fa' ? r.name : r.name_en}</span>
                    </div>
                    <span className="font-mono-tabular text-xs text-[var(--text-secondary)] shrink-0">
                      {formatNumber(disp.value, lang, disp.decimals)}{' '}
                      {lang === 'fa' ? disp.suffixFa : disp.suffixEn}
                    </span>
                  </Command.Item>
                );
              })}
            </Command.Group>
          )}

          {sources.length > 0 && (
            <Command.Group
              heading={t(lang, 'cmdGroupSources')}
              className="[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:text-[var(--text-secondary)]"
            >
              {sources.map((s) => (
                <Command.Item
                  key={s.id}
                  value={`${s.id} ${s.name} ${s.nameFa} ${s.category}`}
                  onSelect={() => go('/sources')}
                  className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl text-sm cursor-pointer"
                >
                  <span>{lang === 'fa' ? s.nameFa : s.name}</span>
                  <span className="text-xs font-mono-tabular text-[var(--text-secondary)]">
                    {s.latencyMs ? `${s.latencyMs}ms` : s.state}
                  </span>
                </Command.Item>
              ))}
            </Command.Group>
          )}
        </Command.List>
      </Command>
    </div>
  );
}
