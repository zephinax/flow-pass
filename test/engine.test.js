'use strict';

const assert = require('assert');
const engine = require('../engine.js');
const otaSpec = require('../ota-spec.json');

console.log('🧪 Starting FlowPass Automated Unit Tests...\n');

// ---------------------------------------------------------------------------
// 1. URL Matching Tests (isBatchexecuteRequest)
// ---------------------------------------------------------------------------
console.log('▶ Test Suite 1: RPC Endpoint Matching');

assert.strictEqual(
  engine.isBatchexecuteRequest('https://flow.google.com/_/AiSandboxAngularFrontend/data/batchexecute?rpcids=cPZSdc'),
  true,
  'Should match exact Google Flow batchexecute RPC request'
);

assert.strictEqual(
  engine.isBatchexecuteRequest('https://flow.google.com/_/AiSandboxAngularFrontend/data/batchexecute?rpcids=other,cPZSdc,another'),
  true,
  'Should match bundled batchexecute requests with multiple rpcids'
);

assert.strictEqual(
  engine.isBatchexecuteRequest('/_/AiSandboxAngularFrontend/data/batchexecute?rpcids=cPZSdc'),
  true,
  'Should match relative batchexecute paths on flow.google.com'
);

assert.strictEqual(
  engine.isBatchexecuteRequest('https://flow.google.com/home'),
  false,
  'Should reject non-batchexecute Flow URLs'
);

assert.strictEqual(
  engine.isBatchexecuteRequest('https://evil.com/_/AiSandboxAngularFrontend/data/batchexecute?rpcids=cPZSdc'),
  false,
  'Should reject untrusted origins'
);

assert.strictEqual(
  engine.isBatchexecuteRequest(''),
  false,
  'Should safely handle empty input'
);

console.log('  ✔ All RPC Endpoint matching tests passed.\n');

// ---------------------------------------------------------------------------
// 2. Response Body Patching Tests (patchResponseBody)
// ---------------------------------------------------------------------------
console.log('▶ Test Suite 2: Batchexecute Payload Patching');

// Generate a mock response matching Google batchexecute chunk format
function makeMockResponse(payloadArray) {
  const envelope = [
    ["wrb.fr", "cPZSdc", JSON.stringify(payloadArray), null, null, null, 1]
  ];
  const jsonStr = JSON.stringify(envelope);
  const len = Buffer.byteLength(jsonStr, 'utf8');
  return `${len}\n${jsonStr}\n`;
}

// Case A: Standard payload with fewer than 32 elements (needs expansion)
const shortPayload = ["session_id", "user_token"];
const mockShortResponse = makeMockResponse(shortPayload);

const patchedA = engine.patch(mockShortResponse);
assert.ok(patchedA && patchedA.body, 'Patch should return patched body');

const linesA = patchedA.body.trim().split('\n');
const parsedEnvelopeA = JSON.parse(linesA[1]);
const patchedPayloadA = JSON.parse(parsedEnvelopeA[0][2]);

assert.strictEqual(patchedPayloadA[30], true, 'Flag index 30 should be set to true');
assert.strictEqual(patchedPayloadA[31], true, 'Age restriction index 31 should be set to true');
assert.strictEqual(patchedPayloadA[0], "session_id", 'Original data at index 0 should be preserved');

// Verify that chunk byte length line was updated correctly
const newLengthA = Number(linesA[0]);
const actualByteLenA = Buffer.byteLength(linesA[1], 'utf8');
assert.strictEqual(newLengthA, actualByteLenA, 'Header line length must match new JSON byte length exactly');

console.log('  ✔ Payload expansion and region flag patching passed.');

// Case B: Existing flag was false (verify beforeValue and toggle)
const payloadWithFalse = new Array(35).fill(null);
payloadWithFalse[30] = false;
payloadWithFalse[31] = false;
const mockFalseResponse = makeMockResponse(payloadWithFalse);

const patchedB = engine.patch(mockFalseResponse);
assert.strictEqual(patchedB.before, false, 'beforeValue should capture the pre-patched flag value');
const parsedEnvelopeB = JSON.parse(patchedB.body.trim().split('\n')[1]);
const patchedPayloadB = JSON.parse(parsedEnvelopeB[0][2]);
assert.strictEqual(patchedPayloadB[30], true, 'Flag at index 30 must be true');
assert.strictEqual(patchedPayloadB[31], true, 'Flag at index 31 must be true');

console.log('  ✔ Pre-existing false flag toggle and beforeValue capture passed.');

