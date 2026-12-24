const FLOW_URL = 'https://flow.google.com/';
const CONTENT_SCRIPT_ID = 'flow-helper';
const UNSUPPORTED_COUNTRY_PATH = '/unsupported-country';

const STATES = {
  active: {
    dot: 'ok',
    badge: 'ACTIVE',
    title: 'Flow Unlocked',
    desc: 'Flow Unlocked',
    interceptor: 'Active & Patched',
    strong: true,
    text: 'Flow Unlocked'
  },
  armed: {
    dot: 'armed',
    badge: 'READY',
    title: 'Flow Unlocked',
    desc: 'Flow Unlocked',
    interceptor: 'Armed',
    strong: false,
    text: 'Flow Unlocked'
  },
  enabled: {
    dot: 'ok',
    badge: 'ENABLED',
    title: 'Flow Unlocked',
    desc: 'Flow Unlocked',
    interceptor: 'Armed',
    strong: true,
    text: 'Flow Unlocked'
  },
  disabled: {
    dot: 'idle',
    badge: 'DISABLED',
    title: 'Flow Locked',
    desc: 'Flow Locked',
    interceptor: 'Disabled',
    strong: false,
    text: 'Flow Locked'
  },
  reloadTab: {
    dot: 'warn',
    badge: 'RELOAD',
    title: 'Flow Unlocked',
    desc: 'Flow Unlocked',
    interceptor: 'Pending Reload',
    strong: false,
    text: 'Flow Unlocked'
  },
  saved: {
    dot: 'ok',
    badge: 'SAVED',
    title: 'Flow Unlocked',
    desc: 'Flow Unlocked',
    interceptor: 'Armed',
    strong: true,
    text: 'Flow Unlocked'
  },
  schemaMismatch: {
    dot: 'bad',
    badge: 'UPDATE',
    title: 'Flow Locked',
    desc: 'Flow Locked',
    interceptor: 'Schema Mismatch',
    strong: true,
    text: 'Flow Locked'
  },
  specUnavailable: {
    dot: 'warn',
    badge: 'WARNING',
    title: 'Flow Locked',
    desc: 'Flow Locked',
    interceptor: 'Check Failed',
    strong: true,
    text: 'Flow Locked'
  },
  awaitingSpec: {
    dot: 'armed',
    badge: 'STARTING',
    title: 'Flow Unlocked',
    desc: 'Flow Unlocked',
    interceptor: 'Initializing',
    strong: false,
    text: 'Flow Unlocked'
  }
};

const MSG_PICK_FLOW_TAB = 'Switch to a Flow tab first.';
const MSG_SAVE_FAILED = 'The setting could not be saved.';

const toggle = document.getElementById('toggle');
const statusEl = document.getElementById('status');
const statusCard = document.getElementById('status-card');
const statusTitle = document.getElementById('status-title');
const statusDesc = document.getElementById('status-desc');
const statusPill = document.querySelector('.status-pill');
const statusPillText = document.querySelector('.status-pill-text');
const interceptorState = document.getElementById('interceptor-state');
const errorEl = document.getElementById('error');
const errorBox = document.getElementById('error-box');
const reload = document.getElementById('reload');
const reloadLabel = document.getElementById('reload-label');
const openBtn = document.getElementById('open');
const otaBadge = document.getElementById('ota-badge');
const otaBeacon = document.getElementById('ota-beacon');
const otaStatusText = document.getElementById('ota-status-text');
const otaStatusPill = document.getElementById('ota-status-pill');
const otaBtn = document.getElementById('ota-btn');
const otaIndicator = document.getElementById('ota-indicator');
const otaAlert = document.getElementById('ota-alert');
const otaAlertTitle = document.getElementById('ota-alert-title');
const otaAlertDesc = document.getElementById('ota-alert-desc');
const otaAlertBtn = document.getElementById('ota-alert-btn');
const reportBtn = document.getElementById('report-btn');
const errorIndicator = document.getElementById('error-indicator');
const errorReportBtn = document.getElementById('error-report-btn');
const reportDrawer = document.getElementById('report-drawer');
const reportCloseBtn = document.getElementById('report-close-btn');
const reportErrorCount = document.getElementById('report-error-count');
const reportLogPreview = document.getElementById('report-log-preview');
const reportNote = document.getElementById('report-note');
const submitGithubReport = document.getElementById('submit-github-report');
const copyDiagnosticsBtn = document.getElementById('copy-diagnostics');
const clearErrorsBtn = document.getElementById('clear-errors');
const reportFeedback = document.getElementById('report-feedback');
const supportBtn = document.getElementById('support-btn');
const supportDrawer = document.getElementById('support-drawer');
const supportCloseBtn = document.getElementById('support-close-btn');
const supportDrawerNote = document.getElementById('support-drawer-note');
const supportDrawerFinancial = document.getElementById('support-drawer-financial');
const supportDrawerCrypto = document.getElementById('support-drawer-crypto');
const supportCryptoTabs = document.getElementById('support-crypto-tabs');
const supportCryptoAddr = document.getElementById('support-crypto-addr');
const supportCryptoCopy = document.getElementById('support-crypto-copy');
const supportDrawerCommunity = document.getElementById('support-drawer-community');
const supportDrawerFeedback = document.getElementById('support-drawer-feedback');

