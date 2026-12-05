import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile, link, stat, open, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, basename, join } from 'node:path';
import { getAddress, getCreateAddress, toQuantity } from 'ethers';
import { DEPLOYMENT_SOURCE, ENDPOINT, fundSepoliaNative, validateFundingPacket } from '../scripts/fund_sepolia_native.mjs';
import { SEPOLIA } from '../scripts/governance_sepolia.mjs';
import { DISPOSITION_FORMAT, OWNER_ACK_FORMAT, assessPrejournalFailure, appendDisposition, main } from '../scripts/dispose_sepolia_prejournal.mjs';

// Public synthetic identities and fake RPC only. No wallet, private directory, signer, live RPC or send.
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const hash = number => `0x${BigInt(number).toString(16).padStart(64, '0')}`;
const encode = object => Buffer.from(JSON.stringify(object));
const roles = ['A', 'B', 'C', 'D', 'funding', 'deployer', 'caller', 'recipient', 'outsider'];
const order = ['A', 'B', 'C', 'D', 'funding', 'caller'];
const values = ['484175500000000', '308821000000000', '214547000000000', '484175500000000', '85199500000000', '461834500000000'];
const helper = 'a'.repeat(40);
function fixture() {
  const accounts = Object.fromEntries(roles.map((role, i) => [role, getAddress(`0x${(i + 1).toString(16).padStart(40, '0')}`)]));
  const map = { format: 'dao-budget-sepolia-accounts-v1', chainId: '11155111', approvedSourceCommit: DEPLOYMENT_SOURCE,
    signerOwner: 'dung0611', accounts };
  const state = { now: Date.parse('2030-01-01T00:10:00.000Z'), calls: [], code: {}, nonces: {}, pendingNonces: {},
    balances: {}, before: null, estimate: 207392n, chainId: '0xaa36a7', genesis: SEPOLIA.genesisHash };
  for (const role of roles) state.balances[accounts[role].toLowerCase()] = role === 'deployer' ? 50000000000000000n : 0n;
  const mapBytes = encode(map), created = state.now - 600000;
  const packet = { format: 'dao-budget-sepolia-native-funding-v1', status: 'PROPOSED_UNSIGNED_NOT_AUTHORIZED',
    deploymentSource: DEPLOYMENT_SOURCE, accountsSha256: sha(mapBytes), owner: 'dung0611', chainId: '11155111', endpoint: ENDPOINT,
    feeCapWei: '500000000', totalFundingOutflowCapWei: '2785363000000000', preserveDeployerReserveWei: '35854554500000000',
    totalCampaignReserveWei: '38639917500000000', validity: { createdAt: new Date(created).toISOString(),
      expiresAt: new Date(created + 300000).toISOString(), maxAgeSeconds: 300 }, anchor: { number: '100', hash: hash(100) },
    startingNonce: '0', initialBalancesWei: Object.fromEntries(roles.map(role => [role, String(state.balances[accounts[role].toLowerCase()])])),
    expectedActorNonces: Object.fromEntries(roles.map(role => [role, { latest: '0', pending: '0' }])),
    transactions: order.map((role, i) => ({ role, from: accounts.deployer, to: accounts[role], valueWei: values[i], nonce: String(i), gasLimit: '248870', gasEstimate: '207391' })) };
  const packetBytes = encode(packet);
  const attempt = { status: 'ATTEMPT_MAY_START_NO_RERUN', authorizationRef: '/synthetic-public/authority.txt',
    packetSha256: sha(packetBytes), expiresAt: packet.validity.expiresAt, recordedAt: new Date(created + 10000).toISOString() };
  let authority = ['SC10 HUMAN NATIVE FUNDING AUTHORIZATION', `Helper SHA: ${helper}`,
    `Deployment preparation source: ${DEPLOYMENT_SOURCE}`, `Accounts raw SHA256: ${sha(mapBytes)}`,
    `Packet raw SHA256: ${sha(packetBytes)}`, `ExpiresAt (exact, no extension): ${packet.validity.expiresAt}`,
    'ChainId: 11155111', `RPC: ${ENDPOINT}`, `Sender: ${accounts.deployer}`,
    'CUMULATIVE gross outflow cap wei: 2785363000000000; values + actual fees; no reset per invocation.'].join('\n');
  authority += '\n' + packet.transactions.map(tx => [tx.nonce, tx.role, tx.from, tx.to, tx.valueWei,
    tx.gasLimit, tx.gasEstimate, packet.feeCapWei].join(' | ')).join('\n');
  const failure = { status: 'FAIL_STOP', error: 'GAS_HEADROOM_EXCEEDED', recovery: 'Preserve evidence; never resend.', failureEvidence: {
    format: 'dao-budget-sepolia-native-funding-failure-v1', executionHelperSha: helper, deploymentSource: DEPLOYMENT_SOURCE,
    packetSha256: sha(packetBytes), accountsSha256: sha(mapBytes), phase: 'INITIAL_ESTIMATE', errorCode: 'GAS_HEADROOM_EXCEEDED',
    journalReservationAttempted: false, signerLoadAttempted: false, signAttempted: false, submitAttempted: false } };
  const evidence = Buffer.from('SYNTHETIC public observations and owner-reviewed source evidence, not real-chain acceptance.');
  const ack = { format: OWNER_ACK_FORMAT, owner: 'dung0611', deploymentSource: DEPLOYMENT_SOURCE, executionHelperSha: helper,
    hashes: {}, attestations: Object.fromEntries(['exclusiveUse', 'correctOutputAndNoDeletion', 'noOtherSigningOrSubmission',
      'completeFailureEvidence', 'authorityScopeVerified'].map(name => [name, 'CONFIRMED_BY_OWNER'])),
    validity: { createdAt: new Date(state.now).toISOString(), expiresAt: new Date(state.now + 300000).toISOString(), maxAgeSeconds: 300 },
    scope: 'READ_ONLY_DISPOSITION_NO_SPENDING_AUTHORITY' };
  async function rpc(method, params = []) {
    state.calls.push([method, params]);
    if (state.before) { const override = await state.before(method, params); if (override !== undefined) return override; }
    const key = typeof params[0] === 'string' ? params[0].toLowerCase() : '';
    switch (method) {
      case 'eth_chainId': return state.chainId;
      case 'eth_blockNumber': return '0xc8';
      case 'eth_getBlockByNumber': {
        if (params[0] === '0x0') return { number: '0x0', hash: state.genesis };
        if (params[0] === 'pending') return { gasLimit: toQuantity(200000000n), baseFeePerGas: '0x1' };
        return { number: params[0], hash: hash(BigInt(params[0])) };
      }
      case 'eth_getCode': return state.code[key] ?? '0x';
      case 'eth_getBalance': return toQuantity(state.balances[key] ?? 0n);
      case 'eth_getTransactionCount': return toQuantity((params[1] === 'pending' ? state.pendingNonces : state.nonces)[key] ?? 0n);
      case 'eth_gasPrice': return '0xe';
      case 'eth_estimateGas': return toQuantity(state.estimate);
      default: throw new Error(`Unexpected synthetic method ${method}`);
    }
  }
  function inputs() {
    const bytes = { packetBytes, accountsBytes: mapBytes, attemptBytes: encode(attempt), authorityBytes: Buffer.from(authority),
      failureBytes: encode(failure), evidenceBytes: evidence };
    for (const [name, value] of Object.entries(bytes)) ack.hashes[name.replace(/Bytes$/, '')] = sha(value);
    const ownerAckBytes = encode(ack);
    return { ...bytes, ownerAckBytes, approvedOwnerAckSha256: sha(ownerAckBytes), rpc, now: () => state.now };
  }
  return { state, accounts, packet, attempt, failure, ack, inputs, rpc,
    setAuthority(value) { authority = value; }, get authority() { return authority; } };
}
function noAuthority(record) {
  assert.equal(record.guardDisposition, 'PRESERVE_BLOCKED');
  for (const name of ['canRetry', 'canSign', 'canSend', 'fundingAuthorityGranted']) assert.equal(record[name], false);
  assert.equal(record.caps.cumulativeOutflowCapWei, '2785363000000000');
}

