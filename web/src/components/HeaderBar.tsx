import { Code2, Moon, SlidersHorizontal, Sun, Volume2, VolumeX, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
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

  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  const healthy = market?.sourcesSummary.healthy ?? 0;
  const total = market?.sourcesSummary.total ?? 25;
  const stale = Boolean(market?.stale);

  useEffect(() => {
    if (!mobileSheetOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileSheetOpen(false);
        triggerRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileSheetOpen]);

  const closeSheet = () => {
    setMobileSheetOpen(false);
    triggerRef.current?.focus();
  };

  return (
    <>
      {/* Compact single-row sticky header on mobile (56px), full utility bar on tablet/desktop */}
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
              aria-label="Display currency unit"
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
              aria-label={lang === 'en' ? 'Switch to Persian' : 'Switch to English'}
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

            <button
              ref={triggerRef}
              type="button"
              onClick={() => setMobileSheetOpen(true)}
              aria-expanded={mobileSheetOpen}
              aria-haspopup="dialog"
              aria-label={t(lang, 'mobileOptions')}
              className="min-w-[44px] min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] active:bg-[var(--bg-hover)] inline-flex items-center justify-center text-[var(--accent)]"
            >
              <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Bottom Sheet for Unit Switcher, Sound Toggle & API Docs */}
      {mobileSheetOpen && (
        <div
          className="fixed inset-0 z-50 sm:hidden flex items-end bg-black/65"
          role="dialog"
          aria-modal="true"
          aria-label={t(lang, 'mobileOptions')}
          onClick={(e) => {
            if (e.target === e.currentTarget) closeSheet();
          }}
        >
          <div
            className="w-full rounded-t-3xl border-t border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 space-y-5"
            style={{ paddingBottom: 'calc(1.5rem + env(safe-area-inset-bottom, 0px))' }}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[var(--text-primary)]">{t(lang, 'mobileOptions')}</h2>
              <button
                type="button"
                onClick={closeSheet}
                aria-label={t(lang, 'close')}
                className="min-w-[44px] min-h-[44px] rounded-xl border border-[var(--border-subtle)] inline-flex items-center justify-center text-[var(--text-secondary)]"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-2">
              <span className="block text-xs font-medium text-[var(--text-secondary)]">
                {lang === 'fa' ? 'واحد نمایش قیمت‌ها' : 'Display currency unit'}
              </span>
              <div className="grid grid-cols-3 gap-2" role="group" aria-label="Display currency unit">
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
                      className="min-h-[46px] rounded-xl border text-xs font-bold transition-colors"
                      style={{
                        backgroundColor: active ? 'var(--accent)' : 'var(--bg-canvas)',
                        borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                        color: active ? 'var(--accent-ink)' : 'var(--text-primary)',
                      }}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={toggleSound}
                aria-pressed={soundEnabled}
                className="min-h-[48px] px-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-xs font-semibold inline-flex items-center justify-center gap-2"
                style={{ color: soundEnabled ? 'var(--accent)' : 'var(--text-primary)' }}
              >
                {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                <span>{soundEnabled ? t(lang, 'soundOn') : t(lang, 'soundOff')}</span>
              </button>

              <a
                href="/docs"
                className="min-h-[48px] px-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center justify-center gap-2"
              >
                <Code2 className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
                <span>{t(lang, 'navDocs')}</span>
              </a>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