let tab;
let latestDiag = null;
let latestOtaMeta = null;
let latestSpec = null;
let latestErrors = [];

function formatRelativeTime(ts) {
  if (!Number.isFinite(ts) || ts <= 0) return '';
  const diffMins = Math.max(0, Math.floor((Date.now() - ts) / 60000));
  if (diffMins < 1) return 'just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  return `${Math.floor(diffHours / 24)}d ago`;
}

const PANEL_CURRENT_VERSION = chrome.runtime?.getManifest?.()?.version || '1.4.2';

const versionBadgeEl = document.querySelector('.version-badge');
if (versionBadgeEl) {
  versionBadgeEl.textContent = `v${PANEL_CURRENT_VERSION}`;
}

function reconcileFrontendMeta(meta) {
  if (!meta || typeof meta !== 'object') return meta;
  if (typeof FlowPassOtaUtils !== 'undefined' && typeof FlowPassOtaUtils.reconcileOtaMeta === 'function') {
    return FlowPassOtaUtils.reconcileOtaMeta(meta, PANEL_CURRENT_VERSION);
  }
  return meta;
}

function renderOtaState(rawMeta, spec) {
  const meta = reconcileFrontendMeta(rawMeta);
  const specVer = spec?.v || 1;
  if (!meta) {
    if (otaStatusText) otaStatusText.textContent = `Spec v${specVer}`;
    if (otaStatusPill) otaStatusPill.title = `OTA Spec: Synced (v${specVer}) — Click to refresh`;
    if (otaBeacon) otaBeacon.className = 'ota-beacon ota-beacon--synced';
    if (otaIndicator) otaIndicator.hidden = true;
    return;
  }

  if (meta.hasNewVersion || meta.requiresExtensionUpdate) {
    if (otaBadge) otaBadge.hidden = false;
    if (otaIndicator) otaIndicator.hidden = false;
    if (otaBtn) {
      otaBtn.title = meta.requiresExtensionUpdate
        ? `FlowPass v${meta.latestVersion} Required — Click to check`
        : `FlowPass v${meta.latestVersion} Available — Click to check`;
    }
    if (otaAlert) {
      otaAlert.hidden = false;
      if (otaAlertTitle) {
        otaAlertTitle.textContent = meta.requiresExtensionUpdate
          ? `Update Required (v${meta.latestVersion})`
          : `FlowPass v${meta.latestVersion} Available`;
      }
      if (otaAlertDesc) otaAlertDesc.textContent = meta.changelog || 'New update ready with updated Flow support.';
      if (otaAlertBtn && meta.releaseUrl) otaAlertBtn.href = meta.releaseUrl;
    }
  } else {
    if (otaBadge) otaBadge.hidden = true;
    if (otaIndicator) otaIndicator.hidden = true;
    if (otaBtn) otaBtn.title = 'Check for OTA updates';
    if (otaAlert) otaAlert.hidden = true;
  }

  if (meta.status === 'offline') {
    const errSuffix = meta.error ? ` (${meta.error})` : '';
    if (otaStatusText) otaStatusText.textContent = `Offline v${specVer}`;
    if (otaStatusPill) otaStatusPill.title = `Offline (cached spec v${specVer} active)${errSuffix} — Click to retry`;
    if (otaBeacon) otaBeacon.className = 'ota-beacon ota-beacon--offline';
  } else {
    const ago = formatRelativeTime(meta.lastSuccess);
    const agoSuffix = ago ? ` • Checked ${ago}` : '';
    if (otaStatusText) otaStatusText.textContent = `Spec v${specVer}`;
    if (otaStatusPill) otaStatusPill.title = `OTA Spec: Synced (v${specVer})${agoSuffix} — Click to refresh`;
    if (otaBeacon) otaBeacon.className = 'ota-beacon ota-beacon--synced';
  }
}