test('expired original plus fresh complete phase evidence is reviewable, never actionable or a replacement journal', async () => {
  const f = fixture(), input = f.inputs(), record = await assessPrejournalFailure(input);
  assert.equal(record.status, 'REVIEWABLE_PRE_JOURNAL_FAILURE_NOT_AUTHORIZED');
  assert.equal(record.observations.snapshots[0].nonce, '0');
  assert.equal(record.observations.snapshots.find(s => s.role === 'deployer').balanceWei, '50000000000000000');
  assert.equal(record.hashes.attempt, sha(input.attemptBytes));
  assert.equal(record.hashes.authority, sha(input.authorityBytes));
  assert.equal(record.hashes.evidence, sha(input.evidenceBytes));
  noAuthority(record);
  const bytes = encode(record);
  assert.throws(() => validateFundingPacket({ packetBytes: bytes, accountsBytes: input.accountsBytes,
    approvedPacketSha256: sha(bytes), approvedAccountsSha256: sha(input.accountsBytes) }), /PACKET_BINDING_MISMATCH/);
  assert.ok(f.state.calls.every(([method]) => !method.startsWith('eth_send') && method !== 'eth_estimateGas'));
});

test('actual candidate initial-estimate error evidence feeds disposition with no reservation, private load or send', async () => {
  const f = fixture(), input = f.inputs(); let reservation = 0, load = 0;
  await assert.rejects(fundSepoliaNative({ packetBytes: input.packetBytes, accountsBytes: input.accountsBytes,
    approvedPacketSha256: sha(input.packetBytes), approvedAccountsSha256: sha(input.accountsBytes), executionHelperSha: helper,
    rpc: f.rpc, clock: () => Date.parse(f.packet.validity.createdAt) + 10000,
    reserveJournal: async () => { reservation++; throw new Error('must not reserve'); },
    loadSigner: async () => { load++; throw new Error('must not load'); } }), error => {
    Object.assign(f.failure, { error: error.code, failureEvidence: error.failureEvidence }); return true;
  });
  assert.equal(reservation, 0); assert.equal(load, 0);
  assert.equal(f.failure.failureEvidence.phase, 'INITIAL_ESTIMATE');
  f.state.calls = [];
  const record = await assessPrejournalFailure(f.inputs());
  assert.equal(record.status, 'REVIEWABLE_PRE_JOURNAL_FAILURE_NOT_AUTHORIZED'); noAuthority(record);
});

