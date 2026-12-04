importScripts('error-reporter.js');

const CURRENT_VERSION = '1.3.0';
const OTA_SPEC_URL = 'https://raw.githubusercontent.com/zephinax/flowpass/main/ota-spec.json';
const OTA_ALARM_NAME = 'flowpass-ota-check';
const OTA_CHECK_INTERVAL_MINS = 360; // 6 hours
const ERROR_STORAGE_KEY = 'errorLogs';

async function recordError(rawError) {
  try {
    const data = await chrome.storage.local.get([ERROR_STORAGE_KEY]);
    const nextLogs = FlowPassErrorReporter.appendErrorLog(data?.[ERROR_STORAGE_KEY], rawError);
    await chrome.storage.local.set({ [ERROR_STORAGE_KEY]: nextLogs });
    return nextLogs;
  } catch {
    return [];
  }
}

self.addEventListener('error', (event) => {
  recordError({
    source: 'background',
    code: 'UNCAUGHT_ERROR',
    message: event?.message || 'Uncaught service worker error',
    stack: event?.error?.stack || '',
  });
});

self.addEventListener('unhandledrejection', (event) => {
  const reason = event?.reason;
  recordError({
    source: 'background',
    code: 'UNHANDLED_REJECTION',
    message: reason?.message || String(reason || 'Unhandled promise rejection'),
    stack: reason?.stack || '',
  });
});

const registration = {
  id: 'flow-helper',
  matches: ['https://flow.google.com/*'],
  js: ['engine.js'],
  runAt: 'document_start',
  world: 'MAIN',
  persistAcrossSessions: true,
};
const REGISTRATIONS = [registration];
const REGISTRATION_IDS = REGISTRATIONS.map(a => a.id);

const LOCAL_SPEC = {
  v: 1,
  origin: 'https://flow.google.com',
  path: '/_/AiSandboxAngularFrontend/data/batchexecute',
  rpcids: 'cPZSdc',
  tag: 'wrb.fr',
  flagIndex: 30,
  minLength: 32,
};

function isValidSpec(s) {
  if (!s || typeof s !== 'object') return false;
  if (typeof s.origin !== 'string' || !s.origin.startsWith('https://')) return false;
  if (typeof s.path !== 'string' || !s.path.startsWith('/')) return false;
  if (typeof s.rpcids !== 'string' || !s.rpcids.trim()) return false;
  if (typeof s.tag !== 'string' || !s.tag.trim()) return false;
  if (!Number.isInteger(s.flagIndex) || s.flagIndex < 0 || s.flagIndex > 500) return false;
  return true;
}

function compareSemver(v1, v2) {
  const p1 = (v1 || '0').replace(/^v/, '').split('.').map(n => parseInt(n, 10) || 0);
  const p2 = (v2 || '0').replace(/^v/, '').split('.').map(n => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(p1.length, p2.length); i++) {
    const a = p1[i] || 0;
    const b = p2[i] || 0;
    if (a > b) return 1;
    if (a < b) return -1;
  }
  return 0;
}

async function getActiveSpec() {
  try {
    const data = await chrome.storage.local.get(['otaSpec']);
    if (data?.otaSpec && isValidSpec(data.otaSpec)) {
      return data.otaSpec;
    }
  } catch {}
  return LOCAL_SPEC;
}

async function broadcastSpecUpdate(spec) {
  try {
    const tabs = await chrome.tabs.query({ url: 'https://flow.google.com/*' });
    for (const tab of tabs) {
      if (tab.id) {
        chrome.tabs.sendMessage(tab.id, {
          type: 'cfc-flow-spec-update',
          spec,
        }).catch(() => {});
      }
    }
  } catch {}
}