async function checkOta(force = false, resetCache = false) {
  if (otaBtn) {
    otaBtn.disabled = true;
    otaBtn.classList.add('is-syncing');
    otaBtn.title = 'Checking OTA updates…';
  }
  if (otaBeacon) otaBeacon.className = 'ota-beacon ota-beacon--checking';
  if (otaStatusText) otaStatusText.textContent = 'Checking…';
  if (otaStatusPill) otaStatusPill.title = 'Checking OTA updates…';

  try {
    const res = await chrome.runtime.sendMessage({
      type: 'checkOtaUpdate',
      force: !!force,
      resetCache: !!resetCache,
    });

    const safeRes = res ? reconcileFrontendMeta(res) : res;
    if (safeRes) {
      latestOtaMeta = safeRes;
      if (safeRes.spec) latestSpec = safeRes.spec;
    }

    if (safeRes?.specUpdated) {
      const nextVer = safeRes.specVersion || latestSpec?.v || 1;
      if (otaStatusText) otaStatusText.textContent = `Spec v${nextVer}`;
      if (otaStatusPill) otaStatusPill.title = `Spec updated to v${nextVer}!`;
      if (otaBeacon) otaBeacon.className = 'ota-beacon ota-beacon--synced';
      if (tab?.url?.startsWith(FLOW_URL)) {
        setStatus('reloadTab');
      }
    } else if (safeRes?.ok) {
      renderOtaState(safeRes, safeRes.spec);
      if (otaStatusText) {
        otaStatusText.textContent = safeRes.hasNewVersion
          ? `v${safeRes.latestVersion} Ready`
          : `Spec v${safeRes.specVersion || 1}`;
      }
    } else {
      const fallbackVer = safeRes?.specVersion || latestSpec?.v || 1;
      const errSuffix = safeRes?.error ? ` (${safeRes.error})` : '';
      if (otaStatusText) otaStatusText.textContent = `Offline v${fallbackVer}`;
      if (otaStatusPill) otaStatusPill.title = `Offline (cached spec active)${errSuffix} — Click to retry`;
      if (otaBeacon) otaBeacon.className = 'ota-beacon ota-beacon--offline';
      refreshErrorLogs();
    }
  } catch {
    const fallbackVer = latestSpec?.v || 1;
    if (otaStatusText) otaStatusText.textContent = `Offline v${fallbackVer}`;
    if (otaStatusPill) otaStatusPill.title = 'Offline (cached spec active) — Click to retry';
    if (otaBeacon) otaBeacon.className = 'ota-beacon ota-beacon--offline';
  } finally {
    setTimeout(() => {
      if (otaBtn) {
        otaBtn.disabled = false;
        otaBtn.classList.remove('is-syncing');
      }
    }, 500);
  }
}

function syncActionButtons(stateKey) {
  const isFlowTab = tab?.url?.startsWith(FLOW_URL);
  const needsReload = isFlowTab && ['reloadTab', 'saved', 'schemaMismatch', 'specUnavailable'].includes(stateKey);
  const isUnsupportedPage = isFlowTab && tab.url.includes(UNSUPPORTED_COUNTRY_PATH);

  if (reload) {
    reload.hidden = !isFlowTab;
    reload.classList.toggle('needs-reload', needsReload);
  }
  if (openBtn) {
    openBtn.classList.add('btn-primary');
    openBtn.classList.remove('btn-secondary');
  }
  if (reloadLabel) {
    if (isUnsupportedPage) {
      reloadLabel.textContent = 'Fix & Reload';
    } else if (needsReload) {
      reloadLabel.textContent = 'Reload Flow';
    } else {
      reloadLabel.textContent = 'Reload Tab';
    }
  }
}

