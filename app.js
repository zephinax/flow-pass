importScripts('error-reporter.js', 'ota-utils.js');

const CURRENT_VERSION =
  (typeof chrome !== 'undefined' && chrome.runtime?.getManifest?.()?.version) || '1.4.1';
const OTA_ENDPOINTS = [
  {
    url: 'https://raw.githubusercontent.com/zephinax/flow-pass/main/ota-spec.json',
    headers: { Accept: 'application/json' },
  },
  {
    url: 'https://raw.githubusercontent.com/zephinax/flowpass/main/ota-spec.json',
    headers: { Accept: 'application/json' },
  },
  {
    url: 'https://api.github.com/repos/zephinax/flow-pass/contents/ota-spec.json',
    headers: { Accept: 'application/vnd.github.raw+json' },
  },
];
const OTA_FETCH_TIMEOUT_MS = 6000;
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

async function clearOtaErrors() {
  try {
    const data = await chrome.storage.local.get([ERROR_STORAGE_KEY]);
    const existing = data?.[ERROR_STORAGE_KEY];
    if (!Array.isArray(existing) || existing.length === 0) return;
    const filtered = existing.filter((entry) => !(entry?.source === 'ota' && entry?.code === 'OTA_FETCH_FAILED'));
    if (filtered.length !== existing.length) {
      await chrome.storage.local.set({ [ERROR_STORAGE_KEY]: filtered });
    }
  } catch {}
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

const {
  isValidSpec,
  compareSemver,
  sanitizeReleaseUrl,
  selectActiveSpec,
  isExtensionCompatible,
  reconcileOtaMeta,
  shouldApplyRemoteSpec,
} = FlowPassOtaUtils;

async function getReconciledOtaMeta(rawMeta) {
  if (!rawMeta || typeof rawMeta !== 'object') return null;
  const reconciled = reconcileOtaMeta(rawMeta, CURRENT_VERSION);
  if (
    reconciled.hasNewVersion !== rawMeta.hasNewVersion ||
    reconciled.requiresExtensionUpdate !== rawMeta.requiresExtensionUpdate
  ) {
    try {
      await chrome.storage.local.set({ otaMeta: reconciled });
    } catch {}
  }
  return reconciled;
}

async function getActiveSpec() {
  try {
    const data = await chrome.storage.local.get(['otaSpec']);
    return selectActiveSpec(data?.otaSpec, LOCAL_SPEC);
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

async function fetchRemoteOtaSpec(now, { etag = null, force = false } = {}) {
  const failures = [];

  for (const endpoint of OTA_ENDPOINTS) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), OTA_FETCH_TIMEOUT_MS);
    const headers = { ...endpoint.headers };
    if (!force && etag) {
      headers['If-None-Match'] = etag;
    }

    try {
      const requestUrl = !force && etag ? endpoint.url : `${endpoint.url}?_t=${now}`;
      const res = await fetch(requestUrl, {
        signal: controller.signal,
        cache: 'no-store',
        headers,
      });
      clearTimeout(timeoutId);

      if (res.status === 304) {
        return {
          notModified: true,
          etag: res.headers.get('etag') || etag,
          data: null,
        };
      }

      if (!res.ok) {
        failures.push(`${new URL(endpoint.url).hostname}: HTTP ${res.status}`);
        continue;
      }

      const data = await res.json();
      if (!data || typeof data !== 'object') {
        failures.push(`${new URL(endpoint.url).hostname}: Invalid JSON`);
        continue;
      }

      return {
        notModified: false,
        etag: res.headers.get('etag') || null,
        data,
      };
    } catch (err) {
      clearTimeout(timeoutId);
      const reason = err?.name === 'AbortError' ? 'Timeout' : (err?.message || 'Fetch error');
      failures.push(`${new URL(endpoint.url).hostname}: ${reason}`);
    }
  }

  const error = new Error(failures[0] || 'OTA update check failed');
  error.detail = failures.join(' | ');
  throw error;
}

let otaCheckInFlight = null;

