import { useApp } from '@/context/AppContext';
import { t } from '@/lib/i18n';

export function FooterBar() {
  const { lang, navigate } = useApp();

  return (
    <footer
      className="border-t border-[var(--border-subtle)] mt-10 sm:mt-14"
      style={{ paddingBottom: 'calc(6.25rem + env(safe-area-inset-bottom, 0px))' }}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-7 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[var(--text-secondary)]">
        <p className="max-w-xl leading-relaxed">{t(lang, 'footerDisclaimer')}</p>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 shrink-0">
          <a
            href="/docs"
            className="hover:text-[var(--text-primary)] underline-offset-4 hover:underline min-h-[44px] inline-flex items-center"
          >
            {t(lang, 'footerDocs')}
          </a>
          <a
            href="/sources"
            onClick={(e) => {
              e.preventDefault();
              navigate('/sources');
            }}
            className="hover:text-[var(--text-primary)] underline-offset-4 hover:underline min-h-[44px] inline-flex items-center"
          >
            {t(lang, 'footerSources')}
          </a>
          <a
            href="/admin"
            onClick={(e) => {
              e.preventDefault();
              navigate('/admin');
            }}
            className="hover:text-[var(--text-primary)] underline-offset-4 hover:underline min-h-[44px] inline-flex items-center opacity-75 hover:opacity-100"
          >
            {t(lang, 'footerAdmin')}
          </a>
        </div>
      </div>
    </footer>
  );
}