for (const [name, mutate] of [
  ['legacy missing phase evidence', f => { delete f.failure.failureEvidence; }],
  ['null phase evidence', f => { f.failure.failureEvidence = null; }],
  ['reservation attempt even if file absent', f => { f.failure.failureEvidence.journalReservationAttempted = true; }],
  ['private load attempted', f => { f.failure.failureEvidence.signerLoadAttempted = true; }],
  ['ambiguous signing', f => { f.failure.failureEvidence.signAttempted = true; }],
  ['ambiguous submission', f => { f.failure.failureEvidence.submitAttempted = true; }],
  ['reserved phase with reset flags', f => { f.failure.failureEvidence.phase = 'RESERVED_ESTIMATE'; }],
  ['unknown helper identity', f => { f.failure.failureEvidence.executionHelperSha = null; }],
  ['false string is not false', f => { f.failure.failureEvidence.signAttempted = 'false'; }],
  ['runtime report refers to another packet', f => { f.failure.failureEvidence.packetSha256 = 'b'.repeat(64); }],
]) test(`${name} remains BLOCKED despite zero nonces and owner claims`, async () => {
  const f = fixture(); mutate(f);
  const record = await assessPrejournalFailure(f.inputs());
  assert.equal(record.status, 'BLOCKED'); assert.equal(record.reasonCode, 'INITIAL_PHASE_NOT_PROVEN');
  assert.deepEqual(f.state.calls, []); noAuthority(record);
});

for (const name of ['exclusiveUse', 'correctOutputAndNoDeletion', 'noOtherSigningOrSubmission', 'completeFailureEvidence', 'authorityScopeVerified']) {
  test(`owner ${name} PENDING cannot substitute for confirmation`, async () => {
    const f = fixture(); f.ack.attestations[name] = 'PENDING';
    const record = await assessPrejournalFailure(f.inputs());
    assert.equal(record.reasonCode, 'OWNER_ACK_PENDING'); assert.deepEqual(f.state.calls, []); noAuthority(record);
  });
}
for (const mutate of [f => { f.state.now += 300000; }, f => { f.state.now -= 1; }]) {
  test('expired or future owner acknowledgment cannot unlock a reviewable disposition', async () => {
    const f = fixture(); mutate(f);
    const record = await assessPrejournalFailure(f.inputs());
    assert.equal(record.reasonCode, 'ACK_EXPIRED_OR_FUTURE'); assert.equal(record.observations, null); noAuthority(record);
  });
}
test('acknowledgment expiry during observations fails closed without a fresh authority or clock reset', async () => {
  const f = fixture(); f.state.before = method => { if (method === 'eth_blockNumber') f.state.now += 300000; };
  const record = await assessPrejournalFailure(f.inputs());
  assert.equal(record.status, 'BLOCKED'); assert.equal(record.reasonCode, 'ACK_EXPIRED_OR_FUTURE'); noAuthority(record);
});

