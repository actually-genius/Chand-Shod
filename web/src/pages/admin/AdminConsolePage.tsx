import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Copy,
  Download,
  KeyRound,
  LogOut,
  Moon,
  MoreHorizontal,
  Pencil,
  Radio,
  RefreshCw,
  RotateCcw,
  Shield,
  ShieldOff,
  Sliders,
  Sun,
  Terminal,
  Trash2,
  Upload,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AnchoredMenu, AnchoredMenuItem } from '@/components/ui';
import { useApp } from '@/context/AppContext';
import { formatLatency, formatNumber, formatShortTime } from '@/lib/format';
import { t } from '@/lib/i18n';
import type { AdminConfig, CatalogItemWithState, LogEntry, ProviderStatus, PublicApiKey } from '@/types/market';

type AdminTab = 'keys' | 'sources' | 'catalog' | 'logs';

interface IssuedKeyNotice {
  id: string;
  name: string;
  rawKey: string;
}

export function AdminConsolePage() {
  const { navigate, lang, toggleLang, theme, toggleTheme } = useApp();

  const [checkingAuth, setCheckingAuth] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [isDefaultPassword, setIsDefaultPassword] = useState(false);
  const [storageDriver, setStorageDriver] = useState('sqlite');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loginBusy, setLoginBusy] = useState(false);

  const [tab, setTab] = useState<AdminTab>('keys');
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [scraping, setScraping] = useState(false);

  // Keys state
  const [keys, setKeys] = useState<PublicApiKey[]>([]);
  const [newKeyName, setNewKeyName] = useState('');
  const [newKeyLimit, setNewKeyLimit] = useState('');
  const [newKeyExpires, setNewKeyExpires] = useState('');
  const [newKeyNote, setNewKeyNote] = useState('');
  const [newKeyStream, setNewKeyStream] = useState(true);
  const [newKeyArb, setNewKeyArb] = useState(true);
  const [issuedKey, setIssuedKey] = useState<IssuedKeyNotice | null>(null);
  const [copiedSecret, setCopiedSecret] = useState(false);
  const [editingKey, setEditingKey] = useState<PublicApiKey | null>(null);
  const [openKeyMenuId, setOpenKeyMenuId] = useState<string | null>(null);

  // Sources & Config state
  const [sources, setSources] = useState<ProviderStatus[]>([]);
  const [config, setConfig] = useState<AdminConfig | null>(null);
  const [items, setItems] = useState<CatalogItemWithState[]>([]);
  const [catalogSearch, setCatalogSearch] = useState('');
  const [intervalDraft, setIntervalDraft] = useState('60');
  const [outlierDraft, setOutlierDraft] = useState('15');

  // Logs & Password state
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [logFilter, setLogFilter] = useState<'all' | 'info' | 'success' | 'warn' | 'error'>('all');
  const [currentPwd, setCurrentPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const flash = useCallback((kind: 'ok' | 'err', text: string) => {
    setFeedback({ kind, text });
    setTimeout(() => {
      setFeedback((prev) => (prev?.text === text ? null : prev));
    }, 5000);
  }, []);

  const loadAdminData = useCallback(async () => {
    try {
      const [keysRes, cfgRes, itemsRes, srcRes, logsRes] = await Promise.all([
        fetch('/api/auth/keys'),
        fetch('/api/config'),
        fetch('/api/items'),
        fetch('/api/sources'),
        fetch('/api/logs?limit=120'),
      ]);
      if (keysRes.ok) {
        const d = (await keysRes.json()) as { keys: PublicApiKey[] };
        setKeys(d.keys || []);
      }
      if (cfgRes.ok) {
        const d = (await cfgRes.json()) as { config: AdminConfig };
        if (d.config) {
          setConfig(d.config);
          setIntervalDraft(String(d.config.scrapeIntervalSeconds));
          setOutlierDraft(String(d.config.outlierThresholdPercent ?? 15));
        }
      }
      if (itemsRes.ok) {
        const d = (await itemsRes.json()) as { items: CatalogItemWithState[] };
        setItems(d.items || []);
      }
      if (srcRes.ok) {
        const d = (await srcRes.json()) as { sources: ProviderStatus[] };
        setSources(d.sources || []);
      }
      if (logsRes.ok) {
        const d = (await logsRes.json()) as { logs: LogEntry[] };
        setLogs(d.logs || []);
      }
    } catch {}
  }, []);

  useEffect(() => {
    fetch('/api/auth/status')
      .then((r) => r.json())
      .then((d: { authenticated?: boolean; isDefaultPassword?: boolean; storage?: { driver?: string } }) => {
        setAuthenticated(Boolean(d.authenticated));
        setIsDefaultPassword(Boolean(d.isDefaultPassword));
        if (d.storage?.driver) setStorageDriver(d.storage.driver);
      })
      .catch(() => setAuthenticated(false))
      .finally(() => setCheckingAuth(false));
  }, []);

  useEffect(() => {
    if (!authenticated) return;
    void loadAdminData();

    let es: EventSource | null = null;
    try {
      es = new EventSource('/api/logs/stream');
      es.addEventListener('log', (evt) => {
        try {
          const entry = JSON.parse((evt as MessageEvent).data) as LogEntry;
          setLogs((prev) => [entry, ...prev].slice(0, 200));
        } catch {}
      });
      es.addEventListener('logs_cleared', () => setLogs([]));
      es.addEventListener('rates_updated', (evt) => {
        try {
          const payload = JSON.parse((evt as MessageEvent).data) as { sources?: ProviderStatus[] };
          if (Array.isArray(payload.sources)) setSources(payload.sources);
        } catch {}
      });
    } catch {}

    return () => {
      es?.close();
    };
  }, [authenticated, loadAdminData]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginBusy(true);
    setLoginError(null);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: loginPassword }),
      });
      const data = (await res.json()) as {
        success?: boolean;
        error?: string;
        isDefaultPassword?: boolean;
        storage?: { driver?: string };
      };
      if (!res.ok || !data.success) {
        setLoginError(data.error || 'Authentication failed');
      } else {
        setAuthenticated(true);
        setIsDefaultPassword(Boolean(data.isDefaultPassword));
        if (data.storage?.driver) setStorageDriver(data.storage.driver);
        setLoginPassword('');
      }
    } catch (err) {
      setLoginError((err as Error).message);
    } finally {
      setLoginBusy(false);
    }
  };

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    setAuthenticated(false);
  };

  const handleManualScrape = async () => {
    setScraping(true);
    try {
      const res = await fetch('/api/scrape', { method: 'POST' });
      const data = (await res.json()) as { success?: boolean; count?: number; error?: string };
      if (!res.ok || !data.success) throw new Error(data.error || 'Refresh failed');
      flash('ok', t(lang, 'adminMsgRefreshed', { count: formatNumber(data.count ?? 0, lang) }));
      await loadAdminData();
    } catch (err) {
      flash('err', (err as Error).message);
    } finally {
      setScraping(false);
    }
  };

  const handleIssueKey = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const rateLimitPerMinute = newKeyLimit.trim() === '' ? null : Number(newKeyLimit.trim());
      const res = await fetch('/api/auth/keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newKeyName.trim() || 'API Client',
          rateLimitPerMinute,
          expiresAt: newKeyExpires ? new Date(newKeyExpires).toISOString() : null,
          allowStream: newKeyStream,
          allowArbitrage: newKeyArb,
          note: newKeyNote.trim() || null,
        }),
      });
      const data = (await res.json()) as { success?: boolean; key?: IssuedKeyNotice; error?: string };
      if (!res.ok || !data.success || !data.key) throw new Error(data.error || 'Failed to issue key');
      setIssuedKey(data.key);
      setNewKeyName('');
      setNewKeyLimit('');
      setNewKeyExpires('');
      setNewKeyNote('');
      flash('ok', t(lang, 'adminMsgKeyIssued', { name: data.key.name }));
      await loadAdminData();
    } catch (err) {
      flash('err', (err as Error).message);
    }
  };

  const handleSaveEditKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingKey) return;
    try {
      const res = await fetch(`/api/auth/keys/${encodeURIComponent(editingKey.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: editingKey.name,
          rateLimitPerMinute: editingKey.rateLimitPerMinute,
          expiresAt: editingKey.expiresAt || null,
          allowStream: editingKey.allowStream,
          allowArbitrage: editingKey.allowArbitrage,
          note: editingKey.note || null,
        }),
      });
      const data = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !data.success) throw new Error(data.error || 'Update failed');
      setEditingKey(null);
      flash('ok', t(lang, 'adminMsgKeyUpdated'));
      await loadAdminData();
    } catch (err) {
      flash('err', (err as Error).message);
    }
  };

  const handleRevokeKey = async (id: string) => {
    const res = await fetch(`/api/auth/keys/${encodeURIComponent(id)}/revoke`, { method: 'POST' });
    const data = (await res.json()) as { success?: boolean; error?: string };
    if (!res.ok || !data.success) flash('err', data.error || 'Revoke failed');
    else {
      flash('ok', t(lang, 'adminMsgKeyRevoked'));
      await loadAdminData();
    }
  };

  const handleDeleteKey = async (id: string) => {
    const res = await fetch(`/api/auth/keys/${encodeURIComponent(id)}`, { method: 'DELETE' });
    const data = (await res.json()) as { success?: boolean; error?: string };
    if (!res.ok || !data.success) flash('err', data.error || 'Delete failed');
    else {
      flash('ok', t(lang, 'adminMsgKeyDeleted'));
      await loadAdminData();
    }
  };

  const handleToggleSource = async (sourceId: string, enabled: boolean) => {
    const res = await fetch(`/api/admin/sources/${encodeURIComponent(sourceId)}/toggle`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled }),
    });
    const data = (await res.json()) as { success?: boolean; sources?: ProviderStatus[]; error?: string };
    if (!res.ok || !data.success) flash('err', data.error || 'Failed to update source');
    else if (data.sources) setSources(data.sources);
  };

  const handleResetCircuit = async (sourceId: string) => {
    const res = await fetch(`/api/admin/sources/${encodeURIComponent(sourceId)}/reset`, { method: 'POST' });
    const data = (await res.json()) as { success?: boolean; sources?: ProviderStatus[]; error?: string };
    if (!res.ok || !data.success) flash('err', data.error || 'Reset failed');
    else {
      if (data.sources) setSources(data.sources);
      flash('ok', t(lang, 'adminMsgCircuitReset', { id: sourceId }));
    }
  };

  const handleSaveEngineConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        scrapeIntervalSeconds: Number(intervalDraft),
        outlierThresholdPercent: Number(outlierDraft),
      }),
    });
    const data = (await res.json()) as { success?: boolean; config?: AdminConfig; error?: string };
    if (!res.ok || !data.success) flash('err', data.error || 'Failed to update config');
    else {
      if (data.config) setConfig(data.config);
      flash('ok', t(lang, 'adminMsgConfigSaved'));
    }
  };

  const handleToggleItem = async (code: string, enabled: boolean) => {
    const res = await fetch('/api/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ itemCode: code, enabled }),
    });
    const data = (await res.json()) as { success?: boolean; items?: CatalogItemWithState[]; error?: string };
    if (res.ok && data.items) setItems(data.items);
  };

  const handleBulkCategory = async (category: string, enabled: boolean) => {
    const res = await fetch('/api/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'toggle_category', category, enabled }),
    });
    const data = (await res.json()) as { success?: boolean; items?: CatalogItemWithState[] };
    if (res.ok && data.items) setItems(data.items);
  };

  const handleRestoreFile = async (file: File) => {
    try {
      const text = await file.text();
      const json = JSON.parse(text);
      const res = await fetch('/api/admin/restore', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(json),
      });
      const data = (await res.json()) as { success?: boolean; message?: string; error?: string };
      if (!res.ok || !data.success) throw new Error(data.error || 'Restore failed');
      flash('ok', data.message || 'Backup restored.');
      await loadAdminData();
    } catch (err) {
      flash('err', (err as Error).message);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/auth/change-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ currentPassword: currentPwd, newPassword: newPwd }),
    });
    const data = (await res.json()) as { success?: boolean; error?: string };
    if (!res.ok || !data.success) {
      flash('err', data.error || 'Password update failed');
    } else {
      setIsDefaultPassword(false);
      setCurrentPwd('');
      setNewPwd('');
      flash('ok', t(lang, 'adminMsgPwdUpdated'));
    }
  };

  if (checkingAuth) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 text-sm text-[var(--text-secondary)]">
        {t(lang, 'adminChecking')}
      </div>
    );
  }

  if (!authenticated) {
    return (
      <main className="min-h-screen flex flex-col items-center justify-center p-4 sm:p-6 bg-[var(--bg-canvas)]">
        <div className="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 sm:p-7 space-y-5">
          <div className="flex items-center justify-between">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                navigate('/');
              }}
              className="inline-flex items-center gap-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] min-h-[36px]"
            >
              <ArrowLeft className="w-3.5 h-3.5 rtl:rotate-180" aria-hidden="true" />
              <span>{t(lang, 'adminBackPublic')}</span>
            </a>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={toggleLang}
                className="min-h-[36px] px-2.5 rounded-lg border border-[var(--border-subtle)] text-xs font-semibold"
              >
                {t(lang, 'switchLang')}
              </button>
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={theme === 'dark' ? t(lang, 'switchLight') : t(lang, 'switchDark')}
                className="min-w-[36px] min-h-[36px] rounded-lg border border-[var(--border-subtle)] inline-flex items-center justify-center"
              >
                {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="w-10 h-10 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] inline-flex items-center justify-center mb-1">
              <Shield className="w-5 h-5" aria-hidden="true" />
            </div>
            <h1 className="text-xl font-bold text-[var(--text-primary)]">{t(lang, 'adminSignInTitle')}</h1>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{t(lang, 'adminSignInDesc')}</p>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label htmlFor="admin-pwd-input" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                {t(lang, 'adminPasswordLabel')}
              </label>
              <input
                id="admin-pwd-input"
                type="password"
                autoComplete="current-password"
                required
                placeholder="••••••••"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm text-[var(--text-primary)]"
              />
            </div>

            {loginError && (
              <p className="text-xs text-[var(--down)] bg-[var(--down-soft)] px-3 py-2 rounded-lg" role="alert">
                {loginError}
              </p>
            )}

            <button
              type="submit"
              disabled={loginBusy}
              className="w-full min-h-[44px] rounded-xl bg-[var(--accent)] text-[var(--accent-ink)] text-sm font-bold"
            >
              {loginBusy ? '...' : t(lang, 'adminSignInBtn')}
            </button>
          </form>
        </div>
      </main>
    );
  }

  const filteredItems = items.filter((item) => {
    const q = catalogSearch.trim().toLowerCase();
    if (!q) return true;
    return `${item.code} ${item.name} ${item.nameEn} ${item.category}`.toLowerCase().includes(q);
  });

  const filteredLogs = logs.filter((l) => logFilter === 'all' || l.level === logFilter);

  const tabs: Array<{ id: AdminTab; label: string; icon: typeof KeyRound }> = [
    { id: 'keys', label: `${t(lang, 'adminTabKeys')} (${keys.length})`, icon: KeyRound },
    { id: 'sources', label: t(lang, 'adminTabSources'), icon: Radio },
    { id: 'catalog', label: t(lang, 'adminTabCatalog'), icon: Sliders },
    { id: 'logs', label: t(lang, 'adminTabLogs'), icon: Terminal },
  ];

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Separate Admin Console Header */}
      <header className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="w-8 h-8 rounded-lg bg-[var(--accent)] text-[var(--accent-ink)] inline-flex items-center justify-center font-bold text-xs">
              ADM
            </span>
            <div>
              <h1 className="text-sm sm:text-base font-bold">{t(lang, 'adminTitle')}</h1>
              <span className="text-xs font-mono-tabular text-[var(--text-secondary)]">
                {t(lang, 'adminStorageLabel')}: {storageDriver}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={scraping}
              onClick={handleManualScrape}
              className="min-h-[40px] px-3.5 rounded-xl bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-bold inline-flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${scraping ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>{t(lang, 'adminRefreshNow')}</span>
            </button>

            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                navigate('/');
              }}
              className="min-h-[40px] px-3 rounded-xl border border-[var(--border-subtle)] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[var(--bg-hover)]"
            >
              <ArrowLeft className="w-3.5 h-3.5 rtl:rotate-180" aria-hidden="true" />
              <span>{t(lang, 'adminBackPublic')}</span>
            </a>

            <button
              type="button"
              onClick={toggleLang}
              aria-label={t(lang, 'switchLangAria')}
              className="min-h-[40px] px-3 rounded-xl border border-[var(--border-subtle)] text-xs font-semibold hover:bg-[var(--bg-hover)]"
            >
              {t(lang, 'switchLang')}
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? t(lang, 'switchLight') : t(lang, 'switchDark')}
              className="min-w-[40px] min-h-[40px] rounded-xl border border-[var(--border-subtle)] inline-flex items-center justify-center hover:bg-[var(--bg-hover)]"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="min-h-[40px] px-3 rounded-xl border border-[var(--border-subtle)] text-xs font-semibold text-[var(--down)] inline-flex items-center gap-1.5 hover:bg-[var(--down-soft)]"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t(lang, 'adminSignOut')}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {isDefaultPassword && (
          <div className="rounded-xl border border-[var(--accent)] bg-[var(--accent-soft)] px-4 py-3 flex items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 text-[var(--text-primary)] font-medium">
              <AlertTriangle className="w-4 h-4 text-[var(--accent)] shrink-0" aria-hidden="true" />
              <span>{t(lang, 'adminDefaultPwdWarn')}</span>
            </div>
            <button
              type="button"
              onClick={() => setTab('logs')}
              className="text-xs font-bold text-[var(--accent)] underline underline-offset-4 shrink-0"
            >
              {t(lang, 'adminChangePwd')}
            </button>
          </div>
        )}

        {feedback && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-xl px-4 py-3 text-xs font-medium"
            style={{
              backgroundColor: feedback.kind === 'ok' ? 'var(--up-soft)' : 'var(--down-soft)',
              color: feedback.kind === 'ok' ? 'var(--up)' : 'var(--down)',
            }}
          >
            {feedback.text}
          </div>
        )}

        {/* Admin Section Tabs: wrapped on mobile so all 4 tabs stay reachable with zero clipping */}
        <nav
          className="flex flex-wrap gap-1.5 border-b border-[var(--border-subtle)] pb-3"
          role="tablist"
        >
          {tabs.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(item.id)}
                className="min-h-[44px] px-4 rounded-xl border text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors"
                style={{
                  backgroundColor: active ? 'var(--accent)' : 'var(--bg-surface)',
                  borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                  color: active ? 'var(--accent-ink)' : 'var(--text-primary)',
                }}
              >
                <Icon className="w-4 h-4" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* TAB 1: API KEYS & PER-KEY QUOTAS */}
        {tab === 'keys' && (
          <div className="space-y-6">
            {issuedKey && (
              <div className="rounded-2xl border border-[var(--accent)] bg-[var(--accent-soft)] p-4 sm:p-5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <strong className="text-sm text-[var(--text-primary)]">
                    {t(lang, 'adminOneTimeSecret', { name: issuedKey.name })}
                  </strong>
                  <button
                    type="button"
                    onClick={() => setIssuedKey(null)}
                    className="text-xs underline text-[var(--text-secondary)]"
                  >
                    {t(lang, 'adminDismiss')}
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <code className="flex-1 px-3 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-strong)] font-mono-tabular text-xs break-all">
                    {issuedKey.rawKey}
                  </code>
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(issuedKey.rawKey);
                      setCopiedSecret(true);
                      setTimeout(() => setCopiedSecret(false), 2000);
                    }}
                    className="min-h-[44px] px-4 rounded-xl bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    {copiedSecret ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    <span>{copiedSecret ? t(lang, 'copied') : t(lang, 'adminCopy')}</span>
                  </button>
                </div>
              </div>
            )}

            {/* Issue Key Form */}
            <form
              onSubmit={handleIssueKey}
              className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4"
            >
              <h2 className="text-sm font-bold">{t(lang, 'adminIssueKey')}</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label htmlFor="key-name" className="block text-xs text-[var(--text-secondary)] mb-1">
                    {t(lang, 'adminKeyName')}
                  </label>
                  <input
                    id="key-name"
                    type="text"
                    required
                    value={newKeyName}
                    onChange={(e) => setNewKeyName(e.target.value)}
                    placeholder={t(lang, 'adminKeyNamePlaceholder')}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="key-limit" className="block text-xs text-[var(--text-secondary)] mb-1">
                    {t(lang, 'adminKeyLimit')}
                  </label>
                  <input
                    id="key-limit"
                    type="number"
                    min="0"
                    value={newKeyLimit}
                    onChange={(e) => setNewKeyLimit(e.target.value)}
                    placeholder="120"
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] font-mono-tabular text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="key-exp" className="block text-xs text-[var(--text-secondary)] mb-1">
                    {t(lang, 'adminKeyExpires')}
                  </label>
                  <input
                    id="key-exp"
                    type="date"
                    value={newKeyExpires}
                    onChange={(e) => setNewKeyExpires(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="key-note" className="block text-xs text-[var(--text-secondary)] mb-1">
                    {t(lang, 'adminKeyNote')}
                  </label>
                  <input
                    id="key-note"
                    type="text"
                    value={newKeyNote}
                    onChange={(e) => setNewKeyNote(e.target.value)}
                    placeholder={t(lang, 'adminKeyNotePlaceholder')}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-5 text-xs">
                  <label className="inline-flex items-center gap-2 min-h-[36px]">
                    <input
                      type="checkbox"
                      checked={newKeyStream}
                      onChange={(e) => setNewKeyStream(e.target.checked)}
                    />
                    <span>{t(lang, 'adminAllowStream')}</span>
                  </label>
                  <label className="inline-flex items-center gap-2 min-h-[36px]">
                    <input
                      type="checkbox"
                      checked={newKeyArb}
                      onChange={(e) => setNewKeyArb(e.target.checked)}
                    />
                    <span>{t(lang, 'adminAllowArb')}</span>
                  </label>
                </div>

                <button
                  type="submit"
                  className="min-h-[44px] px-5 rounded-xl bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-bold"
                >
                  {t(lang, 'adminCreateBtn')}
                </button>
              </div>
            </form>

            {/* Mobile API Key Cards (< 768px) */}
            <div className="md:hidden space-y-3">
              {keys.length === 0 ? (
                <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-10 px-4 text-center text-xs text-[var(--text-secondary)]">
                  {t(lang, 'adminNoKeys')}
                </div>
              ) : (
                keys.map((k) => (
                  <article
                    key={k.id}
                    className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-sm text-[var(--text-primary)] truncate">{k.name}</div>
                        <div className="font-mono-tabular text-[var(--text-secondary)] mt-0.5">
                          {k.prefix} ·{' '}
                          <span style={{ color: k.status === 'active' ? 'var(--up)' : 'var(--down)' }}>
                            {k.status}
                          </span>
                        </div>
                      </div>
                      <span className="font-mono-tabular font-semibold text-[var(--accent)] shrink-0">
                        {k.rateLimitPerMinute === null
                          ? t(lang, 'adminLimitDefault')
                          : k.rateLimitPerMinute === 0
                            ? t(lang, 'adminLimitUnlimited')
                            : t(lang, 'adminPerMin', { n: formatNumber(k.rateLimitPerMinute, lang) })}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]">
                      <div className="flex gap-1.5">
                        <span className="px-2 py-0.5 rounded bg-[var(--bg-elevated)] font-semibold">
                          {t(lang, 'adminPermStream')}: {k.allowStream ? t(lang, 'adminEnabled') : t(lang, 'adminDisabled')}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-[var(--bg-elevated)] font-semibold">
                          {t(lang, 'adminPermArb')}: {k.allowArbitrage ? t(lang, 'adminEnabled') : t(lang, 'adminDisabled')}
                        </span>
                      </div>
                      <span className="font-mono-tabular">
                        {t(lang, 'adminHits', { n: formatNumber(k.useCount, lang) })}
                      </span>
                    </div>

                    {k.source !== 'env' && (
                      <div className="flex items-center justify-end pt-2 border-t border-[var(--border-subtle)]">
                        <AnchoredMenu
                          open={openKeyMenuId === `mobile:${k.id}`}
                          onOpenChange={(nextOpen) => setOpenKeyMenuId(nextOpen ? `mobile:${k.id}` : null)}
                          ariaLabel={t(lang, 'adminKeyActions', { name: k.name })}
                          align="end"
                          menuWidthPx={180}
                          menuHeightEstimatePx={k.status === 'active' ? 148 : 104}
                          trigger={(triggerProps) => (
                            <button
                              {...triggerProps}
                              type="button"
                              className={`min-h-[44px] px-3.5 rounded-xl border bg-[var(--bg-canvas)] hover:bg-[var(--bg-hover)] text-xs font-semibold inline-flex items-center gap-2 transition-colors ${
                                openKeyMenuId === `mobile:${k.id}`
                                  ? 'border-[var(--accent)] ring-2 ring-[var(--accent)]/20 text-[var(--accent)]'
                                  : 'border-[var(--border-subtle)] text-[var(--text-primary)]'
                              }`}
                            >
                              <span>{t(lang, 'adminManageKey')}</span>
                              <MoreHorizontal className="w-4 h-4" aria-hidden="true" />
                            </button>
                          )}
                        >
                          <AnchoredMenuItem
                            icon={<Pencil className="w-4 h-4 text-[var(--text-secondary)]" />}
                            onClick={() => {
                              setOpenKeyMenuId(null);
                              setEditingKey({ ...k });
                            }}
                          >
                            {t(lang, 'adminEdit')}
                          </AnchoredMenuItem>
                          {k.status === 'active' && (
                            <AnchoredMenuItem
                              icon={<ShieldOff className="w-4 h-4" />}
                              tone="accent"
                              onClick={() => {
                                setOpenKeyMenuId(null);
                                void handleRevokeKey(k.id);
                              }}
                            >
                              {t(lang, 'adminRevoke')}
                            </AnchoredMenuItem>
                          )}
                          <div className="border-t border-[var(--border-subtle)] my-1" role="separator" />
                          <AnchoredMenuItem
                            icon={<Trash2 className="w-4 h-4" />}
                            tone="danger"
                            onClick={() => {
                              setOpenKeyMenuId(null);
                              void handleDeleteKey(k.id);
                            }}
                          >
                            {t(lang, 'adminDelete')}
                          </AnchoredMenuItem>
                        </AnchoredMenu>
                      </div>
                    )}
                  </article>
                ))
              )}
            </div>

            {/* Desktop/Tablet Keys Table (>= 768px) */}
            <div className="hidden md:block rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-x-auto">
              <table className="w-full text-start border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
                    <th className="py-3 px-4 font-medium text-start">{t(lang, 'adminColKey')}</th>
                    <th className="py-3 px-3 font-medium text-start">{t(lang, 'adminColLimit')}</th>
                    <th className="py-3 px-3 font-medium text-start">{t(lang, 'adminColPerms')}</th>
                    <th className="py-3 px-3 font-medium text-start">{t(lang, 'adminColUsage')}</th>
                    <th className="py-3 px-4 font-medium text-end">{t(lang, 'adminColActions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {keys.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-[var(--text-secondary)]">
                        {t(lang, 'adminNoKeys')}
                      </td>
                    </tr>
                  ) : (
                    keys.map((k) => (
                      <tr key={k.id} className="hover:bg-[var(--bg-hover)]">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-sm text-[var(--text-primary)]">{k.name}</div>
                          <div className="font-mono-tabular text-[var(--text-secondary)]">
                            {k.prefix} ·{' '}
                            <span style={{ color: k.status === 'active' ? 'var(--up)' : 'var(--down)' }}>
                              {k.status === 'active' ? t(lang, 'adminStatusActive') : t(lang, 'adminStatusRevoked')}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-3 font-mono-tabular">
                          {k.rateLimitPerMinute === null
                            ? t(lang, 'adminLimitDefault')
                            : k.rateLimitPerMinute === 0
                              ? t(lang, 'adminLimitUnlimited')
                              : t(lang, 'adminPerMin', { n: formatNumber(k.rateLimitPerMinute, lang) })}
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex flex-wrap gap-1.5">
                            <span
                              className="px-2 py-0.5 rounded font-semibold"
                              style={{
                                backgroundColor: k.allowStream ? 'var(--up-soft)' : 'var(--bg-elevated)',
                                color: k.allowStream ? 'var(--up)' : 'var(--text-secondary)',
                              }}
                            >
                              {t(lang, 'adminPermStream')}: {k.allowStream ? t(lang, 'adminEnabled') : t(lang, 'adminDisabled')}
                            </span>
                            <span
                              className="px-2 py-0.5 rounded font-semibold"
                              style={{
                                backgroundColor: k.allowArbitrage ? 'var(--up-soft)' : 'var(--bg-elevated)',
                                color: k.allowArbitrage ? 'var(--up)' : 'var(--text-secondary)',
                              }}
                            >
                              {t(lang, 'adminPermArb')}: {k.allowArbitrage ? t(lang, 'adminEnabled') : t(lang, 'adminDisabled')}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-3 font-mono-tabular text-[var(--text-secondary)]">
                          <div>{t(lang, 'adminHits', { n: formatNumber(k.useCount, lang) })}</div>
                          <div>{k.expiresAt ? k.expiresAt.slice(0, 10) : t(lang, 'adminNoExpiry')}</div>
                        </td>
                        <td className="py-3 px-4 text-end">
                          {k.source !== 'env' ? (
                            <AnchoredMenu
                              open={openKeyMenuId === `desktop:${k.id}`}
                              onOpenChange={(nextOpen) => setOpenKeyMenuId(nextOpen ? `desktop:${k.id}` : null)}
                              ariaLabel={t(lang, 'adminKeyActions', { name: k.name })}
                              align="end"
                              menuWidthPx={180}
                              menuHeightEstimatePx={k.status === 'active' ? 148 : 104}
                              trigger={(triggerProps) => (
                                <button
                                  {...triggerProps}
                                  type="button"
                                  className={`min-h-[38px] px-3 rounded-xl border bg-[var(--bg-canvas)] hover:bg-[var(--bg-hover)] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                                    openKeyMenuId === `desktop:${k.id}`
                                      ? 'border-[var(--accent)] ring-2 ring-[var(--accent)]/20 text-[var(--accent)]'
                                      : 'border-[var(--border-subtle)] text-[var(--text-primary)]'
                                  }`}
                                >
                                  <span>{t(lang, 'adminManageKey')}</span>
                                  <MoreHorizontal className="w-4 h-4" aria-hidden="true" />
                                </button>
                              )}
                            >
                              <AnchoredMenuItem
                                icon={<Pencil className="w-4 h-4 text-[var(--text-secondary)]" />}
                                onClick={() => {
                                  setOpenKeyMenuId(null);
                                  setEditingKey({ ...k });
                                }}
                              >
                                {t(lang, 'adminEdit')}
                              </AnchoredMenuItem>
                              {k.status === 'active' && (
                                <AnchoredMenuItem
                                  icon={<ShieldOff className="w-4 h-4" />}
                                  tone="accent"
                                  onClick={() => {
                                    setOpenKeyMenuId(null);
                                    void handleRevokeKey(k.id);
                                  }}
                                >
                                  {t(lang, 'adminRevoke')}
                                </AnchoredMenuItem>
                              )}
                              <div className="border-t border-[var(--border-subtle)] my-1" role="separator" />
                              <AnchoredMenuItem
                                icon={<Trash2 className="w-4 h-4" />}
                                tone="danger"
                                onClick={() => {
                                  setOpenKeyMenuId(null);
                                  void handleDeleteKey(k.id);
                                }}
                              >
                                {t(lang, 'adminDelete')}
                              </AnchoredMenuItem>
                            </AnchoredMenu>
                          ) : (
                            <span className="text-[var(--text-secondary)]">ENV</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Edit Key Modal */}
            {editingKey && (
              <div
                className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70"
                role="dialog"
                aria-modal="true"
                onClick={(e) => {
                  if (e.target === e.currentTarget) setEditingKey(null);
                }}
              >
                <form
                  onSubmit={handleSaveEditKey}
                  className="w-full max-w-md rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 space-y-4"
                >
                  <h3 className="text-base font-bold">{t(lang, 'adminEditModalTitle', { name: editingKey.name })}</h3>
                  <div>
                    <label htmlFor="edit-key-name" className="block text-xs text-[var(--text-secondary)] mb-1">
                      {t(lang, 'adminKeyName')}
                    </label>
                    <input
                      id="edit-key-name"
                      type="text"
                      value={editingKey.name}
                      onChange={(e) => setEditingKey({ ...editingKey, name: e.target.value })}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="edit-key-limit" className="block text-xs text-[var(--text-secondary)] mb-1">
                      {t(lang, 'adminKeyLimit')}
                    </label>
                    <input
                      id="edit-key-limit"
                      type="number"
                      min="0"
                      value={editingKey.rateLimitPerMinute ?? ''}
                      onChange={(e) =>
                        setEditingKey({
                          ...editingKey,
                          rateLimitPerMinute: e.target.value === '' ? null : Number(e.target.value),
                        })
                      }
                      className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] font-mono-tabular text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="edit-key-exp" className="block text-xs text-[var(--text-secondary)] mb-1">
                      {t(lang, 'adminKeyExpires')}
                    </label>
                    <input
                      id="edit-key-exp"
                      type="date"
                      value={editingKey.expiresAt ? editingKey.expiresAt.slice(0, 10) : ''}
                      onChange={(e) =>
                        setEditingKey({
                          ...editingKey,
                          expiresAt: e.target.value ? new Date(e.target.value).toISOString() : null,
                        })
                      }
                      className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm"
                    />
                  </div>
                  <div className="flex flex-col gap-2 text-xs">
                    <label className="inline-flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={editingKey.allowStream}
                        onChange={(e) => setEditingKey({ ...editingKey, allowStream: e.target.checked })}
                      />
                      <span>{t(lang, 'adminAllowStream')}</span>
                    </label>
                    <label className="inline-flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={editingKey.allowArbitrage}
                        onChange={(e) => setEditingKey({ ...editingKey, allowArbitrage: e.target.checked })}
                      />
                      <span>{t(lang, 'adminAllowArb')}</span>
                    </label>
                  </div>
                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setEditingKey(null)}
                      className="min-h-[40px] px-4 rounded-xl border border-[var(--border-subtle)] text-xs font-semibold"
                    >
                      {t(lang, 'adminCancel')}
                    </button>
                    <button
                      type="submit"
                      className="min-h-[40px] px-4 rounded-xl bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-bold"
                    >
                      {t(lang, 'adminSave')}
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: 25 PRICE SOURCES & CIRCUIT BREAKERS */}
        {tab === 'sources' && (
          <div className="space-y-5">
            <form
              onSubmit={handleSaveEngineConfig}
              className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 flex flex-wrap items-end gap-4"
            >
              <div>
                <label htmlFor="cfg-interval" className="block text-xs text-[var(--text-secondary)] mb-1">
                  {t(lang, 'adminIntervalLabel')}
                </label>
                <input
                  id="cfg-interval"
                  type="number"
                  min="5"
                  max="3600"
                  value={intervalDraft}
                  onChange={(e) => setIntervalDraft(e.target.value)}
                  className="w-36 min-h-[44px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] font-mono-tabular text-sm"
                />
              </div>
              <div>
                <label htmlFor="cfg-outlier" className="block text-xs text-[var(--text-secondary)] mb-1">
                  {t(lang, 'adminOutlierThreshold')}
                </label>
                <input
                  id="cfg-outlier"
                  type="number"
                  min="1"
                  max="50"
                  step="0.5"
                  value={outlierDraft}
                  onChange={(e) => setOutlierDraft(e.target.value)}
                  className="w-36 min-h-[44px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] font-mono-tabular text-sm"
                />
              </div>
              <button
                type="submit"
                className="min-h-[44px] px-5 rounded-xl bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-bold"
              >
                {t(lang, 'adminSave')}
              </button>
              {config && (
                <span className="text-xs font-mono-tabular text-[var(--text-secondary)] ms-auto">
                  {t(lang, 'adminTgjuNode')}: {new URL(config.tgjuUrl).host}
                </span>
              )}
            </form>

            {/* Mobile 25-Source Cards (< 768px) */}
            <div className="md:hidden space-y-2.5">
              {sources.map((s) => (
                <article
                  key={s.id}
                  className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-2.5 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-sm truncate">{lang === 'fa' ? s.nameFa : s.name}</div>
                      <div className="text-[var(--text-secondary)]">
                        {lang === 'fa' ? s.name : s.nameFa} · {formatNumber(s.pairCount, lang)}{' '}
                        {s.pairCount === 1 ? t(lang, 'pairLabel') : t(lang, 'pairsLabel')} ·{' '}
                        {formatLatency(s.latencyMs, lang)}
                      </div>
                    </div>
                    <span
                      className="px-2 py-0.5 rounded font-semibold shrink-0"
                      style={{
                        backgroundColor:
                          s.state === 'healthy'
                            ? 'var(--up-soft)'
                            : s.state === 'down'
                              ? 'var(--down-soft)'
                              : 'var(--accent-soft)',
                        color:
                          s.state === 'healthy'
                            ? 'var(--up)'
                            : s.state === 'down'
                              ? 'var(--down)'
                              : 'var(--accent)',
                      }}
                    >
                      {s.state === 'healthy'
                        ? t(lang, 'filterHealthy')
                        : s.state === 'degraded'
                          ? t(lang, 'filterDegraded')
                          : s.state === 'down'
                            ? t(lang, 'filterDown')
                            : t(lang, 'filterDisabled')}
                    </span>
                  </div>
                  {s.lastError && <p className="text-[11px] text-[var(--down)] truncate">{s.lastError}</p>}
                  <div className="flex items-center gap-2 pt-1">
                    {(s.state === 'down' || s.consecutiveFailures > 0) && (
                      <button
                        type="button"
                        onClick={() => void handleResetCircuit(s.id)}
                        className="min-h-[44px] px-3 rounded-xl border border-[var(--border-subtle)] text-[var(--accent)] inline-flex items-center gap-1.5 font-semibold"
                      >
                        <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{t(lang, 'adminResetCircuit')}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      role="switch"
                      aria-checked={s.enabled}
                      onClick={() => void handleToggleSource(s.id, !s.enabled)}
                      className="ms-auto min-h-[44px] px-4 rounded-xl border text-xs font-semibold"
                      style={{
                        backgroundColor: s.enabled ? 'var(--up-soft)' : 'var(--bg-elevated)',
                        borderColor: s.enabled ? 'var(--up)' : 'var(--border-subtle)',
                        color: s.enabled ? 'var(--up)' : 'var(--text-secondary)',
                      }}
                    >
                      {s.enabled ? t(lang, 'adminEnabled') : t(lang, 'adminDisabled')}
                    </button>
                  </div>
                </article>
              ))}
            </div>

            {/* Desktop/Tablet Sources Table (>= 768px) */}
            <div className="hidden md:block rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-x-auto">
              <table className="w-full text-start border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
                    <th className="py-3 px-4 font-semibold text-start">{t(lang, 'adminColSource')}</th>
                    <th className="py-3 px-3 font-semibold text-start">{t(lang, 'adminColState')}</th>
                    <th className="py-3 px-3 font-semibold text-start">{t(lang, 'adminColPairsLatency')}</th>
                    <th className="py-3 px-3 font-semibold text-start">{t(lang, 'adminColLastError')}</th>
                    <th className="py-3 px-4 font-semibold text-end">{t(lang, 'adminColControls')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {sources.map((s) => (
                    <tr key={s.id} className="hover:bg-[var(--bg-hover)]">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-sm">{lang === 'fa' ? s.nameFa : s.name}</div>
                        <div className="text-[var(--text-secondary)]">
                          {lang === 'fa' ? s.name : s.nameFa} ·{' '}
                          {s.category === 'crypto_exchange'
                            ? t(lang, 'catCryptoEx')
                            : s.category === 'gold_platform'
                              ? t(lang, 'catGoldPlat')
                              : s.category === 'iran_market'
                                ? t(lang, 'catIranMarket')
                                : t(lang, 'catGlobalApi')}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className="px-2 py-0.5 rounded font-semibold whitespace-nowrap"
                          style={{
                            backgroundColor:
                              s.state === 'healthy'
                                ? 'var(--up-soft)'
                                : s.state === 'down'
                                  ? 'var(--down-soft)'
                                  : 'var(--accent-soft)',
                            color:
                              s.state === 'healthy'
                                ? 'var(--up)'
                                : s.state === 'down'
                                  ? 'var(--down)'
                                  : 'var(--accent)',
                          }}
                        >
                          {s.state === 'healthy'
                            ? t(lang, 'filterHealthy')
                            : s.state === 'degraded'
                              ? t(lang, 'filterDegraded')
                              : s.state === 'down'
                                ? t(lang, 'filterDown')
                                : t(lang, 'filterDisabled')}
                        </span>
                      </td>
                      <td className="py-3 px-3 font-mono-tabular whitespace-nowrap">
                        {formatNumber(s.pairCount, lang)}{' '}
                        {s.pairCount === 1 ? t(lang, 'pairLabel') : t(lang, 'pairsLabel')} ·{' '}
                        {formatLatency(s.latencyMs, lang)}
                      </td>
                      <td className="py-3 px-3 text-[var(--text-secondary)] max-w-xs truncate">
                        {s.lastError || '--'}
                      </td>
                      <td className="py-3 px-4 text-end">
                        <div className="inline-flex items-center gap-2">
                          {(s.state === 'down' || s.consecutiveFailures > 0) && (
                            <button
                              type="button"
                              onClick={() => void handleResetCircuit(s.id)}
                              className="min-h-[36px] px-2.5 rounded-lg border border-[var(--border-subtle)] text-[var(--accent)] inline-flex items-center gap-1 font-semibold whitespace-nowrap"
                            >
                              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>{t(lang, 'adminResetCircuit')}</span>
                            </button>
                          )}
                          <button
                            type="button"
                            role="switch"
                            aria-checked={s.enabled}
                            onClick={() => void handleToggleSource(s.id, !s.enabled)}
                            className="min-h-[36px] px-3 rounded-lg border text-xs font-semibold whitespace-nowrap"
                            style={{
                              backgroundColor: s.enabled ? 'var(--up-soft)' : 'var(--bg-elevated)',
                              borderColor: s.enabled ? 'var(--up)' : 'var(--border-subtle)',
                              color: s.enabled ? 'var(--up)' : 'var(--text-secondary)',
                            }}
                          >
                            {s.enabled ? t(lang, 'adminEnabled') : t(lang, 'adminDisabled')}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3: CATALOG OUTPUT & PORTABLE BACKUPS */}
        {tab === 'catalog' && (
          <div className="space-y-6">
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold">{t(lang, 'adminBackupTitle')}</h2>
                <p className="text-xs text-[var(--text-secondary)]">{t(lang, 'adminBackupDesc')}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href="/api/admin/backup"
                  className="min-h-[44px] px-4 rounded-xl bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-bold inline-flex items-center gap-2"
                >
                  <Download className="w-4 h-4" aria-hidden="true" />
                  <span>{t(lang, 'adminExportBackup')}</span>
                </a>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleRestoreFile(f);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[44px] px-4 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-xs font-semibold inline-flex items-center gap-2"
                >
                  <Upload className="w-4 h-4" aria-hidden="true" />
                  <span>{t(lang, 'adminImportBackup')}</span>
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <input
                  type="search"
                  value={catalogSearch}
                  onChange={(e) => setCatalogSearch(e.target.value)}
                  placeholder={t(lang, 'adminFilterCatalog')}
                  className="w-full sm:w-72 min-h-[44px] px-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm"
                />
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => void handleBulkCategory('all', true)}
                    className="min-h-[38px] px-3 rounded-lg border border-[var(--border-subtle)] font-semibold"
                  >
                    {t(lang, 'adminEnableAll')}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleBulkCategory('all', false)}
                    className="min-h-[38px] px-3 rounded-lg border border-[var(--border-subtle)] font-semibold"
                  >
                    {t(lang, 'adminDisableAll')}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {filteredItems.map((item) => (
                  <div
                    key={item.code}
                    className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                  >
                    <div className="min-w-0">
                      <div className="font-mono-tabular text-xs font-bold text-[var(--accent)]">{item.code}</div>
                      <div className="text-xs text-[var(--text-secondary)] truncate">
                        {lang === 'fa' ? item.name : item.nameEn}
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={item.enabled}
                      onClick={() => void handleToggleItem(item.code, !item.enabled)}
                      className="min-h-[36px] px-3 rounded-lg border text-xs font-semibold shrink-0"
                      style={{
                        backgroundColor: item.enabled ? 'var(--up-soft)' : 'var(--bg-elevated)',
                        borderColor: item.enabled ? 'var(--up)' : 'var(--border-subtle)',
                        color: item.enabled ? 'var(--up)' : 'var(--text-secondary)',
                      }}
                    >
                      {item.enabled ? t(lang, 'adminEnabled') : t(lang, 'adminDisabled')}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: LIVE SSE LOGS & PASSWORD SECURITY */}
        {tab === 'logs' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-8 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
              <div className="p-4 border-b border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {(['all', 'info', 'success', 'warn', 'error'] as const).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setLogFilter(lvl)}
                      className="min-h-[36px] px-3 rounded-lg border text-xs font-semibold"
                      style={{
                        backgroundColor: logFilter === lvl ? 'var(--bg-elevated)' : 'transparent',
                        borderColor: logFilter === lvl ? 'var(--accent)' : 'var(--border-subtle)',
                        color: logFilter === lvl ? 'var(--accent)' : 'var(--text-secondary)',
                      }}
                    >
                      {lvl === 'all'
                        ? t(lang, 'adminLogAll')
                        : lvl === 'info'
                          ? t(lang, 'adminLogInfo')
                          : lvl === 'success'
                            ? t(lang, 'adminLogSuccess')
                            : lvl === 'warn'
                              ? t(lang, 'adminLogWarn')
                              : t(lang, 'adminLogError')}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await fetch('/api/logs/clear', { method: 'POST' });
                    setLogs([]);
                  }}
                  className="min-h-[36px] px-3 rounded-lg border border-[var(--border-subtle)] text-xs font-semibold text-[var(--down)]"
                >
                  {t(lang, 'adminClearLogs')}
                </button>
              </div>
              <div className="p-4 max-h-[460px] overflow-y-auto font-mono-tabular text-xs space-y-1.5" dir="ltr">
                {filteredLogs.length === 0 ? (
                  <p className="text-[var(--text-secondary)] py-6 text-center">{t(lang, 'adminNoLogs')}</p>
                ) : (
                  filteredLogs.map((l) => (
                    <div key={l.id} className="flex items-start gap-2.5 leading-relaxed">
                      <span className="text-[var(--text-secondary)] shrink-0">
                        {formatShortTime(l.timestamp, 'en')}
                      </span>
                      <span
                        className="uppercase font-bold w-14 shrink-0"
                        style={{
                          color:
                            l.level === 'error'
                              ? 'var(--down)'
                              : l.level === 'warn'
                                ? 'var(--accent)'
                                : l.level === 'success'
                                  ? 'var(--up)'
                                  : 'var(--text-secondary)',
                        }}
                      >
                        {l.level}
                      </span>
                      <span className="text-[var(--text-primary)] break-words">{l.message}</span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <form
              onSubmit={handleChangePassword}
              className="lg:col-span-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4"
            >
              <h2 className="text-sm font-bold">{t(lang, 'adminChangePwd')}</h2>
              <div>
                <label htmlFor="pwd-current" className="block text-xs text-[var(--text-secondary)] mb-1">
                  {t(lang, 'adminCurrentPwd')}
                </label>
                <input
                  id="pwd-current"
                  type="password"
                  required
                  placeholder="••••••••"
                  value={currentPwd}
                  onChange={(e) => setCurrentPwd(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm"
                />
              </div>
              <div>
                <label htmlFor="pwd-new" className="block text-xs text-[var(--text-secondary)] mb-1">
                  {t(lang, 'adminNewPwd')}
                </label>
                <input
                  id="pwd-new"
                  type="password"
                  required
                  minLength={6}
                  placeholder="••••••••"
                  value={newPwd}
                  onChange={(e) => setNewPwd(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm"
                />
              </div>
              <button
                type="submit"
                className="w-full min-h-[44px] rounded-xl bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-bold"
              >
                {t(lang, 'adminSave')}
              </button>
            </form>
          </div>
        )}
      </main>
    </div>
  );
}
