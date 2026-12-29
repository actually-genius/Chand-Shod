(() => {
  const I18N = window.CHANDSHOD_I18N || { en: {}, fa: {} };

  const state = {
    lang: localStorage.getItem('chandshod_lang') === 'fa' ? 'fa' : 'en',
    theme: localStorage.getItem('chandshod_theme') === 'light' ? 'light' : 'dark',
    uiStyle: localStorage.getItem('chandshod_ui_mode') === 'classic' ? 'classic' : 'terminal',
    items: [],
    rates: {},
    config: {},
    storage: null,
    runtimeMode: 'daemon',
    logs: [],
    activeCategory: 'all',
    searchQuery: '',
    logFilter: 'all',
    autoScrollLogs: true,
    authenticated: false,
    isDefaultPassword: false,
    apiKeys: [],
    activeRawKeys: {},
    activeSnippetLang: 'curl',
    eventSource: null,
    loadError: null,
  };

  function t(key) {
    return (I18N[state.lang] && I18N[state.lang][key]) || (I18N.en && I18N.en[key]) || key;
  }

  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function showToast(message, type = 'info') {
    const toast = document.getElementById('toast');
    if (!toast) return;
    toast.textContent = message;
    toast.className = `toast ${type} show`;
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => {
      toast.className = 'toast';
    }, 3200);
  }

  // Clocks (Tehran UTC+03:30 and UTC)
  function updateClocks() {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const clockUtc = document.getElementById('clock-utc');
    if (clockUtc) {
      clockUtc.textContent = `${pad(now.getUTCHours())}:${pad(now.getUTCMinutes())}:${pad(now.getUTCSeconds())}`;
    }
    const tehranMs = now.getTime() + now.getTimezoneOffset() * 60000 + (3 * 60 + 30) * 60000;
    const tehran = new Date(tehranMs);
    const clockTehran = document.getElementById('clock-tehran');
    if (clockTehran) {
      clockTehran.textContent = `${pad(tehran.getHours())}:${pad(tehran.getMinutes())}:${pad(tehran.getSeconds())}`;
    }
  }
  setInterval(updateClocks, 1000);
  updateClocks();

  // Language, Theme, and Terminal/Classic UI Mode
  function applyLanguage() {
    const isFa = state.lang === 'fa';
    document.documentElement.lang = isFa ? 'fa' : 'en';
    document.documentElement.dir = isFa ? 'rtl' : 'ltr';

    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      if (key) el.textContent = t(key);
    });
    document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
      const key = el.getAttribute('data-i18n-placeholder');
      if (key) el.setAttribute('placeholder', t(key));
    });

    const langLabel = document.getElementById('lang-toggle-label');
    const modalLangBtn = document.getElementById('modal-lang-toggle');
    if (langLabel) langLabel.textContent = t('langSwitchLabel');
    if (modalLangBtn) modalLangBtn.textContent = t('langSwitchLabel');

    applyUiStyle();
    updateStorageBadge();
    if (state.authenticated) {
      renderRatesGrid();
      renderApiKeysTable();
      renderLogs();
    }
  }

  function applyTheme() {
    const isLight = state.theme === 'light';
    document.body.classList.toggle('light-theme', isLight);
    document.querySelectorAll('.theme-toggle-btn').forEach((btn) => {
      btn.querySelector('.sun-icon')?.classList.toggle('hidden', isLight);
      btn.querySelector('.moon-icon')?.classList.toggle('hidden', !isLight);
      btn.setAttribute('aria-label', isLight ? t('themeToDark') : t('themeToLight'));
      btn.title = isLight ? t('themeToDark') : t('themeToLight');
    });
  }

  function applyUiStyle() {
    const isClassic = state.uiStyle === 'classic';
    document.body.classList.toggle('ui-classic', isClassic);
    const btn = document.getElementById('ui-style-toggle');
    const label = document.getElementById('ui-style-label');
    if (btn) btn.setAttribute('aria-pressed', String(isClassic));
    if (label) label.textContent = isClassic ? t('uiTerminal') : t('uiClassic');
  }

  document.getElementById('lang-toggle')?.addEventListener('click', () => {
    state.lang = state.lang === 'en' ? 'fa' : 'en';
    localStorage.setItem('chandshod_lang', state.lang);
    applyLanguage();
  });

  document.getElementById('modal-lang-toggle')?.addEventListener('click', () => {
    state.lang = state.lang === 'en' ? 'fa' : 'en';
    localStorage.setItem('chandshod_lang', state.lang);
    applyLanguage();
  });

  document.getElementById('ui-style-toggle')?.addEventListener('click', () => {
    state.uiStyle = state.uiStyle === 'classic' ? 'terminal' : 'classic';
    localStorage.setItem('chandshod_ui_mode', state.uiStyle);
    applyUiStyle();
  });

  document.querySelectorAll('.theme-toggle-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.theme = state.theme === 'light' ? 'dark' : 'light';
      localStorage.setItem('chandshod_theme', state.theme);
      applyTheme();
    });
  });

  document.getElementById('brand-reload')?.addEventListener('click', (e) => {
    e.preventDefault();
    window.location.reload();
  });

  // Tabs
  function activateTab(tabId) {
    document.querySelectorAll('.tab-btn').forEach((b) => {
      const isActive = b.getAttribute('data-tab') === tabId;
      b.classList.toggle('active', isActive);
      b.setAttribute('aria-selected', String(isActive));
    });
    document.querySelectorAll('.tab-content').forEach((panel) => {
      panel.classList.toggle('active', panel.id === tabId);
    });
  }

  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tabId = btn.getAttribute('data-tab');
      if (tabId) activateTab(tabId);
    });
  });

  // Status and Storage Badges
  function updateStatusIndicator(info) {
    const pill = document.getElementById('status-pill');
    const label = document.getElementById('status-label');
    if (!pill || !label) return;

    pill.className = 'status-pill';
    if (info.online === false) {
      pill.classList.add('error');
      label.textContent = t('statusOffline');
      return;
    }
    if (info.stale) {
      pill.classList.add('stale');
      label.textContent = t('statusStale');
    } else {
      pill.classList.add('live');
      label.textContent = t('statusLive');
    }
  }

  function updateStorageBadge() {
    const label = document.getElementById('storage-label');
    const detail = document.getElementById('storage-detail-box');
    const statelessNotice = document.getElementById('stateless-storage-notice');
    const issueBtn = document.getElementById('btn-issue-key');
    const newKeyInput = document.getElementById('new-key-name');
    const serverlessNote = document.getElementById('logs-serverless-note');

    if (serverlessNote) {
      serverlessNote.classList.toggle('hidden', state.runtimeMode !== 'serverless');
    }

    if (!state.storage) return;
    const driver = state.storage.driver;
    if (label) {
      if (driver === 'sqlite') label.textContent = t('storageSqlite');
      else if (driver === 'upstash') label.textContent = t('storageUpstash');
      else label.textContent = t('storageEnv');
    }

    if (detail) {
      detail.textContent = `driver=${driver} | persistent=${state.storage.persistent} | location=${state.storage.location} | runtime=${state.runtimeMode}`;
    }

    const isReadOnly = !state.storage.writable;
    if (statelessNotice) statelessNotice.classList.toggle('hidden', !isReadOnly);
    if (issueBtn) issueBtn.disabled = isReadOnly;
    if (newKeyInput) newKeyInput.disabled = isReadOnly;
  }

  // SSE Connection
  function initSSE() {
    if (state.eventSource) {
      state.eventSource.close();
      state.eventSource = null;
    }
    const es = new EventSource('/api/logs/stream');
    state.eventSource = es;

    es.addEventListener('connected', (e) => {
      try {
        const data = JSON.parse(e.data);
        if (data.status) updateStatusIndicator(data.status);
        if (data.storage) state.storage = data.storage;
        if (data.runtimeMode) state.runtimeMode = data.runtimeMode;
        updateStorageBadge();
        if (Array.isArray(data.recentLogs)) {
          state.logs = data.recentLogs;
          renderLogs();
        }
        if (data.config) {
          state.config = data.config;
        }
      } catch (err) {
        console.error('SSE connected parse error:', err);
      }
    });

    es.addEventListener('log', (e) => {
      try {
        const entry = JSON.parse(e.data);
        state.logs.unshift(entry);
        if (state.logs.length > 500) state.logs.pop();
        renderLogs();
      } catch {}
    });

    es.addEventListener('rates_updated', (e) => {
      try {
        const data = JSON.parse(e.data);
        state.rates = data.rates || {};
        updateStatusIndicator({ stale: false });
        renderKPIs();
        renderRatesGrid();
      } catch {}
    });

    es.addEventListener('scrape_error', (e) => {
      try {
        const data = JSON.parse(e.data);
        if (data.rates) state.rates = data.rates;
        updateStatusIndicator({ stale: true });
        renderKPIs();
        renderRatesGrid();
      } catch {}
    });

    es.addEventListener('config_updated', (e) => {
      try {
        state.config = JSON.parse(e.data);
        syncItemsWithConfig();
        renderRatesGrid();
        updateEnabledBadge();
      } catch {}
    });

    es.addEventListener('logs_cleared', () => {
      state.logs = [];
      renderLogs();
    });

    es.onopen = () => updateStatusIndicator({ online: true, stale: false });
    es.onerror = () => updateStatusIndicator({ online: false });
  }

  // Initial Data Load
  async function loadInitialData() {
    state.loadError = null;
    const grid = document.getElementById('rates-grid');
    if (grid && state.items.length === 0) {
      grid.innerHTML = `<div class="state-box">${escapeHtml(t('loadingRates'))}</div>`;
    }

    try {
      const [itemsRes, ratesRes, configRes] = await Promise.all([
        fetch('/api/items').then((r) => r.json()),
        fetch('/api/rates?all=true').then((r) => r.json()),
        fetch('/api/config').then((r) => r.json()),
      ]);

      if (itemsRes.error && itemsRes.error.includes('Authentication')) {
        state.authenticated = false;
        showLoginModal();
        return;
      }

      if (itemsRes.success) state.items = itemsRes.items || [];
      if (ratesRes.success) {
        state.rates = ratesRes.rates || {};
        updateStatusIndicator({ stale: ratesRes.stale });
      }
      if (configRes.success) {
        state.config = configRes.config || {};
        if (configRes.storage) state.storage = configRes.storage;
        populateSettingsForm(state.config);
        updateStorageBadge();
      }

      syncItemsWithConfig();
      populateConverterSelects();
      renderKPIs();
      renderRatesGrid();
      updateEnabledBadge();
    } catch (err) {
      state.loadError = err.message || t('errorRates');
      renderRatesGrid();
      showToast(t('errorRates'), 'error');
    }
  }

  function syncItemsWithConfig() {
    if (!state.config || !state.config.enabledItems) return;
    for (const item of state.items) {
      if (Object.prototype.hasOwnProperty.call(state.config.enabledItems, item.code)) {
        item.enabled = Boolean(state.config.enabledItems[item.code]);
      }
    }
  }

  function updateEnabledBadge() {
    const badge = document.getElementById('enabled-count-badge');
    const tabCount = document.getElementById('tab-rates-count');
    const total = state.items.length;
    const enabled = state.items.filter((i) => i.enabled).length;
    if (badge) badge.textContent = `${enabled} / ${total}`;
    if (tabCount) tabCount.textContent = String(total);
  }

  function renderKPIs() {
    const fmt = (n) => (n !== null && n !== undefined ? Number(n).toLocaleString('en-US') : '--');
    const unit = t('tomanUnit');

    const setKpi = (id, val, sub) => {
      const vEl = document.getElementById(`kpi-${id}`);
      const sEl = document.getElementById(`kpi-${id}-sub`);
      if (vEl) vEl.textContent = val;
      if (sEl) sEl.textContent = sub;
    };

    const usd = state.rates.USD;
    if (usd?.toman) setKpi('usd', fmt(usd.toman), usd.market_time_fa || usd.market_time || unit);

    const usdt = state.rates.USDT;
    if (usdt?.toman) setKpi('usdt', fmt(usdt.toman), `$${usdt.usd || 1} | ${unit}`);

    const btc = state.rates.BTC;
    if (btc?.toman) setKpi('btc', `$${fmt(btc.usd || 0)}`, `${fmt(btc.toman)} ${unit}`);

    const g18 = state.rates.GERAM18;
    if (g18?.toman) setKpi('geram18', fmt(g18.toman), unit);

    const sekee = state.rates.SEKEE;
    if (sekee?.toman) setKpi('sekee', fmt(sekee.toman), unit);

    const ton = state.rates.TON;
    if (ton?.toman) setKpi('ton', `$${ton.usd ?? '--'}`, `${fmt(ton.toman)} ${unit}`);
  }

  function renderRatesGrid() {
    const grid = document.getElementById('rates-grid');
    if (!grid) return;

    if (state.loadError) {
      grid.innerHTML = `
        <div class="state-box">
          <span>${escapeHtml(t('errorRates'))} (${escapeHtml(state.loadError)})</span>
          <button type="button" class="btn btn-primary btn-sm" id="btn-retry-rates">${escapeHtml(t('retry'))}</button>
        </div>
      `;
      document.getElementById('btn-retry-rates')?.addEventListener('click', loadInitialData);
      return;
    }

    let filtered = state.items;
    if (state.activeCategory === 'enabled') {
      filtered = filtered.filter((i) => i.enabled);
    } else if (state.activeCategory !== 'all') {
      filtered = filtered.filter((i) => i.category === state.activeCategory);
    }

    if (state.searchQuery.trim()) {
      const q = state.searchQuery.trim().toLowerCase();
      filtered = filtered.filter(
        (i) =>
          i.code.toLowerCase().includes(q) ||
          (i.name && i.name.toLowerCase().includes(q)) ||
          (i.nameEn && i.nameEn.toLowerCase().includes(q)),
      );
    }

    if (filtered.length === 0) {
      grid.innerHTML = `<div class="state-box">${escapeHtml(t('emptyRates'))}</div>`;
      return;
    }

    const catMap = {
      fiat: t('catFiat'),
      crypto: t('catCrypto'),
      gold: t('catGold'),
      coin: t('catCoin'),
    };

    grid.innerHTML = filtered
      .map((item) => {
        const rate = state.rates[item.code] || {};
        const checked = item.enabled ? 'checked' : '';
        const isUsdOnly = item.unit === 'usd';
        const priceMain = isUsdOnly
          ? rate.usd !== null && rate.usd !== undefined
            ? `$${Number(rate.usd).toLocaleString('en-US')}`
            : '--'
          : rate.toman !== null && rate.toman !== undefined
            ? Number(rate.toman).toLocaleString('en-US')
            : '--';
        const unitLabel = isUsdOnly ? t('usdUnit') : t('tomanUnit');

        let changeBadge = '<span class="rate-change-badge neutral">0%</span>';
        if (typeof rate.change_percent === 'number' && rate.change_percent !== 0) {
          if (rate.change_percent > 0) {
            changeBadge = `<span class="rate-change-badge positive">+${rate.change_percent}% ▲</span>`;
          } else {
            changeBadge = `<span class="rate-change-badge negative">${rate.change_percent}% ▼</span>`;
          }
        }

        const usdSub = !isUsdOnly && rate.usd ? `<div class="rate-price-usd">$${Number(rate.usd).toLocaleString('en-US')}</div>` : '';
        const primaryName = state.lang === 'fa' ? item.name || item.nameEn : item.nameEn || item.name;
        const secondaryName = state.lang === 'fa' ? item.nameEn || '' : item.name || '';

        return `
          <article class="rate-card ${item.enabled ? 'is-enabled' : ''}" data-code="${escapeHtml(item.code)}">
            <div class="rate-card-top">
              <div>
                <div class="rate-code-row">
                  <span class="rate-code">${escapeHtml(item.code)}</span>
                  <span class="category-tag">${escapeHtml(catMap[item.category] || item.category)}</span>
                </div>
                <div class="rate-name">${escapeHtml(primaryName)}</div>
                <div class="rate-name-sub">${escapeHtml(secondaryName)}</div>
              </div>
              <label class="toggle-switch" aria-label="Toggle ${escapeHtml(item.code)} in API">
                <input type="checkbox" class="rate-item-toggle" data-code="${escapeHtml(item.code)}" ${checked}>
                <span class="toggle-slider"></span>
              </label>
            </div>
            <div>
              <div class="rate-price-row">
                <div class="rate-price-main">${priceMain} <span class="rate-unit">${escapeHtml(unitLabel)}</span></div>
                ${changeBadge}
              </div>
              ${usdSub}
            </div>
            <div class="rate-card-bottom">
              <span>${escapeHtml(rate.market_time || rate.market_time_fa || 'TGJU')}</span>
              <span class="rate-api-status ${item.enabled ? 'active' : 'inactive'}">
                ${escapeHtml(item.enabled ? t('apiActive') : t('apiDisabled'))}
              </span>
            </div>
          </article>
        `;
      })
      .join('');

    grid.querySelectorAll('.rate-item-toggle').forEach((cb) => {
      cb.addEventListener('change', async (e) => {
        const code = e.target.getAttribute('data-code');
        await toggleItemAPI(code, e.target.checked);
      });
    });
  }

  async function toggleItemAPI(code, enabled) {
    const item = state.items.find((i) => i.code === code);
    if (item) item.enabled = enabled;
    updateEnabledBadge();

    try {
      const res = await fetch('/api/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ itemCode: code, enabled }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || 'Update failed');
      renderRatesGrid();
      showToast(`${code}: ${enabled ? t('apiActive') : t('apiDisabled')}`, 'success');
    } catch (err) {
      if (item) item.enabled = !enabled;
      renderRatesGrid();
      updateEnabledBadge();
      showToast(err.message, 'error');
    }
  }

  async function bulkToggleCategory(category, enabled) {
    try {
      const res = await fetch('/api/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'toggle_category', category, enabled }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || 'Bulk update failed');
      state.items = data.items;
      renderRatesGrid();
      updateEnabledBadge();
      showToast(`${category.toUpperCase()} -> ${enabled ? 'ON' : 'OFF'}`, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  // Category chips, search, and all bulk buttons (including fixed Coin toggle)
  document.querySelectorAll('.cat-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      document.querySelectorAll('.cat-chip').forEach((c) => c.classList.remove('active'));
      chip.classList.add('active');
      state.activeCategory = chip.getAttribute('data-category') || 'all';
      renderRatesGrid();
    });
  });

  document.getElementById('rates-search-input')?.addEventListener('input', (e) => {
    state.searchQuery = e.target.value;
    renderRatesGrid();
  });

  document.getElementById('btn-enable-all')?.addEventListener('click', () => bulkToggleCategory('all', true));
  document.getElementById('btn-disable-all')?.addEventListener('click', () => bulkToggleCategory('all', false));
  document.getElementById('btn-toggle-fiat-all')?.addEventListener('click', () => bulkToggleCategory('fiat', true));
  document.getElementById('btn-toggle-crypto-all')?.addEventListener('click', () => bulkToggleCategory('crypto', true));
  document.getElementById('btn-toggle-gold-all')?.addEventListener('click', () => bulkToggleCategory('gold', true));
  document.getElementById('btn-toggle-coin-all')?.addEventListener('click', () => bulkToggleCategory('coin', true));

  // Quick Converter
  function populateConverterSelects() {
    const fromSel = document.getElementById('conv-from');
    const toSel = document.getElementById('conv-to');
    if (!fromSel || !toSel || state.items.length === 0) return;

    const prevFrom = fromSel.value || 'USD';
    const prevTo = toSel.value || 'TOMAN';
    const options = [
      { code: 'TOMAN', label: 'TOMAN (Iranian Toman)' },
      { code: 'RIAL', label: 'RIAL (Iranian Rial)' },
      ...state.items.map((i) => ({ code: i.code, label: `${i.code} (${i.nameEn})` })),
    ];

    const html = options.map((o) => `<option value="${escapeHtml(o.code)}">${escapeHtml(o.label)}</option>`).join('');
    fromSel.innerHTML = html;
    toSel.innerHTML = html;
    fromSel.value = prevFrom;
    toSel.value = prevTo;
  }

  document.getElementById('btn-conv-swap')?.addEventListener('click', () => {
    const fromSel = document.getElementById('conv-from');
    const toSel = document.getElementById('conv-to');
    if (!fromSel || !toSel) return;
    const tmp = fromSel.value;
    fromSel.value = toSel.value;
    toSel.value = tmp;
  });

  document.getElementById('converter-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const amount = document.getElementById('conv-amount')?.value || '1';
    const from = document.getElementById('conv-from')?.value || 'USD';
    const to = document.getElementById('conv-to')?.value || 'TOMAN';
    const out = document.getElementById('conv-result');
    if (out) out.textContent = '...';

    try {
      const res = await fetch(`/api/convert?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&amount=${encodeURIComponent(amount)}`);
      const data = await res.json();
      if (!data.success) throw new Error(data.error || 'Conversion failed');
      if (out) {
        out.textContent = `${Number(data.amount).toLocaleString('en-US')} ${data.from} = ${Number(data.result).toLocaleString('en-US')} ${data.to}`;
      }
    } catch (err) {
      if (out) out.textContent = err.message;
      showToast(err.message, 'error');
    }
  });

  // Scrape Now
  document.getElementById('btn-scrape-now')?.addEventListener('click', async () => {
    const btn = document.getElementById('btn-scrape-now');
    const icon = btn?.querySelector('.spin-icon');
    if (icon) icon.classList.add('spinning');
    if (btn) btn.disabled = true;

    try {
      const res = await fetch('/api/scrape', { method: 'POST' });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || 'Scrape failed');
      showToast(`Scraped ${data.count} items`, 'success');
      await loadInitialData();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      if (icon) icon.classList.remove('spinning');
      if (btn) btn.disabled = false;
    }
  });

  // API Tester
  const testerPreset = document.getElementById('tester-preset-select');
  const testerKeySel = document.getElementById('tester-key-select');
  const testerManualGroup = document.getElementById('tester-manual-key-group');
  const testerManualInput = document.getElementById('tester-manual-key-input');
  const testerMethod = document.getElementById('tester-method-select');
  const testerUrl = document.getElementById('tester-url-input');
  const snippetBox = document.getElementById('code-snippet-box');
  const responseBox = document.getElementById('response-code-box');

  function resolveTesterApiKey() {
    const mode = testerKeySel?.value || 'session';
    if (mode === 'session') return null;
    if (mode === 'manual') return testerManualInput?.value.trim() || 'csk_YOUR_API_KEY';
    return state.activeRawKeys[mode] || 'csk_YOUR_API_KEY';
  }

  function updateCodeSnippet() {
    if (!snippetBox) return;
    const endpoint = testerUrl?.value.trim() || '/api/rates';
    const origin = window.location.origin.startsWith('http') ? window.location.origin : 'http://localhost:1718';
    const fullUrl = `${origin}${endpoint}`;
    const method = testerMethod?.value || 'GET';
    const key = resolveTesterApiKey();

    if (state.activeSnippetLang === 'curl') {
      snippetBox.textContent = key
        ? `curl -X ${method} "${fullUrl}" \\\n  -H "X-API-Key: ${key}"`
        : `curl -X ${method} "${fullUrl}"`;
    } else if (state.activeSnippetLang === 'python') {
      const fn = method.toLowerCase();
      snippetBox.textContent = key
        ? `import requests\n\nr = requests.${fn}(\n    "${fullUrl}",\n    headers={"X-API-Key": "${key}"}\n)\nprint(r.json())`
        : `import requests\n\nr = requests.${fn}("${fullUrl}")\nprint(r.json())`;
    } else {
      snippetBox.textContent = key
        ? `const res = await fetch("${fullUrl}", {\n  method: "${method}",\n  headers: { "X-API-Key": "${key}" }\n});\nconsole.log(await res.json());`
        : `const res = await fetch("${fullUrl}", { method: "${method}" });\nconsole.log(await res.json());`;
    }
  }

  testerPreset?.addEventListener('change', (e) => {
    if (testerUrl) testerUrl.value = e.target.value;
    updateCodeSnippet();
  });

  testerKeySel?.addEventListener('change', (e) => {
    testerManualGroup?.classList.toggle('hidden', e.target.value !== 'manual');
    updateCodeSnippet();
  });

  testerManualInput?.addEventListener('input', updateCodeSnippet);
  testerMethod?.addEventListener('change', updateCodeSnippet);
  testerUrl?.addEventListener('input', updateCodeSnippet);

  document.querySelectorAll('.code-tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.code-tab-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.activeSnippetLang = btn.getAttribute('data-lang') || 'curl';
      updateCodeSnippet();
    });
  });

  document.getElementById('btn-send-test')?.addEventListener('click', async () => {
    const btn = document.getElementById('btn-send-test');
    const endpoint = testerUrl?.value.trim() || '/api/rates';
    const method = testerMethod?.value || 'GET';
    const resStatus = document.getElementById('res-status');
    const resTime = document.getElementById('res-time');
    const resCount = document.getElementById('res-count');

    if (btn) {
      btn.disabled = true;
      btn.textContent = t('testerSending');
    }

    const headers = {};
    const mode = testerKeySel?.value || 'session';
    if (mode !== 'session') {
      headers['X-API-Key'] = resolveTesterApiKey() || '';
    }

    const t0 = performance.now();
    try {
      const res = await fetch(endpoint, {
        method,
        headers: Object.keys(headers).length ? headers : undefined,
        credentials: mode === 'session' ? 'same-origin' : 'omit',
      });
      const elapsed = Math.round(performance.now() - t0);
      const text = await res.text();
      let parsed = null;
      try {
        parsed = JSON.parse(text);
      } catch {}

      if (resStatus) resStatus.textContent = `${res.status} ${res.statusText}`;
      if (resTime) resTime.textContent = `${elapsed}ms`;
      if (resCount) {
        resCount.textContent =
          parsed && parsed.count !== undefined
            ? String(parsed.count)
            : parsed?.rates
              ? String(Object.keys(parsed.rates).length)
              : '--';
      }
      if (responseBox) {
        responseBox.textContent = parsed ? JSON.stringify(parsed, null, 2) : text || '(empty body)';
      }
    } catch (err) {
      if (resStatus) resStatus.textContent = 'ERROR';
      if (responseBox) responseBox.textContent = `Request failed: ${err.message}`;
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = t('testerSend');
      }
    }
  });

  document.getElementById('btn-copy-json')?.addEventListener('click', () => {
    if (!responseBox) return;
    navigator.clipboard.writeText(responseBox.textContent || '');
    showToast('JSON copied', 'success');
  });

  // Logs Console
  function renderLogs() {
    const container = document.getElementById('terminal-logs');
    if (!container) return;

    const filtered = state.logFilter === 'all' ? state.logs : state.logs.filter((l) => l.level === state.logFilter);
    if (filtered.length === 0) {
      container.innerHTML = `<div class="state-box">${escapeHtml(t('logsEmpty'))}</div>`;
      return;
    }

    container.innerHTML = filtered
      .map(
        (entry) => `
          <div class="log-entry">
            <span class="log-time">[${escapeHtml(entry.timeTehran || '--:--:--')}]</span>
            <span class="log-badge ${escapeHtml(entry.level)}">${escapeHtml(entry.level.toUpperCase())}</span>
            <span class="log-message">${escapeHtml(entry.message)}</span>
          </div>
        `,
      )
      .join('');

    if (state.autoScrollLogs) {
      const box = document.getElementById('terminal-box');
      if (box) box.scrollTop = 0;
    }
  }

  document.querySelectorAll('.log-filter-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.log-filter-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.logFilter = btn.getAttribute('data-filter') || 'all';
      renderLogs();
    });
  });

  document.getElementById('btn-pause-logs')?.addEventListener('click', (e) => {
    state.autoScrollLogs = !state.autoScrollLogs;
    e.target.textContent = state.autoScrollLogs ? t('logsPause') : t('logsResume');
  });

  document.getElementById('btn-clear-logs')?.addEventListener('click', async () => {
    try {
      await fetch('/api/logs/clear', { method: 'POST' });
      state.logs = [];
      renderLogs();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  // Settings & Backup
  function populateSettingsForm(cfg) {
    const intervalSel = document.getElementById('setting-interval');
    const autoSel = document.getElementById('setting-auto-scrape');
    const urlSel = document.getElementById('setting-url');

    if (intervalSel && cfg.scrapeIntervalSeconds) intervalSel.value = String(cfg.scrapeIntervalSeconds);
    if (autoSel && cfg.autoScrape !== undefined) autoSel.value = String(cfg.autoScrape);
    if (urlSel && cfg.tgjuUrl) urlSel.value = cfg.tgjuUrl;
  }

  document.getElementById('settings-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const scrapeIntervalSeconds = Number.parseInt(document.getElementById('setting-interval').value, 10);
    const autoScrape = document.getElementById('setting-auto-scrape').value === 'true';
    const tgjuUrl = document.getElementById('setting-url').value;

    try {
      const res = await fetch('/api/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scrapeIntervalSeconds, autoScrape, tgjuUrl }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || 'Failed to save settings');
      const alertEl = document.getElementById('settings-save-alert');
      if (alertEl) {
        alertEl.textContent = t('savedFeedback');
        setTimeout(() => (alertEl.textContent = ''), 3000);
      }
      showToast(t('savedFeedback'), 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  document.getElementById('btn-export-backup')?.addEventListener('click', async () => {
    try {
      const res = await fetch('/api/admin/backup');
      if (!res.ok) throw new Error(`Export failed (${res.status})`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `chand-shod-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast('Backup exported', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  document.getElementById('backup-file-input')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const json = JSON.parse(text);
      const res = await fetch('/api/admin/restore', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(json),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || 'Restore failed');
      showToast(data.message, 'success');
      await Promise.all([loadInitialData(), loadApiKeys()]);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      e.target.value = '';
    }
  });

  // Auth, Password, and API Keys
  function showLoginModal() {
    document.getElementById('login-modal')?.classList.remove('hidden');
    document.querySelectorAll('.session-only').forEach((el) => el.classList.add('hidden'));
    const input = document.getElementById('login-password-input');
    if (input) {
      input.value = '';
      setTimeout(() => input.focus(), 50);
    }
    document.getElementById('login-error-alert')?.classList.add('hidden');
  }

  function hideLoginModal() {
    document.getElementById('login-modal')?.classList.add('hidden');
    document.querySelectorAll('.session-only').forEach((el) => el.classList.remove('hidden'));
  }

  function updateDefaultPasswordUI(isDefault) {
    document.getElementById('default-pwd-badge')?.classList.toggle('hidden', !isDefault);
    document.getElementById('pwd-card-warning')?.classList.toggle('hidden', !isDefault);
  }

  async function checkAuthStatus() {
    try {
      const res = await fetch('/api/auth/status');
      const data = await res.json();
      state.authenticated = Boolean(data.authenticated);
      state.isDefaultPassword = Boolean(data.isDefaultPassword);
      if (data.storage) state.storage = data.storage;
      if (data.runtimeMode) state.runtimeMode = data.runtimeMode;

      updateStorageBadge();
      updateDefaultPasswordUI(state.isDefaultPassword);

      if (state.authenticated) {
        hideLoginModal();
        await Promise.all([loadInitialData(), loadApiKeys()]);
        initSSE();
      } else {
        showLoginModal();
      }
    } catch {
      showLoginModal();
    }
  }

  document.querySelectorAll('.btn-toggle-eye').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-target');
      const input = id ? document.getElementById(id) : null;
      if (!input) return;
      const showing = input.type === 'text';
      input.type = showing ? 'password' : 'text';
      btn.textContent = showing ? 'Show' : 'Hide';
    });
  });

  document.getElementById('login-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = document.getElementById('login-password-input');
    const errBox = document.getElementById('login-error-alert');
    const submitBtn = document.getElementById('btn-login-submit');

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = t('loginVerifying');
    }
    errBox?.classList.add('hidden');

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: input?.value || '' }),
      });
      const data = await res.json();
      if (!data.success) {
        if (errBox) {
          errBox.textContent = data.error || 'Authentication failed';
          errBox.classList.remove('hidden');
        }
        return;
      }

      state.authenticated = true;
      state.isDefaultPassword = Boolean(data.isDefaultPassword);
      if (data.storage) state.storage = data.storage;
      hideLoginModal();
      updateDefaultPasswordUI(state.isDefaultPassword);
      updateStorageBadge();
      await Promise.all([loadInitialData(), loadApiKeys()]);
      initSSE();
    } catch (err) {
      if (errBox) {
        errBox.textContent = err.message;
        errBox.classList.remove('hidden');
      }
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = t('loginBtn');
      }
    }
  });

  document.getElementById('btn-logout')?.addEventListener('click', async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch {}
    state.authenticated = false;
    if (state.eventSource) {
      state.eventSource.close();
      state.eventSource = null;
    }
    showLoginModal();
  });

  document.getElementById('default-pwd-badge')?.addEventListener('click', () => {
    activateTab('tab-security');
    document.getElementById('change-password-form')?.scrollIntoView({ behavior: 'smooth' });
  });

  document.getElementById('change-password-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const currentPassword = document.getElementById('pwd-current').value;
    const newPassword = document.getElementById('pwd-new').value;
    const confirmPassword = document.getElementById('pwd-confirm').value;
    const feedback = document.getElementById('pwd-change-feedback');

    if (newPassword !== confirmPassword) {
      if (feedback) feedback.textContent = 'Passwords do not match';
      showToast('Passwords do not match', 'error');
      return;
    }

    try {
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || 'Failed to update password');
      state.isDefaultPassword = false;
      updateDefaultPasswordUI(false);
      e.target.reset();
      if (feedback) feedback.textContent = data.message;
      showToast(data.message, 'success');
    } catch (err) {
      if (feedback) feedback.textContent = err.message;
      showToast(err.message, 'error');
    }
  });

  async function loadApiKeys() {
    try {
      const res = await fetch('/api/auth/keys');
      if (res.status === 401) {
        showLoginModal();
        return;
      }
      const data = await res.json();
      if (data.success) {
        state.apiKeys = data.keys || [];
        if (data.storage) state.storage = data.storage;
        updateStorageBadge();
        renderApiKeysTable();
        updateTesterKeySelect();
      }
    } catch (err) {
      console.error('Failed to load API keys:', err);
    }
  }

  function renderApiKeysTable() {
    const tbody = document.getElementById('keys-table-body');
    const tabBadge = document.getElementById('tab-keys-count');
    if (tabBadge) tabBadge.textContent = String(state.apiKeys.length);
    if (!tbody) return;

    if (state.apiKeys.length === 0) {
      tbody.innerHTML = `<tr><td colspan="8" class="table-empty">${escapeHtml(t('keysEmpty'))}</td></tr>`;
      return;
    }

    tbody.innerHTML = state.apiKeys
      .map((k) => {
        const isActive = k.status === 'active';
        const isEnv = k.source === 'env';
        const created = k.createdAt ? new Date(k.createdAt).toLocaleString('en-US', { dateStyle: 'short', timeStyle: 'short' }) : '--';
        const lastUsed = k.lastUsedAt ? new Date(k.lastUsedAt).toLocaleString('en-US', { dateStyle: 'short', timeStyle: 'short' }) : t('never');

        const actions = isEnv
          ? '<span class="field-hint">Env</span>'
          : `
            <div class="row-actions">
              <button type="button" class="btn btn-secondary btn-xs btn-revoke-key" data-id="${escapeHtml(k.id)}" data-name="${escapeHtml(k.name)}" ${isActive ? '' : 'disabled'}>
                ${escapeHtml(isActive ? t('revoke') : t('revoked'))}
              </button>
              <button type="button" class="btn btn-danger btn-xs btn-delete-key" data-id="${escapeHtml(k.id)}" data-name="${escapeHtml(k.name)}">
                ${escapeHtml(t('delete'))}
              </button>
            </div>
          `;

        return `
          <tr>
            <td><strong>${escapeHtml(k.name)}</strong></td>
            <td><code class="mono-val">${escapeHtml(k.prefix)}</code></td>
            <td><span class="badge badge-source">${escapeHtml(isEnv ? t('sourceEnv') : t('sourceDatabase'))}</span></td>
            <td><span class="badge ${isActive ? 'badge-active' : 'badge-revoked'}">${escapeHtml(isActive ? t('statusActive') : t('statusRevoked'))}</span></td>
            <td>${escapeHtml(created)}</td>
            <td>${escapeHtml(lastUsed)}</td>
            <td class="mono-val">${Number(k.useCount || 0)}</td>
            <td class="col-right">${actions}</td>
          </tr>
        `;
      })
      .join('');

    tbody.querySelectorAll('.btn-revoke-key').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-id');
        const name = btn.getAttribute('data-name');
        if (!id || !confirm(`Revoke API key "${name}"?`)) return;
        const res = await fetch(`/api/auth/keys/${encodeURIComponent(id)}/revoke`, { method: 'POST' });
        const data = await res.json();
        if (data.success) {
          showToast('API key revoked', 'info');
          await loadApiKeys();
        } else {
          showToast(data.error || 'Failed to revoke key', 'error');
        }
      });
    });

    tbody.querySelectorAll('.btn-delete-key').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-id');
        const name = btn.getAttribute('data-name');
        if (!id || !confirm(`Delete API key "${name}" permanently?`)) return;
        const res = await fetch(`/api/auth/keys/${encodeURIComponent(id)}`, { method: 'DELETE' });
        const data = await res.json();
        if (data.success) {
          showToast('API key deleted', 'info');
          await loadApiKeys();
        } else {
          showToast(data.error || 'Failed to delete key', 'error');
        }
      });
    });
  }

  function updateTesterKeySelect() {
    if (!testerKeySel) return;
    const prev = testerKeySel.value;
    testerKeySel.innerHTML = `
      <option value="session">${escapeHtml(t('testerAuthSession'))}</option>
      <option value="manual">${escapeHtml(t('testerAuthManual'))}</option>
    `;
    for (const k of state.apiKeys) {
      if (!state.activeRawKeys[k.id]) continue;
      const opt = document.createElement('option');
      opt.value = k.id;
      opt.textContent = `${k.name} (${k.prefix})`;
      testerKeySel.appendChild(opt);
    }
    if (Array.from(testerKeySel.options).some((o) => o.value === prev)) {
      testerKeySel.value = prev;
    }
    updateCodeSnippet();
  }

  function showKeyRevealModal(key) {
    const modal = document.getElementById('key-reveal-modal');
    if (!modal) return;
    const nameEl = document.getElementById('reveal-key-name');
    const rawEl = document.getElementById('reveal-raw-key');
    const curlEl = document.getElementById('reveal-snippet-curl');

    if (nameEl) nameEl.textContent = key.name;
    if (rawEl) rawEl.value = key.rawKey;
    const origin = window.location.origin.startsWith('http') ? window.location.origin : 'http://localhost:1718';
    if (curlEl) curlEl.textContent = `curl -X GET "${origin}/api/rates" \\\n  -H "X-API-Key: ${key.rawKey}"`;

    modal.classList.remove('hidden');
    document.getElementById('btn-copy-reveal-key')?.focus();
  }

  function closeKeyRevealModal() {
    document.getElementById('key-reveal-modal')?.classList.add('hidden');
  }

  document.getElementById('btn-close-reveal-modal')?.addEventListener('click', closeKeyRevealModal);
  document.getElementById('btn-copy-reveal-key')?.addEventListener('click', () => {
    const val = document.getElementById('reveal-raw-key')?.value;
    if (val) {
      navigator.clipboard.writeText(val);
      showToast('API key copied', 'success');
    }
  });

  // Escape closes the reveal modal (R-26 / R-32)
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeKeyRevealModal();
    }
  });

  document.getElementById('issue-key-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = document.getElementById('new-key-name');
    const name = input?.value.trim() || '';
    if (!name) return;

    const btn = document.getElementById('btn-issue-key');
    if (btn) btn.disabled = true;

    try {
      const res = await fetch('/api/auth/keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      });
      const data = await res.json();
      if (!data.success || !data.key) throw new Error(data.error || 'Failed to issue key');
      if (input) input.value = '';
      state.activeRawKeys[data.key.id] = data.key.rawKey;
      showKeyRevealModal(data.key);
      await loadApiKeys();
      showToast('API key issued', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      if (btn) btn.disabled = !state.storage?.writable;
    }
  });

  // Boot
  applyTheme();
  applyLanguage();
  updateCodeSnippet();
  checkAuthStatus();
})();