for (const [name, mutate] of [
  ['confirmed nonce drift', f => { f.state.nonces[f.accounts.deployer.toLowerCase()] = 1n; }],
  ['pending nonce', f => { f.state.pendingNonces[f.accounts.caller.toLowerCase()] = 1n; }],
  ['balance drift one wei', f => { f.state.balances[f.accounts.A.toLowerCase()] = 1n; }],
  ['actor code', f => { f.state.code[f.accounts.B.toLowerCase()] = '0x00'; }],
  ['occupied CREATE', f => { f.state.code[getCreateAddress({ from: f.accounts.deployer, nonce: 6 }).toLowerCase()] = '0x00'; }],
  ['unknown RPC quantity', f => { f.state.before = method => method === 'eth_getBalance' ? null : undefined; }],
  ['provider error', f => { f.state.before = () => { throw new Error('synthetic sensitive provider payload'); }; }],
  ['wrong chain', f => { f.state.chainId = '0x1'; }],
  ['wrong genesis', f => { f.state.genesis = hash(999); }],
  ['old anchor changed', f => { f.state.before = (method, params) => method === 'eth_getBlockByNumber' && params[0] === '0x64' ? { hash: hash(999) } : undefined; }],
  ['confirmed anchor reorg', f => { let seen = 0; f.state.before = (method, params) => method === 'eth_getBlockByNumber' && params[0] === '0xc6' && ++seen > 1 ? { hash: hash(999) } : undefined; }],
]) test(`${name} remains BLOCKED; no presumed zero or actionable suffix`, async () => {
  const f = fixture(); mutate(f);
  const record = await assessPrejournalFailure(f.inputs());
  assert.equal(record.status, 'BLOCKED'); assert.equal(record.observations, null); noAuthority(record);
  assert.ok(!JSON.stringify(record).includes('synthetic sensitive'));
});

for (const name of ['packet', 'accounts', 'attempt', 'authority', 'failure', 'evidence']) {
  test(`exact ${name} bytes cannot be replaced under an existing owner acknowledgment`, async () => {
    const f = fixture(), input = f.inputs(); input[`${name}Bytes`] = Buffer.concat([input[`${name}Bytes`], Buffer.from('\n')]);
    await assert.rejects(assessPrejournalFailure(input), /PUBLIC_BINDING_SHA_MISMATCH/);
  });
}
test('wrong owner acknowledgment hash cannot bless otherwise matching evidence', async () => {
  const f = fixture(); await assert.rejects(assessPrejournalFailure({ ...f.inputs(), approvedOwnerAckSha256: '0'.repeat(64) }), /OWNER_ACK_SHA_MISMATCH/);
});
test('authority with a conflicting helper label is rejected, not normalized', async () => {
  const f = fixture(); f.setAuthority(f.authority + '\nHelper SHA: ' + 'b'.repeat(40));
  await assert.rejects(assessPrejournalFailure(f.inputs()), /AUTHORITY_BINDING_MISMATCH/);
});
test('published short-form cap authority retains original bytes and is accepted only at the same cap', async () => {
  const f = fixture(); f.setAuthority(f.authority.replace('; values + actual fees; no reset per invocation.', '.'));
  const record = await assessPrejournalFailure(f.inputs());
  assert.equal(record.status, 'REVIEWABLE_PRE_JOURNAL_FAILURE_NOT_AUTHORIZED'); noAuthority(record);
});