async function checkOtaUpdate(force = false) {
  if (otaCheckInFlight) return otaCheckInFlight;

  otaCheckInFlight = (async () => {
    const currentSpec = await getActiveSpec();
    const storage = await chrome.storage.local.get(['otaMeta', 'otaSpec']);
    const storedMeta = await getReconciledOtaMeta(storage.otaMeta);
    const lastCheck = storedMeta?.lastCheck || 0;
    const now = Date.now();

    // If not forced and checked within last 10 minutes, return cached state
    if (!force && (now - lastCheck < 10 * 60 * 1000) && storedMeta) {
      return {
        ok: true,
        cached: true,
        currentVersion: CURRENT_VERSION,
        ...storedMeta,
        spec: storage.otaSpec || currentSpec,
      };
    }

    const isOnline = typeof navigator === 'undefined' || navigator.onLine !== false;
    if (!isOnline) {
      const otaMeta = reconcileOtaMeta({
        ...(storedMeta || {}),
        lastCheck: now,
        status: 'offline',
        error: 'Browser offline',
      }, CURRENT_VERSION);
      await chrome.storage.local.set({ otaMeta });
      return {
        ok: false,
        error: 'Browser offline',
        currentVersion: CURRENT_VERSION,
        latestVersion: otaMeta.latestVersion || CURRENT_VERSION,
        hasNewVersion: otaMeta.hasNewVersion || false,
        specVersion: currentSpec.v,
        spec: currentSpec,
        status: 'offline',
      };
    }

    try {
      const fetchResult = await fetchRemoteOtaSpec(now, {
        etag: storedMeta?.etag || null,
        force,
      });

      if (fetchResult.notModified && storedMeta) {
        const otaMeta = reconcileOtaMeta({
          ...storedMeta,
          lastCheck: now,
          lastSuccess: now,
          etag: fetchResult.etag || storedMeta.etag || null,
          status: 'synced',
          error: undefined,
        }, CURRENT_VERSION);
        await chrome.storage.local.set({ otaMeta });
        await clearOtaErrors();
        return {
          ok: true,
          notModified: true,
          specUpdated: false,
          currentVersion: CURRENT_VERSION,
          ...otaMeta,
          spec: currentSpec,
        };
      }

      const remoteData = fetchResult.data;
      const remoteSpec = remoteData?.spec;
      const remoteVersion = remoteData?.version || CURRENT_VERSION;
      const hasNewVersion = compareSemver(remoteVersion, CURRENT_VERSION) > 0;
      const compatible = isExtensionCompatible(CURRENT_VERSION, remoteData?.minExtensionVersion);
      let activeSpec = currentSpec;
      let specUpdated = false;

      if (compatible && shouldApplyRemoteSpec(remoteSpec, currentSpec)) {
        await chrome.storage.local.set({ otaSpec: remoteSpec });
        await broadcastSpecUpdate(remoteSpec);
        activeSpec = remoteSpec;
        specUpdated = true;
      }

      const otaMeta = {
        lastCheck: now,
        lastSuccess: now,
        latestVersion: remoteVersion,
        hasNewVersion: hasNewVersion || !compatible,
        requiresExtensionUpdate: !compatible,
        minExtensionVersion: remoteData?.minExtensionVersion || null,
        releaseUrl: sanitizeReleaseUrl(remoteData?.releaseUrl),
        changelog: typeof remoteData?.changelog === 'string' ? remoteData.changelog.slice(0, 300) : '',
        specVersion: activeSpec.v,
        etag: fetchResult.etag || null,
        status: 'synced',
      };

      await chrome.storage.local.set({ otaMeta });
      await clearOtaErrors();

      return {
        ok: true,
        specUpdated,
        currentVersion: CURRENT_VERSION,
        ...otaMeta,
        spec: activeSpec,
      };
    } catch (err) {
      if (force && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
        recordError({
          source: 'ota',
          code: 'OTA_FETCH_FAILED',
          message: err?.message || 'OTA update check failed',
          detail: err?.detail || '',
          stack: err?.stack || '',
          context: { specVersion: currentSpec.v },
        });
      }
      const otaMeta = reconcileOtaMeta({
        ...(storedMeta || {}),
        lastCheck: now,
        status: 'offline',
        error: err.message,
      }, CURRENT_VERSION);
      await chrome.storage.local.set({ otaMeta });
      return {
        ok: false,
        error: err.message,
        currentVersion: CURRENT_VERSION,
        latestVersion: otaMeta.latestVersion || CURRENT_VERSION,
        hasNewVersion: otaMeta.hasNewVersion || false,
        specVersion: currentSpec.v,
        spec: currentSpec,
        status: 'offline',
      };
    }
  })().finally(() => {
    otaCheckInFlight = null;
  });

  return otaCheckInFlight;
}

const ACTION_ICONS_COLOR = {
  16: 'assets/icon-16.png',
  32: 'assets/icon-32.png',
  48: 'assets/icon-48.png',
  128: 'assets/icon-128.png',
};

const ACTION_ICONS_GRAY = {
  16: 'assets/icon-gray-16.png',
  32: 'assets/icon-gray-32.png',
  48: 'assets/icon-gray-48.png',
  128: 'assets/icon-gray-128.png',
};

async function updateActionBadge(enabled = null) {
  try {
    if (!chrome.action) return;
    try {
      await chrome.action.setBadgeText({ text: '' });
    } catch {}

    if (enabled === null) {
      const registered = await chrome.scripting.getRegisteredContentScripts({
        ids: REGISTRATION_IDS,
      });
      enabled = registered.length > 0;
    }

    await chrome.action.setIcon({
      path: enabled ? ACTION_ICONS_COLOR : ACTION_ICONS_GRAY,
    });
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
  checkOtaUpdate(true).then(() => updateActionBadge()).catch(() => {});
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
    (async () => {
      if (message.resetCache) {
        await chrome.storage.local.remove(['otaMeta', 'otaSpec']);
      }
      const result = await checkOtaUpdate(!!message.force || !!message.resetCache);
      await updateActionBadge();
      sendResponse(result);
    })().catch(err => sendResponse({ ok: false, error: err.message }));
    return true;
  }

  if (message?.type === 'getOtaStatus') {
    (async () => {
      const currentSpec = await getActiveSpec();
      const storage = await chrome.storage.local.get(['otaMeta']);
      const meta = await getReconciledOtaMeta(storage.otaMeta);
      updateActionBadge();
      sendResponse({
        ok: true,
        currentVersion: CURRENT_VERSION,
        spec: currentSpec,
        meta: meta || null,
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