function setStatus(stateKey) {
  const s = STATES[stateKey] || STATES.enabled;
  
  if (statusCard) {
    statusCard.setAttribute('data-state', s.dot);
  }

  if (statusPill) {
    statusPill.className = 'status-pill status-pill--' + s.dot;
  }
  if (statusPillText) {
    statusPillText.textContent = s.badge;
  }
  if (statusTitle) {
    statusTitle.textContent = s.title;
  }
  if (statusDesc) {
    statusDesc.textContent = s.desc;
  }
  if (interceptorState) {
    interceptorState.textContent = s.interceptor;
    interceptorState.className = 'matrix-value info-val info-val--' + s.dot;
  }

  if (statusEl) {
    statusEl.classList.toggle('is-strong', !!s.strong);
    const legacyDot = statusEl.querySelector('.status-dot');
    if (legacyDot) legacyDot.className = 'status-dot status-dot--' + s.dot;
    const legacyText = statusEl.querySelector('.status-text');
    if (legacyText) legacyText.textContent = s.desc;
  }

  if (['active', 'armed', 'enabled', 'saved'].includes(stateKey)) {
    setEnabled(true);
  } else if (stateKey === 'disabled') {
    setEnabled(false);
  }

  syncActionButtons(stateKey);
}

function setEnabled(enabled) {
  toggle.setAttribute('aria-checked', String(enabled));
  toggle.classList.toggle('is-checked', !!enabled);
}

function showError(msg) {
  if (errorEl) errorEl.textContent = msg || '';
  if (errorBox) errorBox.hidden = !msg;
}

function updateErrorUi(errors) {
  latestErrors = Array.isArray(errors) ? errors : [];
  const count = latestErrors.length;
  if (errorIndicator) errorIndicator.hidden = count === 0;
  if (clearErrorsBtn) clearErrorsBtn.hidden = count === 0;
  if (reportErrorCount) {
    reportErrorCount.textContent = count === 1 ? '1 log' : `${count} logs`;
    reportErrorCount.classList.toggle('has-errors', count > 0);
  }
  if (reportLogPreview) {
    reportLogPreview.textContent = '';
    reportLogPreview.hidden = count === 0;
    for (const entry of latestErrors.slice(0, 3)) {
      const row = document.createElement('div');
      row.className = 'report-log-item';
      const badge = document.createElement('span');
      badge.className = 'report-log-source';
      badge.textContent = entry.source || 'log';
      const msg = document.createElement('span');
      msg.className = 'report-log-msg';
      msg.textContent = entry.message || entry.code || 'Unknown error';
      msg.title = msg.textContent;
      row.append(badge, msg);
      reportLogPreview.appendChild(row);
    }
  }
}

async function refreshErrorLogs() {
  try {
    const res = await chrome.runtime.sendMessage({ type: 'getErrorLogs' });
    if (res?.ok) {
      updateErrorUi(res.errors);
    }
  } catch {}
}

function reportPopupError(code, err) {
  chrome.runtime.sendMessage({
    type: 'reportError',
    error: {
      source: 'panel',
      code,
      message: err?.message || String(err || 'Panel error'),
      stack: err?.stack || '',
    },
  }).then(() => refreshErrorLogs()).catch(() => {});
}

function showReportFeedback(msg) {
  if (!reportFeedback) return;
  reportFeedback.textContent = msg || '';
  reportFeedback.hidden = !msg;
}

function setReportDrawerOpen(open) {
  if (!reportDrawer) return;
  if (open && supportDrawer && !supportDrawer.hidden) {
    setSupportDrawerOpen(false);
  }
  reportDrawer.hidden = !open;
  if (reportBtn) reportBtn.setAttribute('aria-expanded', String(!!open));
  if (open) {
    refreshErrorLogs();
    showReportFeedback('');
    if (reportNote) {
      setTimeout(() => reportNote.focus(), 0);
    }
  }
}

let supportDrawerInitialized = false;
function showSupportFeedback(msg) {
  if (!supportDrawerFeedback) return;
  supportDrawerFeedback.textContent = msg || '';
  supportDrawerFeedback.hidden = !msg;
}