async function writeInputs(root, input = fixture().inputs()) {
  const directory = join(root, 'inputs');
  await mkdir(directory);
  const paths = {};
  for (const [key, bytes] of Object.entries(input)) {
    if (!Buffer.isBuffer(bytes)) continue;
    const name = key.replace(/Bytes$/, '');
    paths[name] = join(directory, `${name}.public`);
    await writeFile(paths[name], bytes, { flag: 'wx' });
  }
  return paths;
}
async function temporary(body) {
  const root = await mkdtemp(join(tmpdir(), 'sc10-disposition-synthetic-'));
  try { await body(root, await writeInputs(root)); }
  finally { await rm(root, { recursive: true, force: true }); }
}
test('ledger links exact old guard and record bytes without rewriting inputs or granting a restart', async () => temporary(async (root, paths) => {
  const f = fixture(), input = f.inputs(), guard = paths.attempt;
  const record = await assessPrejournalFailure(input), directory = join(root, 'ledger');
  const first = await appendDisposition(directory, record, paths), old = await readFile(first.path);
  const second = await appendDisposition(directory, record, paths), link = JSON.parse(await readFile(second.path));
  assert.ok((await readFile(first.path)).equals(old)); assert.ok((await readFile(guard)).equals(input.attemptBytes));
  assert.equal(link.previousRecordSha256, sha(old)); assert.equal(link.attemptSha256, sha(input.attemptBytes));
  assert.equal(JSON.parse(old).previousRecordSha256, sha(input.attemptBytes)); noAuthority(link.disposition);
}));
for (const [name, mutate] of [
  ['top-level authority flags', record => {
    record.canRetry = true; record.canSign = true; record.canSend = true;
    record.fundingAuthorityGranted = true; record.guardDisposition = 'ALLOW_RETRY';
  }],
  ['nested caps, hashes, validity, attestations and observations', record => {
    record.caps.feeCapWei = '500000001'; record.caps.cumulativeOutflowCapWei = '9999999999999999';
    record.caps.ttlSeconds = 301;
    for (const name of Object.keys(record.hashes)) record.hashes[name] = 'b'.repeat(64);
    record.originalValidity.expiresAt = '2099-01-01T00:00:00.000Z';
    record.ownerAttestations.exclusiveUse = 'PENDING';
    record.observations.anchor.hash = hash(999);
    record.observations.snapshots[0].nonce = '999';
    record.observations.snapshots[0].balanceWei = '999';
    record.observations.conditionalCreateNonces.push(999);
  }],
]) test(`append snapshots ${name} before returning its pending promise`, async () => temporary(async (root, paths) => {
  const record = await assessPrejournalFailure(fixture().inputs()), expected = structuredClone(record);
  const directory = join(root, 'ledger'), first = await appendDisposition(directory, record, paths);
  const firstBytes = await readFile(first.path);
  const pending = appendDisposition(directory, record, paths);
  mutate(record);
  const appended = await pending, bytes = await readFile(appended.path), stored = JSON.parse(bytes);
  assert.notDeepEqual(record, expected);
  assert.deepEqual(stored.disposition, expected); noAuthority(stored.disposition);
  assert.equal(appended.sequence, 2); assert.equal(stored.sequence, 2);
  assert.equal(stored.attemptSha256, expected.hashes.attempt);
  assert.equal(first.sha256, sha(firstBytes)); assert.equal(stored.previousRecordSha256, first.sha256);
  assert.equal(appended.sha256, sha(bytes));
  const next = await appendDisposition(directory, expected, paths), nextBytes = await readFile(next.path);
  const nextLink = JSON.parse(nextBytes);
  assert.equal(next.sequence, 3); assert.equal(nextLink.sequence, 3);
  assert.deepEqual(nextLink.disposition, expected);
  assert.equal(nextLink.previousRecordSha256, appended.sha256);
  assert.equal(nextLink.attemptSha256, expected.hashes.attempt);
  assert.equal(next.sha256, sha(nextBytes));
  assert.deepEqual(await readFile(first.path), firstBytes);
  assert.deepEqual(await readFile(appended.path), bytes);
}));
for (const [name, mutate] of [
  ['function', record => { record.observations.unsupported = () => 'private snapshot detail'; }],
  ['throwing accessor', record => {
    Object.defineProperty(record.observations, 'unsupported', {
      enumerable: true, get() { throw new Error('private snapshot detail'); },
    });
  }],
]) test(`append sanitizes unsupported ${name} snapshots before creating a ledger`, async () => temporary(async (root, paths) => {
  const record = await assessPrejournalFailure(fixture().inputs()), directory = join(root, 'ledger');
  mutate(record);
  await assert.rejects(appendDisposition(directory, record, paths), error =>
    error.code === 'INVALID_DISPOSITION_SNAPSHOT' && error.message === 'INVALID_DISPOSITION_SNAPSHOT');
  await assert.rejects(access(directory), { code: 'ENOENT' });
}));
for (const [name, mutate] of [
  ['retry permission', r => { r.canRetry = true; }],
  ['spending permission', r => { r.fundingAuthorityGranted = true; }],
  ['cap reset', r => { r.caps.cumulativeOutflowCapWei = '9999999999999999'; }],
  ['fee ceiling raise', r => { r.caps.feeCapWei = '500000001'; }],
  ['TTL extension', r => { r.caps.ttlSeconds = 301; }],
  ['gas reduction', r => { r.caps.gasLimit = '21000'; }],
]) test(`ledger cannot encode ${name}`, async () => temporary(async (root, paths) => {
  const r = await assessPrejournalFailure(fixture().inputs()); mutate(r);
  await assert.rejects(appendDisposition(join(root, 'ledger'), r, paths), /DISPOSITION_CANNOT_/);
}));
test('append cannot replace old case evidence/packet/helper or reset the chain through another attempt', async () => temporary(async (root, paths) => {
  const record = await assessPrejournalFailure(fixture().inputs()), directory = join(root, 'ledger');
  const first = await appendDisposition(directory, record, paths), old = await readFile(first.path);
  for (const name of ['packet', 'attempt', 'authority', 'failure', 'evidence']) {
    const changed = structuredClone(record); changed.hashes[name] = 'b'.repeat(64);
    await assert.rejects(appendDisposition(directory, changed, paths), /PUBLIC_INPUT_CHANGED_BEFORE_APPEND/);
  }
  const changed = structuredClone(record); changed.executionHelperSha = 'b'.repeat(40);
  await assert.rejects(appendDisposition(directory, changed, paths), /LEDGER_CASE_CHANGED/);
  assert.ok((await readFile(first.path)).equals(old));
}));
test('partial file, missing sequence and broken predecessor block append without repair or overwrite', async () => temporary(async (root, paths) => {
  const record = await assessPrejournalFailure(fixture().inputs());
  for (const kind of ['partial', 'gap', 'predecessor']) {
    const directory = join(root, kind), first = await appendDisposition(directory, record, paths);
    if (kind === 'partial') await writeFile(join(directory, '000002.json'), '{');
    if (kind === 'gap') await writeFile(join(directory, '000003.json'), '{}');
    if (kind === 'predecessor') { const link = JSON.parse(await readFile(first.path)); link.previousRecordSha256 = '0'.repeat(64); await writeFile(first.path, JSON.stringify(link)); }
    const preserved = await readFile(first.path);
    await assert.rejects(appendDisposition(directory, record, paths));
    assert.ok((await readFile(first.path)).equals(preserved));
  }
}));
test('symlinked ledger directory or entry cannot redirect append into another location', async () => temporary(async (root, paths) => {
  const record = await assessPrejournalFailure(fixture().inputs()), target = join(root, 'target');
  const first = await appendDisposition(target, record, paths), old = await readFile(first.path);
  const alias = join(root, 'alias'); await symlink(target, alias);
  await assert.rejects(appendDisposition(alias, record, paths), /LEDGER_SYMLINK_REFUSED/);
  const entry = join(target, '000002.json'); await symlink(first.path, entry);
  await assert.rejects(appendDisposition(target, record, paths));
  assert.ok((await readFile(first.path)).equals(old));
}));

