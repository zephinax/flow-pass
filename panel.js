const FLOW_URL = 'https://flow.google.com/';
const CONTENT_SCRIPT_ID = 'flow-helper';
const UNSUPPORTED_COUNTRY_PATH = '/unsupported-country';

const STATES = {
  active: {
    dot: 'ok',
    badge: 'ACTIVE',
    title: 'Protection Active',
    desc: 'Helper is active on this tab — region check patched.',
    interceptor: 'Active & Patched',
    strong: true,
    text: 'Helper is active on this tab — region check patched.'
  },
  armed: {
    dot: 'armed',
    badge: 'READY',
    title: 'Ready & Waiting',
    desc: 'Armed and waiting for Flow’s config response…',
    interceptor: 'Armed',
    strong: false,
    text: 'Armed and waiting for Flow’s config response…'
  },
  enabled: {
    dot: 'ok',
    badge: 'ENABLED',
    title: 'Protection Enabled',
    desc: 'Helper is enabled. Open or reload Flow to apply.',
    interceptor: 'Armed',
    strong: true,
    text: 'Helper is on. Reload your Flow tabs to apply.'
  },
  disabled: {
    dot: 'idle',
    badge: 'DISABLED',
    title: 'Protection Off',
    desc: 'Helper is off. Flow will show unsupported country.',
    interceptor: 'Disabled',
    strong: false,
    text: 'Helper is off. Flow may show the unsupported-country page.'
  },
  reloadTab: {
    dot: 'warn',
    badge: 'RELOAD',
    title: 'Reload Required',
    desc: 'Reload this Flow tab to activate the helper.',
    interceptor: 'Pending Reload',
    strong: false,
    text: 'Reload this Flow tab to activate the helper.'
  },
  saved: {
    dot: 'ok',
    badge: 'SAVED',
    title: 'Settings Saved',
    desc: 'Saved. Reload any open Flow tabs to apply.',
    interceptor: 'Armed',
    strong: true,
    text: 'Saved. Reload any open Flow tabs to apply.'
  },
  schemaMismatch: {
    dot: 'bad',
    badge: 'UPDATE',
    title: 'Update Needed',
    desc: 'Flow config changed — helper needs an update.',
    interceptor: 'Schema Mismatch',
    strong: true,
    text: 'Flow may have changed — the helper needs an update.'
  },
  specUnavailable: {
    dot: 'warn',
    badge: 'WARNING',
    title: 'Check Config',
    desc: 'Specification check failed. Try reloading tab.',
    interceptor: 'Check Failed',
    strong: true,
    text: 'Couldn’t reach FlowPass server. Check your connection and reload.'
  },
  awaitingSpec: {
    dot: 'armed',
    badge: 'STARTING',
    title: 'Starting Up',
    desc: 'Initializing local configuration… almost ready.',
    interceptor: 'Initializing',
    strong: false,
    text: 'Connecting to FlowPass… almost ready.'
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
const reportNote = document.getElementById('report-note');
const submitGithubReport = document.getElementById('submit-github-report');
const copyDiagnosticsBtn = document.getElementById('copy-diagnostics');
const clearErrorsBtn = document.getElementById('clear-errors');
const reportFeedback = document.getElementById('report-feedback');

let tab;
let latestDiag = null;
let latestOtaMeta = null;
let latestSpec = null;
let latestErrors = [];

function renderOtaState(meta, spec) {
  const specVer = spec?.v || 1;
  if (!meta) {
    if (otaStatusText) otaStatusText.textContent = `Spec v${specVer}`;
    if (otaStatusPill) otaStatusPill.title = `OTA Spec: Synced (v${specVer}) — Click to refresh`;
    if (otaBeacon) otaBeacon.className = 'ota-beacon ota-beacon--synced';
    if (otaIndicator) otaIndicator.hidden = true;
    return;
  }

  if (meta.hasNewVersion) {
    if (otaBadge) otaBadge.hidden = false;
    if (otaIndicator) otaIndicator.hidden = false;
    if (otaBtn) otaBtn.title = `FlowPass v${meta.latestVersion} Available — Click to check`;
    if (otaAlert) {
      otaAlert.hidden = false;
      if (otaAlertTitle) otaAlertTitle.textContent = `FlowPass v${meta.latestVersion} Available`;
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
    if (otaStatusText) otaStatusText.textContent = `Offline v${specVer}`;
    if (otaStatusPill) otaStatusPill.title = `Offline (cached spec v${specVer} active) — Click to retry`;
    if (otaBeacon) otaBeacon.className = 'ota-beacon ota-beacon--offline';
  } else {
    if (otaStatusText) otaStatusText.textContent = `Spec v${specVer}`;
    if (otaStatusPill) otaStatusPill.title = `OTA Spec: Synced (v${specVer}) — Click to refresh`;
    if (otaBeacon) otaBeacon.className = 'ota-beacon ota-beacon--synced';
  }
}

async function checkOta(force = false) {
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
    });

    if (res) {
      latestOtaMeta = res;
      if (res.spec) latestSpec = res.spec;
    }

    if (res?.specUpdated) {
      const nextVer = res.specVersion || 2;
      if (otaStatusText) otaStatusText.textContent = `Spec v${nextVer}`;
      if (otaStatusPill) otaStatusPill.title = `Spec updated to v${nextVer}!`;
      if (otaBeacon) otaBeacon.className = 'ota-beacon ota-beacon--synced';
      if (tab?.url?.startsWith(FLOW_URL)) {
        setStatus('reloadTab');
      }
    } else if (res?.ok) {
      renderOtaState(res, res.spec);
      if (otaStatusText) {
        otaStatusText.textContent = res.hasNewVersion
          ? `v${res.latestVersion} Ready`
          : `Spec v${res.specVersion || 1}`;
      }
    } else {
      const fallbackVer = res?.specVersion || latestSpec?.v || 1;
      if (otaStatusText) otaStatusText.textContent = `Offline v${fallbackVer}`;
      if (otaStatusPill) otaStatusPill.title = 'Offline (cached spec active) — Click to retry';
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

function setReportDrawerOpen(open) {
  if (!reportDrawer) return;
  reportDrawer.hidden = !open;
  if (reportBtn) reportBtn.setAttribute('aria-expanded', String(!!open));
  if (open) {
    refreshErrorLogs();
    if (reportFeedback) {
      reportFeedback.textContent = 'Zero telemetry — nothing is sent automatically.';
    }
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
    userAgent: navigator.userAgent,
    customNote: reportNote?.value || '',
  });
}

async function init() {
  showError('');
  const registered = await chrome.scripting.getRegisteredContentScripts({
    ids: [CONTENT_SCRIPT_ID]
  });
  const isEnabled = registered.length > 0;
  setEnabled(isEnabled);

  [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const isFlowTab = tab?.url?.startsWith(FLOW_URL);

  if (reload) reload.hidden = !isFlowTab;
  setStatus(isEnabled ? 'enabled' : 'disabled');

  if (isFlowTab && isEnabled) {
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
      } else {
        setStatus('reloadTab');
      }
    } catch {
      setStatus('reloadTab');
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

  toggle.disabled = false;
}

if (otaBtn) {
  otaBtn.onclick = () => checkOta(true);
}

if (otaStatusPill) {
  otaStatusPill.onclick = () => checkOta(true);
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

if (submitGithubReport) {
  submitGithubReport.onclick = async () => {
    const report = buildReportData();
    if (report.truncated && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(report.fullMarkdown);
        if (reportFeedback) {
          reportFeedback.textContent = 'Full diagnostics copied to clipboard (URL was shortened).';
        }
      } catch {}
    }
    chrome.tabs.create({ url: report.url });
  };
}

if (copyDiagnosticsBtn) {
  copyDiagnosticsBtn.onclick = async () => {
    const report = buildReportData();
    try {
      await navigator.clipboard.writeText(`# ${report.title}\n\n${report.fullMarkdown}`);
      if (reportFeedback) reportFeedback.textContent = 'Sanitized diagnostics copied to clipboard.';
    } catch {
      if (reportFeedback) reportFeedback.textContent = 'Could not access clipboard.';
    }
  };
}

if (clearErrorsBtn) {
  clearErrorsBtn.onclick = async () => {
    try {
      await chrome.runtime.sendMessage({ type: 'clearErrorLogs' });
      updateErrorUi([]);
      if (reportFeedback) reportFeedback.textContent = 'Local error logs cleared.';
    } catch {}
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