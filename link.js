'use strict';

const SPEC_MESSAGE_TYPE = 'cfc-flow-spec';
const SPEC_REQUEST_TYPE = 'cfc-flow-spec-request';
let cachedSpec;

async function getSpec() {
  if (cachedSpec !== undefined) return cachedSpec;
  try {
    const res = await chrome.runtime.sendMessage({ type: 'getSpec' });
    cachedSpec = res?.ok && res.spec ? res.spec : null;
  } catch {
    cachedSpec = null;
  }
  return cachedSpec;
}

function postSpecToWindow(spec) {
  window.postMessage({ type: SPEC_MESSAGE_TYPE, spec }, location.origin);
}

window.addEventListener('message', (event) => {
  if (event.source !== window) return;
  if (event.data?.type !== SPEC_REQUEST_TYPE) return;
  getSpec().then(postSpecToWindow);
});

chrome.runtime.onMessage.addListener((message) => {
  if (message?.type === 'cfc-flow-spec-update' && message.spec) {
    cachedSpec = message.spec;
    postSpecToWindow(message.spec);
  }
});

// Auto-recover from /unsupported-country if FlowPass is active
if (typeof location !== 'undefined' && location.pathname.includes('/unsupported-country')) {
  getSpec().then((spec) => {
    if (spec) {
      const cleanPath = location.pathname.replace(/\/unsupported-country\/?$/, '') || '/';
      const targetUrl = location.origin + cleanPath + location.search + location.hash;
      location.replace(targetUrl);
    }
  }).catch(() => {});
}

getSpec().then(postSpecToWindow);