test('authority recipient/value/nonce rows must match exact packet rather than just its claimed hash', async () => {
  const f = fixture();
  f.setAuthority(f.authority.replace('484175500000000 | 248870', '484175500000001 | 248870'));
  await assert.rejects(assessPrejournalFailure(f.inputs()), /AUTHORITY_TRANSACTION_MISMATCH/);
});

test('symlinked ancestor is rejected before creating anything in an existing evidence directory', async () => temporary(async (root, paths) => {
  const record = await assessPrejournalFailure(fixture().inputs()), evidence = join(root, 'evidence');
  await mkdir(evidence);
  await writeFile(join(evidence, 'sealed.txt'), 'synthetic immutable evidence', { flag: 'wx' });
  const alias = join(root, 'alias');
  await symlink(evidence, alias);
  await assert.rejects(appendDisposition(join(alias, 'new-ledger'), record, paths), /LEDGER_SYMLINK_REFUSED/);
  assert.deepEqual(await readdir(evidence), ['sealed.txt']);
  assert.equal(await readFile(join(evidence, 'sealed.txt'), 'utf8'), 'synthetic immutable evidence');
}));

for (const [name, field, needle, replacement] of [
  ['owner', 'ownerAck', '"owner":"dung0611"', '"owner":"attacker","owner":"dung0611"'],
  ['escaped owner', 'ownerAck', '"owner":"dung0611"', '"own\\u0065r":"attacker","owner":"dung0611"'],
  ['attestation', 'ownerAck', '"exclusiveUse":"CONFIRMED_BY_OWNER"', '"exclusiveUse":"PENDING","exclusiveUse":"CONFIRMED_BY_OWNER"'],
  ['hash binding', 'ownerAck', '"hashes":{', '"hashes":{"packet":"' + '0'.repeat(64) + '",'],
  ['packet', 'packet', '"owner":"dung0611"', '"owner":"attacker","owner":"dung0611"'],
  ['accounts', 'accounts', '"signerOwner":"dung0611"', '"signerOwner":"attacker","signerOwner":"dung0611"'],
  ['attempt', 'attempt', '"status":"ATTEMPT_MAY_START_NO_RERUN"', '"status":"other","status":"ATTEMPT_MAY_START_NO_RERUN"'],
  ['failure', 'failure', '"journalReservationAttempted":false', '"journalReservationAttempted":true,"journalReservationAttempted":false'],
]) test(`duplicate ${name} rejects approved raw bytes before observations or ledger`, async () => {
  const f = fixture(), input = f.inputs(), key = `${field}Bytes`;
  const text = input[key].toString(); assert.ok(text.includes(needle));
  input[key] = Buffer.from(text.replace(needle, replacement));
  if (field !== 'ownerAck') {
    const ack = JSON.parse(input.ownerAckBytes);
    ack.hashes[field] = sha(input[key]); input.ownerAckBytes = encode(ack);
  }
  input.approvedOwnerAckSha256 = sha(input.ownerAckBytes);
  await assert.rejects(assessPrejournalFailure(input), error => error.code === 'DUPLICATE_PUBLIC_JSON_KEY');
  assert.equal(f.state.calls.length, 0);
});