// Case C: Unrelated RPCs should remain untouched
const unrelatedEnvelope = [
  ["wrb.fr", "UNRELATED_RPC", "[\"ignored\"]", null, null, null, 1],
  ["wrb.fr", "cPZSdc", JSON.stringify(["flow_token"]), null, null, null, 2]
];
const jsonStrC = JSON.stringify(unrelatedEnvelope);
const mockMixedResponse = `${Buffer.byteLength(jsonStrC, 'utf8')}\n${jsonStrC}\n`;
const patchedC = engine.patch(mockMixedResponse);
const parsedEnvelopeC = JSON.parse(patchedC.body.trim().split('\n')[1]);

assert.strictEqual(parsedEnvelopeC[0][1], "UNRELATED_RPC", 'Unrelated RPC must remain intact');
assert.strictEqual(parsedEnvelopeC[0][2], "[\"ignored\"]", 'Unrelated RPC payload must remain unchanged');
assert.strictEqual(JSON.parse(parsedEnvelopeC[1][2])[30], true, 'Target RPC in same chunk must be patched');

console.log('  ✔ Multi-RPC chunk preservation passed.');

// Case D: Error when expected RPC is missing
assert.throws(() => {
  engine.patch("15\n[[\"wrb.fr\",\"OTHER\"]]");
}, /Expected at least one config response/, 'Should throw if target RPC is not present');

console.log('  ✔ Missing RPC schema mismatch guard passed.\n');

// ---------------------------------------------------------------------------
// 3. OTA Spec Integrity & Utils Tests
// ---------------------------------------------------------------------------
console.log('▶ Test Suite 3: OTA Specification & Utils Validation');
const otaUtils = require('../ota-utils.js');

assert.ok(otaSpec && otaSpec.spec, 'ota-spec.json must be valid JSON');
assert.strictEqual(otaSpec.spec.origin, 'https://flow.google.com', 'Origin must match flow.google.com');
assert.strictEqual(otaSpec.spec.rpcids, 'cPZSdc', 'RPCID must match active Flow token');
assert.strictEqual(otaSpec.spec.flagIndex, 30, 'Flag index must be 30');
assert.strictEqual(typeof otaSpec.spec.v, 'number', 'Version number must be numeric');
assert.strictEqual(otaUtils.isValidSpec(otaSpec.spec), true, 'ota-spec.json spec must pass isValidSpec');
assert.strictEqual(otaUtils.isValidSpec({ ...otaSpec.spec, origin: 'https://evil.example.com' }), false, 'Untrusted origin must be rejected');
assert.strictEqual(otaUtils.isValidSpec({ ...otaSpec.spec, minLength: -5 }), false, 'Negative minLength must be rejected');

assert.strictEqual(otaUtils.compareSemver('1.4.0', '1.3.0'), 1, '1.4.0 > 1.3.0');
assert.strictEqual(otaUtils.compareSemver('v1.4.0', '1.4.0'), 0, 'v1.4.0 === 1.4.0');
assert.strictEqual(otaUtils.compareSemver('1.4.0', '1.5.0'), -1, '1.4.0 < 1.5.0');

assert.strictEqual(
  otaUtils.sanitizeReleaseUrl('https://github.com/zephinax/flow-pass/releases/tag/v1.4.0'),
  'https://github.com/zephinax/flow-pass/releases/tag/v1.4.0',
  'Valid GitHub release URL should be preserved'
);
assert.strictEqual(
  otaUtils.sanitizeReleaseUrl('https://evil.example.com/phish'),
  otaUtils.DEFAULT_RELEASE_URL,
  'Untrusted releaseUrl must fall back to default'
);

const localV2 = { ...otaSpec.spec, v: 2 };
assert.strictEqual(otaUtils.selectActiveSpec(otaSpec.spec, localV2).v, 2, 'Newer bundled LOCAL_SPEC must override older cached spec');
assert.strictEqual(otaUtils.shouldApplyRemoteSpec({ ...otaSpec.spec, v: 1 }, localV2), false, 'Remote spec must never downgrade active spec');
assert.strictEqual(otaUtils.shouldApplyRemoteSpec({ ...otaSpec.spec, v: 3 }, localV2), true, 'Newer remote spec should be applied');
assert.strictEqual(otaUtils.isExtensionCompatible('1.4.0', '1.5.0'), false, 'Extension below minExtensionVersion must be marked incompatible');
assert.strictEqual(otaUtils.isExtensionCompatible('1.4.0', '1.3.0'), true, 'Extension meeting minExtensionVersion must be compatible');

const reconciledUpgraded = otaUtils.reconcileOtaMeta(
  { latestVersion: '1.4.1', hasNewVersion: true, requiresExtensionUpdate: true, minExtensionVersion: '1.3.0' },
  '1.4.1'
);
assert.strictEqual(reconciledUpgraded.hasNewVersion, false, 'Stale hasNewVersion must clear once extension matches latestVersion');
assert.strictEqual(reconciledUpgraded.requiresExtensionUpdate, false, 'Stale requiresExtensionUpdate must clear once extension is compatible');