function initSupportDrawer() {
  if (supportDrawerInitialized) return;
  const cfg = window.FLOWPASS_SUPPORT_CONFIG;
  if (!cfg || cfg.enabled === false) {
    if (supportBtn) supportBtn.hidden = true;
    return;
  }
  supportDrawerInitialized = true;

  if (supportDrawerNote) {
    supportDrawerNote.textContent = cfg.header?.gratitudeNote || 'Thank you for using FlowPass!';
  }

  if (supportDrawerFinancial) {
    supportDrawerFinancial.textContent = '';
    const bmc = cfg.financial?.buyMeACoffee;
    if (bmc && bmc.enabled !== false) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'support-pill-btn support-pill-btn--bmc';
      btn.textContent = `☕ ${bmc.title || 'Buy Me a Coffee'}`;
      btn.onclick = () => chrome.tabs.create({ url: bmc.url });
      supportDrawerFinancial.appendChild(btn);
    }
    const others = (cfg.financial?.otherMethods || []).filter((m) => m && m.enabled !== false);
    others.forEach((method) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'support-pill-btn';
      btn.textContent = method.title;
      btn.onclick = () => chrome.tabs.create({ url: method.url });
      supportDrawerFinancial.appendChild(btn);
    });
    supportDrawerFinancial.hidden = supportDrawerFinancial.children.length === 0;
  }

  const currencies = (cfg.crypto?.currencies || []).filter((c) => c && c.enabled !== false);
  if (cfg.crypto?.enabled !== false && currencies.length && supportDrawerCrypto && supportCryptoTabs && supportCryptoAddr && supportCryptoCopy) {
    supportDrawerCrypto.hidden = false;
    supportCryptoTabs.textContent = '';
    let activeCurrency = currencies[0];
    let copyTimer = null;

    const selectCrypto = (currency, buttons) => {
      activeCurrency = currency;
      buttons.forEach((b, idx) => {
        const active = currencies[idx].id === currency.id;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-selected', String(active));
      });
      supportCryptoAddr.textContent = currency.address;
      supportCryptoAddr.title = `${currency.symbol} (${currency.network}): ${currency.address}`;
      supportCryptoCopy.textContent = 'Copy';
      supportCryptoCopy.classList.remove('is-copied');
    };

    const buttons = currencies.map((currency) => {
      const tabBtn = document.createElement('button');
      tabBtn.type = 'button';
      tabBtn.className = 'support-crypto-tab';
      tabBtn.setAttribute('role', 'tab');
      tabBtn.textContent = currency.symbol;
      tabBtn.title = `${currency.name} (${currency.network})`;
      supportCryptoTabs.appendChild(tabBtn);
      return tabBtn;
    });

    buttons.forEach((b, idx) => {
      b.onclick = () => selectCrypto(currencies[idx], buttons);
    });

    supportCryptoCopy.onclick = async () => {
      const ok = await copyToClipboard(activeCurrency.address);
      if (ok) {
        supportCryptoCopy.textContent = 'Copied ✓';
        supportCryptoCopy.classList.add('is-copied');
        showSupportFeedback(`${activeCurrency.symbol} (${activeCurrency.network}) address copied.`);
        if (copyTimer) clearTimeout(copyTimer);
        copyTimer = setTimeout(() => {
          supportCryptoCopy.textContent = 'Copy';
          supportCryptoCopy.classList.remove('is-copied');
        }, 1600);
      } else {
        showSupportFeedback('Could not access clipboard.');
      }
    };

    selectCrypto(currencies[0], buttons);
  }

  if (supportDrawerCommunity) {
    supportDrawerCommunity.textContent = '';
    const commItems = (cfg.community?.items || []).filter((i) => i && i.enabled !== false);
    commItems.forEach((item) => {
      if (item.type === 'share') {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'support-comm-chip';
        chip.textContent = item.title;
        chip.onclick = async () => {
          const payload = `${item.shareText ? item.shareText + ' ' : ''}${item.url}`;
          const ok = await copyToClipboard(payload);
          showSupportFeedback(ok ? 'Share link copied to clipboard!' : 'Could not copy share link.');
        };
        supportDrawerCommunity.appendChild(chip);
      } else if (item.type === 'social' && Array.isArray(item.links) && item.links[0]) {
        item.links.forEach((linkSpec) => {
          const chip = document.createElement('button');
          chip.type = 'button';
          chip.className = 'support-comm-chip';
          chip.textContent = linkSpec.label;
          chip.onclick = () => chrome.tabs.create({ url: linkSpec.url });
          supportDrawerCommunity.appendChild(chip);
        });
      } else if (item.url) {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'support-comm-chip';
        chip.textContent = item.title;
        chip.onclick = () => chrome.tabs.create({ url: item.url });
        supportDrawerCommunity.appendChild(chip);
      }
    });

    const fullPageChip = document.createElement('button');
    fullPageChip.type = 'button';
    fullPageChip.className = 'support-comm-chip';
    fullPageChip.textContent = 'More Ways →';
    fullPageChip.onclick = () => chrome.tabs.create({ url: chrome.runtime.getURL('info.html#support') });
    supportDrawerCommunity.appendChild(fullPageChip);
  }
}