test('duplicate ledger-link keys reject before a new sequence slot without rewriting bytes', async () => temporary(async (root, paths) => {
  const record = await assessPrejournalFailure(fixture().inputs()), directory = join(root, 'ledger');
  const first = await appendDisposition(directory, record, paths);
  const text = await readFile(first.path, 'utf8');
  const changed = text.replace('"sequence": 1,', '"sequence": 999, "sequence": 1,'); assert.notEqual(changed, text);
  await writeFile(first.path, changed);
  await assert.rejects(appendDisposition(directory, record, paths), error => error.code === 'DUPLICATE_PUBLIC_JSON_KEY');
  assert.deepEqual(await readdir(directory), ['000001.json']);
  assert.equal(await readFile(first.path, 'utf8'), changed);
}));

test('append requires all input paths and refuses changed bytes before creating a directory', async () => temporary(async (root, paths) => {
  const record = await assessPrejournalFailure(fixture().inputs()), directory = join(root, 'ledger');
  await assert.rejects(appendDisposition(directory, record), /PUBLIC_INPUT_PATHS_REQUIRED/);
  await writeFile(paths.attempt, Buffer.concat([await readFile(paths.attempt), Buffer.from(' ')]));
  await assert.rejects(appendDisposition(directory, record, paths), /PUBLIC_INPUT_CHANGED_BEFORE_APPEND/);
  await assert.rejects(access(directory), { code: 'ENOENT' });
}));

for (const placement of ['same', 'child', 'normalized-child']) test(`ledger ${placement} input-directory placement rejects before mkdir`, async () => temporary(async (root, paths) => {
  const record = await assessPrejournalFailure(fixture().inputs()), directory = dirname(paths.packet);
  const before = await readdir(directory);
  const destination = placement === 'same' ? directory : placement === 'child'
    ? join(directory, 'ledger') : join(directory, '..', 'inputs', 'ledger');
  await assert.rejects(appendDisposition(destination, record, paths), /LEDGER_MUST_NOT_TOUCH_INPUT_DIRECTORIES/);
  assert.deepEqual(await readdir(directory), before);
}));

test('symlinked public input parent rejects before mkdir inside its canonical target', async () => temporary(async (root, paths) => {
  const record = await assessPrejournalFailure(fixture().inputs()), directory = dirname(paths.packet), alias = join(root, 'alias');
  await symlink(directory, alias); const before = await readdir(directory);
  const aliases = { ...paths, packet: join(alias, basename(paths.packet)) };
  await assert.rejects(appendDisposition(join(directory, 'ledger'), record, aliases), /INPUT_SYMLINK_REFUSED/);
  assert.deepEqual(await readdir(directory), before);
}));