async function checkOtaUpdate(force = false) {
  const currentSpec = await getActiveSpec();
  const storage = await chrome.storage.local.get(['otaMeta', 'otaSpec']);
  const lastCheck = storage.otaMeta?.lastCheck || 0;
  const now = Date.now();

  // If not forced and checked within last 10 minutes, return cached state
  if (!force && (now - lastCheck < 10 * 60 * 1000) && storage.otaMeta) {
    return {
      ok: true,
      cached: true,
      currentVersion: CURRENT_VERSION,
      ...storage.otaMeta,
      spec: storage.otaSpec || currentSpec,
    };
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 6000);

  try {
    const res = await fetch(`${OTA_SPEC_URL}?_t=${now}`, {
      signal: controller.signal,
      cache: 'no-store',
      headers: { 'Accept': 'application/json' },
    });
    clearTimeout(timeoutId);

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    const remoteData = await res.json();
    const remoteSpec = remoteData?.spec;
    const remoteVersion = remoteData?.version || CURRENT_VERSION;
    const hasNewVersion = compareSemver(remoteVersion, CURRENT_VERSION) > 0;
    let specUpdated = false;

    if (isValidSpec(remoteSpec)) {
      const remoteSpecVer = Number(remoteSpec.v) || 1;
      const currentSpecVer = Number(currentSpec.v) || 1;

      if (remoteSpecVer > currentSpecVer || force || JSON.stringify(remoteSpec) !== JSON.stringify(currentSpec)) {
        await chrome.storage.local.set({ otaSpec: remoteSpec });
        await broadcastSpecUpdate(remoteSpec);
        specUpdated = true;
      }
    }

    const otaMeta = {
      lastCheck: now,
      lastSuccess: now,
      latestVersion: remoteVersion,
      hasNewVersion,
      releaseUrl: remoteData?.releaseUrl || 'https://github.com/zephinax/flowpass/releases/latest',
      changelog: remoteData?.changelog || '',
      specVersion: remoteSpec?.v || currentSpec.v,
      status: 'synced',
    };

    await chrome.storage.local.set({ otaMeta });

    return {
      ok: true,
      specUpdated,
      currentVersion: CURRENT_VERSION,
      ...otaMeta,
      spec: remoteSpec || currentSpec,
    };
  } catch (err) {
    clearTimeout(timeoutId);
    recordError({
      source: 'ota',
      code: 'OTA_FETCH_FAILED',
      message: err?.message || 'OTA update check failed',
      stack: err?.stack || '',
      context: { specVersion: currentSpec.v },
    });
    const otaMeta = {
      ...(storage.otaMeta || {}),
      lastCheck: now,
      status: 'offline',
      error: err.message,
    };
    await chrome.storage.local.set({ otaMeta });
    return {
      ok: false,
      error: err.message,
      currentVersion: CURRENT_VERSION,
      latestVersion: storage.otaMeta?.latestVersion || CURRENT_VERSION,
      hasNewVersion: storage.otaMeta?.hasNewVersion || false,
      specVersion: currentSpec.v,
      spec: currentSpec,
      status: 'offline',
    };
  }
}

async function updateActionBadge(enabled = null) {
  try {
    if (!chrome.action) return;
    if (enabled === null) {
      const registered = await chrome.scripting.getRegisteredContentScripts({
        ids: REGISTRATION_IDS,
      });
      enabled = registered.length > 0;
    }

    const storage = await chrome.storage.local.get(['otaMeta']);
    const hasUpdate = storage.otaMeta?.hasNewVersion;

    if (hasUpdate) {
      await chrome.action.setBadgeText({ text: '!' });
      await chrome.action.setBadgeBackgroundColor({ color: '#f59e0b' });
    } else if (!enabled) {
      await chrome.action.setBadgeText({ text: 'OFF' });
      await chrome.action.setBadgeBackgroundColor({ color: '#64748b' });
    } else {
      await chrome.action.setBadgeText({ text: 'ON' });
      await chrome.action.setBadgeBackgroundColor({ color: '#10b981' });
    }

    if (typeof chrome.action.setBadgeTextColor === 'function') {
      await chrome.action.setBadgeTextColor({ color: '#ffffff' });
    }
  } catch {}
}