function setSupportDrawerOpen(open) {
  if (!supportDrawer) return;
  if (open) {
    initSupportDrawer();
    if (reportDrawer && !reportDrawer.hidden) {
      setReportDrawerOpen(false);
    }
    showSupportFeedback('');
  }
  supportDrawer.hidden = !open;
  if (supportBtn) supportBtn.setAttribute('aria-expanded', String(!!open));
}

function getClientPlatformInfo() {
  const ua = navigator.userAgent || '';
  const uaData = navigator.userAgentData;
  if (uaData && Array.isArray(uaData.brands)) {
    const chromeBrand = uaData.brands.find(b => /chrom|edge|opera|brave/i.test(b.brand)) || uaData.brands[0];
    const platform = uaData.platform || 'Unknown OS';
    const browserStr = chromeBrand ? `${chromeBrand.brand} ${chromeBrand.version}` : 'Chromium';
    return `${platform} (${browserStr}) | ${ua}`;
  }
  return ua;
}

async function copyToClipboard(text) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {}
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

function buildReportData() {
  const version = chrome.runtime.getManifest?.()?.version || 'unknown';
  return FlowPassErrorReporter.buildGitHubIssueUrl({
    version,
    diagnostic: latestDiag,
    otaMeta: latestOtaMeta,
    spec: latestSpec,
    errors: latestErrors,
    userAgent: getClientPlatformInfo(),
    customNote: reportNote?.value || '',
  });
}