test('hardlinked input aliases are inode-equivalent and cannot direct ledger creation', async () => temporary(async (root, paths) => {
  const record = await assessPrejournalFailure(fixture().inputs()), alias = join(root, 'packet-alias');
  await link(paths.packet, alias);
  const original = await stat(paths.packet), linked = await stat(alias);
  assert.equal(linked.dev, original.dev); assert.equal(linked.ino, original.ino);
  const directory = join(dirname(paths.packet), 'ledger');
  await assert.rejects(appendDisposition(directory, record, { ...paths, packet: alias }), /LEDGER_REGULAR_UNLINKED_FILE_REQUIRED/);
  await assert.rejects(access(directory), { code: 'ENOENT' });
}));

test('kernel FD directory alias cannot conceal an input directory before mkdir', async t => temporary(async (root, paths) => {
  if (process.platform !== 'linux') { t.skip('Linux procfs alias only'); return; }
  const record = await assessPrejournalFailure(fixture().inputs()), directory = dirname(paths.packet);
  const handle = await open(directory, 'r');
  try {
    const alias = `/proc/self/fd/${handle.fd}`;
    const actual = await stat(directory, { bigint: true }), other = await stat(alias, { bigint: true });
    assert.equal(actual.dev, other.dev); assert.equal(actual.ino, other.ino);
    await assert.rejects(appendDisposition(join(directory, 'ledger'), record,
      { ...paths, packet: join(alias, basename(paths.packet)) }), /INPUT_SYMLINK_REFUSED/);
    await assert.rejects(access(join(directory, 'ledger')), { code: 'ENOENT' });
  } finally { await handle.close(); }
}));

test('CLI rejects symlinked input parents before pinned-map checks, RPC or ledger creation', async t => temporary(async (root, paths) => {
  const directory = dirname(paths.packet), alias = join(root, 'alias'); await symlink(directory, alias);
  const entries = { ...paths, packet: join(alias, basename(paths.packet)) };
  const args = Object.entries(entries).flatMap(([name, path]) => [name === 'ownerAck' ? '--owner-ack' : `--${name}`, path]);
  args.push('--approve-owner-ack-sha256', sha(await readFile(paths.ownerAck)), '--ledger', join(directory, 'ledger'));
  let calls = 0; const errors = [];
  t.mock.method(globalThis, 'fetch', () => { calls++; throw new Error('network forbidden'); });
  t.mock.method(console, 'error', value => errors.push(JSON.parse(value)));
  assert.equal(await main(args), 2);
  assert.equal(errors[0].error, 'INPUT_SYMLINK_REFUSED'); assert.equal(calls, 0);
  await assert.rejects(access(join(directory, 'ledger')), { code: 'ENOENT' });
}));

test('direct append cannot bypass duplicate input validation with a matching record hash', async () => temporary(async (root, paths) => {
  const record = await assessPrejournalFailure(fixture().inputs()), directory = join(root, 'ledger');
  const text = await readFile(paths.ownerAck, 'utf8');
  const bytes = Buffer.from(text.replace('"owner":"dung0611"', '"owner":"attacker","owner":"dung0611"'));
  assert.notEqual(bytes.toString(), text);
  await writeFile(paths.ownerAck, bytes); record.hashes.ownerAck = sha(bytes);
  await assert.rejects(appendDisposition(directory, record, paths), error => error.code === 'DUPLICATE_PUBLIC_JSON_KEY');
  await assert.rejects(access(directory), { code: 'ENOENT' });
  assert.deepEqual(await readFile(paths.ownerAck), bytes);
}));

test('hardlinked existing ledger entries refuse a new slot and preserve original bytes', async () => temporary(async (root, paths) => {
  const record = await assessPrejournalFailure(fixture().inputs()), directory = join(root, 'ledger');
  const first = await appendDisposition(directory, record, paths), before = await readFile(first.path);
  await link(first.path, join(root, 'entry-alias'));
  await assert.rejects(appendDisposition(directory, record, paths), /LEDGER_REGULAR_UNLINKED_FILE_REQUIRED/);
  assert.deepEqual(await readdir(directory), ['000001.json']);
  assert.deepEqual(await readFile(first.path), before);
}));
