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
// 3. OTA Spec Integrity Tests
// ---------------------------------------------------------------------------
console.log('▶ Test Suite 3: OTA Specification Validation');

assert.ok(otaSpec && otaSpec.spec, 'ota-spec.json must be valid JSON');
assert.strictEqual(otaSpec.spec.origin, 'https://flow.google.com', 'Origin must match flow.google.com');
assert.strictEqual(otaSpec.spec.rpcids, 'cPZSdc', 'RPCID must match active Flow token');
assert.strictEqual(otaSpec.spec.flagIndex, 30, 'Flag index must be 30');
assert.strictEqual(typeof otaSpec.spec.v, 'number', 'Version number must be numeric');

console.log('  ✔ OTA Specification structure is valid.\n');

console.log('🎉 ALL UNIT TESTS PASSED SUCCESSFULLY! (100% assertions verified)\n');
