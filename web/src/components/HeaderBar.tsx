import { Code2, Moon, SlidersHorizontal, Sun, Volume2, VolumeX } from 'lucide-react';
import { useState } from 'react';
import { AnchoredMenu, AnchoredMenuItem } from '@/components/ui';
import { useApp } from '@/context/AppContext';
import { formatNumber } from '@/lib/format';
import { t } from '@/lib/i18n';
import type { DisplayUnit } from '@/types/market';

const UNITS: DisplayUnit[] = ['toman', 'rial', 'usd'];

export function HeaderBar() {
  const {
    navigate,
    lang,
    toggleLang,
    theme,
    toggleTheme,
    unit,
    setUnit,
    soundEnabled,
    toggleSound,
    market,
  } = useApp();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const healthy = market?.sourcesSummary.healthy ?? 0;
  const total = market?.sourcesSummary.total ?? 25;
  const stale = Boolean(market?.stale);

  return (
    <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/95 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2">
          {/* Left: Brand + Live Source Health */}
          <div className="flex items-center gap-1.5 sm:gap-3 min-w-0">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                navigate('/');
              }}
              className="inline-flex items-center gap-1.5 sm:gap-2 text-[var(--text-primary)] no-underline min-h-[44px] shrink-0"
            >
              <span
                className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-[var(--accent)] text-[var(--accent-ink)] inline-flex items-center justify-center shrink-0"
                aria-hidden="true"
              >
                <svg
                  className="w-4 h-4 sm:w-[18px] sm:h-[18px]"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
                </svg>
              </span>
              <span className="font-bold text-sm sm:text-lg tracking-tight whitespace-nowrap">
                {t(lang, 'brand')}
              </span>
            </a>

            <a
              href="/sources"
              onClick={(e) => {
                e.preventDefault();
                navigate('/sources');
              }}
              aria-label={t(lang, 'sourcesHealthy', { healthy, total })}
              className="inline-flex items-center gap-1 sm:gap-1.5 min-h-[32px] sm:min-h-[34px] px-2 sm:px-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-[11px] sm:text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors shrink-0"
            >
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: stale ? 'var(--accent)' : 'var(--up)' }}
                aria-hidden="true"
              />
              <span className="tabular-nums font-medium md:hidden">
                {formatNumber(healthy, lang)}/{formatNumber(total, lang)}
              </span>
              <span className="tabular-nums font-medium hidden md:inline">
                {stale
                  ? t(lang, 'staleBadge')
                  : t(lang, 'sourcesHealthy', {
                      healthy: formatNumber(healthy, lang),
                      total: formatNumber(total, lang),
                    })}
              </span>
            </a>
          </div>

          {/* Right Controls: Desktop/Tablet Full Controls */}
          <div className="hidden sm:flex items-center gap-2">
            <div
              role="group"
              aria-label={t(lang, 'ariaUnitGroup')}
              className="inline-flex items-center p-0.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
            >
              {UNITS.map((u) => {
                const active = unit === u;
                const label =
                  u === 'toman'
                    ? t(lang, 'unitToman')
                    : u === 'rial'
                      ? t(lang, 'unitRial')
                      : t(lang, 'unitUsd');
                return (
                  <button
                    key={u}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setUnit(u)}
                    className="min-h-[38px] px-3 rounded-lg text-xs font-semibold transition-colors"
                    style={{
                      backgroundColor: active ? 'var(--bg-elevated)' : 'transparent',
                      color: active ? 'var(--accent)' : 'var(--text-secondary)',
                    }}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={toggleSound}
              aria-pressed={soundEnabled}
              aria-label={soundEnabled ? t(lang, 'soundOn') : t(lang, 'soundOff')}
              title={soundEnabled ? t(lang, 'soundOn') : t(lang, 'soundOff')}
              className="min-w-[44px] min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] inline-flex items-center justify-center transition-colors"
              style={{ color: soundEnabled ? 'var(--accent)' : 'var(--text-secondary)' }}
            >
              {soundEnabled ? (
                <Volume2 className="w-4 h-4" aria-hidden="true" />
              ) : (
                <VolumeX className="w-4 h-4" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={toggleLang}
              className="min-h-[44px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-xs font-semibold text-[var(--text-primary)] transition-colors"
            >
              {t(lang, 'switchLang')}
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? t(lang, 'switchLight') : t(lang, 'switchDark')}
              className="min-w-[44px] min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] inline-flex items-center justify-center text-[var(--text-primary)] transition-colors"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Moon className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
          </div>

          {/* Right Controls: Mobile Single-Row Compact Controls (Zero overlap even on 360px phones) */}
          <div className="flex sm:hidden items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={toggleLang}
              aria-label={t(lang, 'switchLangAria')}
              className="min-w-[44px] min-h-[44px] px-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] active:bg-[var(--bg-hover)] text-xs font-semibold text-[var(--text-primary)]"
            >
              {lang === 'en' ? 'فا' : 'EN'}
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? t(lang, 'switchLight') : t(lang, 'switchDark')}
              className="min-w-[44px] min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] active:bg-[var(--bg-hover)] inline-flex items-center justify-center text-[var(--text-primary)]"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Moon className="w-4 h-4" aria-hidden="true" />
              )}
            </button>

            <AnchoredMenu
              open={mobileMenuOpen}
              onOpenChange={setMobileMenuOpen}
              ariaLabel={t(lang, 'mobileOptions')}
              align="end"
              menuWidthPx={268}
              menuHeightEstimatePx={204}
              trigger={(triggerProps) => (
                <button
                  {...triggerProps}
                  type="button"
                  aria-label={t(lang, 'mobileOptions')}
                  className={`min-w-[44px] min-h-[44px] rounded-xl border bg-[var(--bg-surface)] active:bg-[var(--bg-hover)] inline-flex items-center justify-center text-[var(--accent)] transition-colors ${
                    mobileMenuOpen
                      ? 'border-[var(--accent)] ring-2 ring-[var(--accent)]/20'
                      : 'border-[var(--border-subtle)]'
                  }`}
                >
                  <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
            >
              <div className="px-2 pt-1.5 pb-2 space-y-2">
                <span className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                  {t(lang, 'ariaUnitGroup')}
                </span>
                <div
                  className="grid grid-cols-3 gap-1 p-0.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/80"
                  role="group"
                  aria-label={t(lang, 'ariaUnitGroup')}
                >
                  {UNITS.map((u) => {
                    const active = unit === u;
                    const label =
                      u === 'toman'
                        ? t(lang, 'unitToman')
                        : u === 'rial'
                          ? t(lang, 'unitRial')
                          : t(lang, 'unitUsd');
                    return (
                      <button
                        key={u}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setUnit(u)}
                        className="min-h-[38px] rounded-lg text-xs font-bold transition-colors"
                        style={{
                          backgroundColor: active ? 'var(--accent)' : 'transparent',
                          color: active ? 'var(--accent-ink)' : 'var(--text-primary)',
                        }}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="border-t border-[var(--border-subtle)] my-1" role="separator" />

              <AnchoredMenuItem
                icon={
                  soundEnabled ? (
                    <Volume2 className="w-4 h-4 text-[var(--accent)]" />
                  ) : (
                    <VolumeX className="w-4 h-4 text-[var(--text-secondary)]" />
                  )
                }
                tone={soundEnabled ? 'accent' : 'default'}
                onClick={() => {
                  toggleSound();
                  setMobileMenuOpen(false);
                }}
              >
                {soundEnabled ? t(lang, 'soundOn') : t(lang, 'soundOff')}
              </AnchoredMenuItem>

              <AnchoredMenuItem
                href="/docs"
                icon={<Code2 className="w-4 h-4 text-[var(--accent)]" />}
                onClick={() => setMobileMenuOpen(false)}
              >
                {t(lang, 'navDocs')}
              </AnchoredMenuItem>
            </AnchoredMenu>
          </div>
        </div>
      </header>
  );
}
