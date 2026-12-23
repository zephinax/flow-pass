(function (root) {
  'use strict';

  const DEFAULT_RELEASE_URL = 'https://github.com/zephinax/flow-pass/releases/latest';
  const ALLOWED_ORIGINS = new Set(['https://flow.google.com']);

  function isValidSpec(s) {
    if (!s || typeof s !== 'object') return false;
    if (typeof s.origin !== 'string') return false;
    if (!ALLOWED_ORIGINS.has(s.origin) && !/^https:\/\/[a-z0-9.-]+\.google\.com$/i.test(s.origin)) {
      return false;
    }
    if (typeof s.path !== 'string' || !s.path.startsWith('/') || s.path.length > 256) return false;
    if (typeof s.rpcids !== 'string' || !s.rpcids.trim() || s.rpcids.length > 64) return false;
    if (typeof s.tag !== 'string' || !s.tag.trim() || s.tag.length > 64) return false;
    if (!Number.isInteger(s.flagIndex) || s.flagIndex < 0 || s.flagIndex > 500) return false;
    if (s.v !== undefined && (!Number.isFinite(Number(s.v)) || Number(s.v) < 1)) return false;
    if (s.minLength !== undefined && (!Number.isInteger(s.minLength) || s.minLength < 0 || s.minLength > 1000)) {
      return false;
    }
    return true;
  }

  function compareSemver(v1, v2) {
    const parse = (v) =>
      String(v || '0')
        .trim()
        .replace(/^v/i, '')
        .split('-')[0]
        .split('.')
        .map((n) => parseInt(n, 10) || 0);

    const p1 = parse(v1);
    const p2 = parse(v2);
    for (let i = 0; i < Math.max(p1.length, p2.length); i++) {
      const a = p1[i] || 0;
      const b = p2[i] || 0;
      if (a > b) return 1;
      if (a < b) return -1;
    }
    return 0;
  }

  function sanitizeReleaseUrl(rawUrl) {
    if (typeof rawUrl !== 'string' || !rawUrl.trim()) return DEFAULT_RELEASE_URL;
    try {
      const parsed = new URL(rawUrl.trim());
      if (parsed.protocol !== 'https:' || parsed.hostname !== 'github.com') {
        return DEFAULT_RELEASE_URL;
      }
      if (
        !parsed.pathname.startsWith('/zephinax/flow-pass') &&
        !parsed.pathname.startsWith('/zephinax/flowpass')
      ) {
        return DEFAULT_RELEASE_URL;
      }
      return parsed.href;
    } catch {
      return DEFAULT_RELEASE_URL;
    }
  }

  function selectActiveSpec(cachedSpec, localSpec) {
    if (cachedSpec && isValidSpec(cachedSpec)) {
      const cachedVer = Number(cachedSpec.v) || 1;
      const localVer = Number(localSpec?.v) || 1;
      if (cachedVer >= localVer) {
        return cachedSpec;
      }
    }
    return localSpec;
  }

  function isExtensionCompatible(currentVersion, minExtensionVersion) {
    if (!minExtensionVersion) return true;
    return compareSemver(currentVersion, minExtensionVersion) >= 0;
  }

  function reconcileOtaMeta(meta, currentVersion) {
    if (!meta || typeof meta !== 'object') return meta;
    const latestVersion = meta.latestVersion || currentVersion;
    const hasNewVersion = compareSemver(latestVersion, currentVersion) > 0;
    const compatible = isExtensionCompatible(currentVersion, meta.minExtensionVersion);
    return {
      ...meta,
      latestVersion,
      hasNewVersion: hasNewVersion || !compatible,
      requiresExtensionUpdate: !compatible,
    };
  }

  function shouldApplyRemoteSpec(remoteSpec, currentSpec) {
    if (!isValidSpec(remoteSpec)) return false;
    const remoteVer = Number(remoteSpec.v) || 1;
    const currentVer = Number(currentSpec?.v) || 1;
    if (remoteVer < currentVer) return false;
    if (remoteVer > currentVer) return true;
    return JSON.stringify(remoteSpec) !== JSON.stringify(currentSpec);
  }

  const api = {
    DEFAULT_RELEASE_URL,
    isValidSpec,
    compareSemver,
    sanitizeReleaseUrl,
    selectActiveSpec,
    isExtensionCompatible,
    reconcileOtaMeta,
    shouldApplyRemoteSpec,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.FlowPassOtaUtils = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