async function init() {
  showError('');
  try {
    const registered = await chrome.scripting.getRegisteredContentScripts({
      ids: [CONTENT_SCRIPT_ID]
    });
    const isEnabled = registered.length > 0;
    setEnabled(isEnabled);

    [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const isFlowTab = tab?.url?.startsWith(FLOW_URL);

    if (reload) reload.hidden = !isFlowTab;
    setStatus(isEnabled ? 'enabled' : 'disabled');

    if (isFlowTab) {
      try {
        const diag = await chrome.tabs.sendMessage(tab.id, { type: 'status' });
        latestDiag = diag || null;
        if (diag?.applied) {
          setStatus('active');
        } else if (diag?.state === 'armed') {
          setStatus('armed');
        } else if (diag?.state === 'awaiting-spec') {
          setStatus('awaitingSpec');
        } else if (diag?.state?.startsWith('spec unavailable') || diag?.state?.startsWith('spec invalid')) {
          setStatus('specUnavailable');
        } else if (diag?.state?.startsWith('schema mismatch')) {
          setStatus('schemaMismatch');
          // Auto-check OTA update when schema mismatch is detected
          checkOta(true).catch(() => {});
        } else if (isEnabled) {
          setStatus('reloadTab');
        }
      } catch {
        if (isEnabled) setStatus('reloadTab');
      }
    }

    // Load initial OTA sync status
    try {
      const otaRes = await chrome.runtime.sendMessage({ type: 'getOtaStatus' });
      if (otaRes?.ok) {
        latestOtaMeta = otaRes.meta;
        latestSpec = otaRes.spec;
        renderOtaState(otaRes.meta, otaRes.spec);
      }
    } catch {}

    await refreshErrorLogs();
  } finally {
    toggle.disabled = false;
  }
}

if (otaBtn) {
  otaBtn.onclick = () => checkOta(true);
}

if (otaStatusPill) {
  otaStatusPill.onclick = () => checkOta(true);
}

if (otaAlertBtn) {
  otaAlertBtn.onclick = () => {
    checkOta(true, true);
  };
}

if (reportBtn) {
  reportBtn.onclick = () => setReportDrawerOpen(reportDrawer?.hidden);
}

if (errorReportBtn) {
  errorReportBtn.onclick = () => {
    if (reportNote && !reportNote.value && errorEl?.textContent) {
      reportNote.value = errorEl.textContent;
    }
    setReportDrawerOpen(true);
  };
}

if (reportCloseBtn) {
  reportCloseBtn.onclick = () => setReportDrawerOpen(false);
}

if (supportBtn) {
  supportBtn.onclick = () => setSupportDrawerOpen(supportDrawer?.hidden);
}

if (supportCloseBtn) {
  supportCloseBtn.onclick = () => setSupportDrawerOpen(false);
}

if (submitGithubReport) {
  submitGithubReport.onclick = async () => {
    const report = buildReportData();
    if (report.truncated) {
      const copied = await copyToClipboard(report.fullMarkdown);
      if (copied) {
        showReportFeedback('Full diagnostics copied to clipboard (URL was shortened).');
      }
    }
    chrome.tabs.create({ url: report.url });
  };
}

if (copyDiagnosticsBtn) {
  copyDiagnosticsBtn.onclick = async () => {
    const report = buildReportData();
    const copied = await copyToClipboard(`# ${report.title}\n\n${report.fullMarkdown}`);
    if (copied) {
      showReportFeedback('Diagnostics copied to clipboard.');
      const label = copyDiagnosticsBtn.querySelector('span');
      if (label) label.textContent = 'Copied ✓';
      copyDiagnosticsBtn.classList.add('is-copied');
      setTimeout(() => {
        if (label) label.textContent = 'Copy';
        copyDiagnosticsBtn.classList.remove('is-copied');
      }, 1500);
    } else {
      showReportFeedback('Could not access clipboard.');
    }
  };
}

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && reportDrawer && !reportDrawer.hidden) {
    setReportDrawerOpen(false);
    reportBtn?.focus();
  }
  if (event.key === 'Escape' && supportDrawer && !supportDrawer.hidden) {
    setSupportDrawerOpen(false);
    supportBtn?.focus();
  }
});

if (clearErrorsBtn) {
  clearErrorsBtn.onclick = async () => {
    try {
      await chrome.storage.local.remove(['errorLogs']);
    } catch {}
    try {
      await chrome.runtime.sendMessage({ type: 'clearErrorLogs' });
    } catch {}
    updateErrorUi([]);
    showReportFeedback('Error logs cleared.');
  };
}

window.addEventListener('error', (event) => {
  reportPopupError('PANEL_UNCAUGHT_ERROR', event?.error || event?.message);
});

window.addEventListener('unhandledrejection', (event) => {
  reportPopupError('PANEL_UNHANDLED_REJECTION', event?.reason);
});

toggle.addEventListener('click', async () => {
  const nextState = toggle.getAttribute('aria-checked') !== 'true';
  toggle.disabled = true;
  showError('');

  try {
    const res = await chrome.runtime.sendMessage({
      type: 'setEnabled',
      enabled: nextState
    });
    if (!res?.ok) {
      throw new Error(res?.error || MSG_SAVE_FAILED);
    }
    setEnabled(nextState);
    setStatus(nextState ? 'saved' : 'disabled');
  } catch (err) {
    setEnabled(!nextState);
    showError(err.message);
  } finally {
    toggle.disabled = false;
  }
});

if (openBtn) {
  openBtn.onclick = () => chrome.tabs.create({ url: FLOW_URL });
}

if (reload) {
  reload.onclick = async () => {
    try {
      const currentTab = await chrome.tabs.get(tab.id);
      if (!currentTab?.url?.startsWith(FLOW_URL)) {
        throw new Error(MSG_PICK_FLOW_TAB);
      }
      const url = new URL(currentTab.url);
      if (url.pathname.endsWith(UNSUPPORTED_COUNTRY_PATH)) {
        url.pathname = url.pathname.replace(/\/unsupported-country$/, '');
        await chrome.tabs.update(tab.id, { url: url.href });
      } else {
        await chrome.tabs.reload(tab.id);
      }
      window.close();
    } catch (err) {
      showError(err.message);
    }
  };
}

init().catch(err => {
  showError(err.message);
});