async function setupOtaAlarm() {
  try {
    chrome.alarms.get(OTA_ALARM_NAME, (alarm) => {
      if (!alarm) {
        chrome.alarms.create(OTA_ALARM_NAME, {
          periodInMinutes: OTA_CHECK_INTERVAL_MINS,
        });
      }
    });
  } catch {}
}

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === OTA_ALARM_NAME) {
    checkOtaUpdate(false).catch(() => {});
  }
});

let registering = null;

async function ensureRegistered() {
  if (registering) return registering;
  registering = (async () => {
    try {
      const registered = await chrome.scripting.getRegisteredContentScripts({
        ids: REGISTRATION_IDS,
      });
      if (registered.length === 0) {
        await chrome.scripting.registerContentScripts(REGISTRATIONS);
      }
      await updateActionBadge(true);
    } catch (err) {
      if (!String(err?.message).includes('Duplicate script ID')) {
        console.error('FlowPass setup failed:', err.message);
        recordError({
          source: 'background',
          code: 'SCRIPT_REGISTRATION_FAILED',
          message: err?.message || 'Failed to register content script',
          stack: err?.stack || '',
        });
      }
    } finally {
      registering = null;
    }
  })();
  return registering;
}

chrome.runtime.onInstalled.addListener(async () => {
  await ensureRegistered();
  await setupOtaAlarm();
  await updateActionBadge();
  checkOtaUpdate(false).catch(() => {});
});

chrome.runtime.onStartup.addListener(async () => {
  await ensureRegistered();
  await setupOtaAlarm();
  await updateActionBadge();
  checkOtaUpdate(false).catch(() => {});
});

ensureRegistered();
setupOtaAlarm();
updateActionBadge();

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id) return;

  if (message?.type === 'getSpec') {
    getActiveSpec().then(spec => sendResponse({ ok: true, spec }));
    return true;
  }

  if (message?.type === 'checkOtaUpdate') {
    checkOtaUpdate(!!message.force)
      .then(result => {
        updateActionBadge();
        sendResponse(result);
      })
      .catch(err => sendResponse({ ok: false, error: err.message }));
    return true;
  }

  if (message?.type === 'getOtaStatus') {
    (async () => {
      const currentSpec = await getActiveSpec();
      const storage = await chrome.storage.local.get(['otaMeta']);
      sendResponse({
        ok: true,
        currentVersion: CURRENT_VERSION,
        spec: currentSpec,
        meta: storage.otaMeta || null,
      });
    })().catch(err => sendResponse({ ok: false, error: err.message }));
    return true;
  }

  if (message?.type === 'reportError' && message.error) {
    recordError(message.error)
      .then(errors => sendResponse({ ok: true, count: errors.length }))
      .catch(err => sendResponse({ ok: false, error: err.message }));
    return true;
  }

  if (message?.type === 'getErrorLogs') {
    chrome.storage.local.get([ERROR_STORAGE_KEY])
      .then(data => sendResponse({ ok: true, errors: Array.isArray(data?.[ERROR_STORAGE_KEY]) ? data[ERROR_STORAGE_KEY] : [] }))
      .catch(err => sendResponse({ ok: false, error: err.message, errors: [] }));
    return true;
  }

  if (message?.type === 'clearErrorLogs') {
    chrome.storage.local.remove([ERROR_STORAGE_KEY])
      .then(() => sendResponse({ ok: true }))
      .catch(err => sendResponse({ ok: false, error: err.message }));
    return true;
  }

  if (!sender.tab && message?.type === 'setEnabled') {
    (async () => {
      const registered = await chrome.scripting.getRegisteredContentScripts({
        ids: REGISTRATION_IDS,
      });
      if (message.enabled && registered.length === 0) {
        await chrome.scripting.registerContentScripts(REGISTRATIONS);
      } else if (!message.enabled && registered.length > 0) {
        await chrome.scripting.unregisterContentScripts({
          ids: REGISTRATION_IDS,
        });
      }
      await updateActionBadge(message.enabled);
      sendResponse({ ok: true });
    })().catch(err => sendResponse({ ok: false, error: err.message }));
    return true;
  }
});