const reconciledOlder = otaUtils.reconcileOtaMeta(
  { latestVersion: '1.4.1', hasNewVersion: false, minExtensionVersion: '1.3.0' },
  '1.4.0'
);
assert.strictEqual(reconciledOlder.hasNewVersion, true, 'Older extension must still show update available');

console.log('  ✔ OTA Specification & Utils validation passed.\n');

// ---------------------------------------------------------------------------
// 4. GitHub Error Reporter Tests
// ---------------------------------------------------------------------------
console.log('▶ Test Suite 4: GitHub Error Reporter');
const errorReporter = require('../error-reporter.js');

const sanitized = errorReporter.sanitizeText(
  'Failed at https://flow.google.com/app?authuser=1&token=secret Bearer abc123.xyz user@example.com'
);
assert.ok(!sanitized.includes('token=secret'), 'Query strings should be stripped from URLs');
assert.ok(!sanitized.includes('abc123.xyz'), 'Bearer tokens should be redacted');
assert.ok(!sanitized.includes('user@example.com'), 'Email addresses should be redacted');
assert.ok(sanitized.includes('https://flow.google.com/app'), 'Origin and pathname should be preserved');

let logs = [];
const now = Date.now();
logs = errorReporter.appendErrorLog(logs, { source: 'engine', code: 'SCHEMA_MISMATCH', message: 'Boom', timestamp: now });
logs = errorReporter.appendErrorLog(logs, { source: 'engine', code: 'SCHEMA_MISMATCH', message: 'Boom', timestamp: now + 1000 });
assert.strictEqual(logs.length, 1, 'Duplicate consecutive errors within window should be deduplicated');

for (let i = 0; i < 25; i++) {
  logs = errorReporter.appendErrorLog(logs, {
    source: 'ota',
    code: `ERR_${i}`,
    message: `Failure ${i}`,
    timestamp: now + 20000 + i * 15000,
  });
}
assert.strictEqual(logs.length, errorReporter.MAX_STORED_ERRORS, 'Stored error logs should be capped at MAX_STORED_ERRORS');

const report = errorReporter.buildGitHubIssueUrl({
  version: '1.3.0',
  diagnostic: { state: 'schema mismatch — unchanged', applied: false },
  otaMeta: { status: 'synced', specVersion: 1 },
  spec: otaSpec.spec,
  errors: logs,
  userAgent: 'Mozilla/5.0 TestBrowser',
  customNote: 'Flow stopped working after update',
});
assert.ok(report.url.startsWith('https://github.com/zephinax/flow-pass/issues/new?'), 'Issue URL should target GitHub new issue endpoint');
assert.ok(report.url.length <= errorReporter.MAX_ISSUE_URL_LENGTH, 'Issue URL must respect max length limit');
assert.ok(report.title.includes('Schema mismatch'), 'Schema mismatch diagnostic should produce descriptive title');
assert.ok(report.fullMarkdown.includes('Flow stopped working after update'), 'Full markdown should include user note');

console.log('  ✔ Sanitization, deduplication, capping, and GitHub issue URL generation passed.\n');

console.log('▶ Test Suite 5: Support Configuration Validation');
const supportConfig = require('../support-config.js');
assert.strictEqual(typeof supportConfig.enabled, 'boolean', 'Support config enabled flag must be boolean');
assert.ok(supportConfig.header && supportConfig.header.title, 'Support header title is required');
assert.ok(supportConfig.financial && supportConfig.financial.buyMeACoffee, 'Buy Me a Coffee config is required');
assert.ok(Array.isArray(supportConfig.financial.otherMethods), 'otherMethods must be an array');
assert.ok(supportConfig.crypto && Array.isArray(supportConfig.crypto.currencies), 'crypto.currencies must be an array');
assert.ok(supportConfig.crypto.currencies.length > 0, 'At least one configurable crypto currency must exist');
supportConfig.crypto.currencies.forEach((c) => {
  assert.ok(c.id && c.symbol && c.network && c.address, 'Each crypto currency must define id, symbol, network, and address');
});
assert.ok(supportConfig.community && Array.isArray(supportConfig.community.items), 'community.items must be an array');
assert.ok(supportConfig.community.items.length >= 4, 'Community section should include star, share, contribute, and feedback items');
console.log('  ✔ Support configuration schema and extensibility validation passed.\n');

console.log('🎉 ALL UNIT TESTS PASSED SUCCESSFULLY! (100% assertions verified)\n');
