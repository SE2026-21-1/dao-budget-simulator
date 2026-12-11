import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AbiCoder, Interface, Transaction, id, keccak256, toQuantity } from 'ethers';
import { exportBootstrapManifest } from '../scripts/sc10_manifest_export.mjs';
import { SOURCE, ENDPOINT, ROLES, sha256, validateCaseProfile } from '../scripts/sc10_case_profile.mjs';
import { fixture, root, wallets, accounts, artifacts, CONFIG, SEPOLIA, keys } from './helpers/sc10-bootstrap-synthetic.mjs';
import { executeFundingSegment, executeFundingSharedDeadlineSegment, reconcileFundingCampaign, copyFundingCampaignEvidenceBytes,
  executeBootstrapSegment, reconcileBootstrapCampaign } from '../scripts/sc10_case_execution.mjs';
import { PROFILE_TTL480, PROFILE_TTL720 } from '../scripts/sc10_authority_policy.mjs';
import { selectedFundingBudget } from '../scripts/sc10_funding_budget.mjs';
import { SHARED_DEADLINE_FORMAT } from '../scripts/sc10_execution_deadline.mjs';
import { memoryContinuationStore } from './helpers/sc10-continuation-memory.mjs';

// Public deterministic fake keys, source compiler artifacts already on disk and
// an in-memory protocol/RPC model only. No real deployment/fork/chain authority.
const encode = value => Buffer.from(JSON.stringify(value));
const historyHash = history => sha256(JSON.stringify(history.map(({ claimSha256, journalSha256 }) => ({ claimSha256, journalSha256 }))));
const coder = AbiCoder.defaultAbiCoder();
async function campaignFixture(prefix = 17, alterProfile = () => {}, profileOnly = false) {
  const f = fixture(prefix), p = f.context.profile;
  p.manifestTemplate.roleMap.signerOwner = 'dung0611';
  const accountsBytes = encode(p.manifestTemplate.roleMap), accountsSha256 = sha256(accountsBytes);
  const next = { ...p.initialNonces }, funding = [], demo = [];
  const operation = (list, stage, role, to, data, recipientRole = null) => {
    const gasEstimate = stage === 'FUNDING' ? 21000n : 100000n;
    const op = { id: `${stage.toLowerCase()}.${list.length}`, stage, role, recipientRole,
      label: `SYNTHETIC NOT A REAL DEPLOYMENT ${stage} ${list.length}`, from: accounts[role], to, data: data.toLowerCase(),
      valueWei: '0', nonce: next[role], gasEstimate: String(gasEstimate), gasLimit: String(gasEstimate * 120n / 100n), createdRole: null };
    next[role] = String(BigInt(next[role]) + 1n); list.push(op); return op;
  };
  for (const role of ['A', 'B', 'C', 'D', 'funding', 'caller']) operation(funding, 'FUNDING', 'deployer', accounts[role], '0x', role);
  for (const op of p.bootstrap) next[op.role] = String(BigInt(next[op.role]) + 1n);
  const c = Object.fromEntries(p.creates.map(row => [row.role, row.address]));
  const governor = new Interface(artifacts.Governor.abi), treasury = new Interface(artifacts.Treasury.abi);
  const call = (role, method, args) => operation(demo, 'DEMO', role, c.Governor, governor.encodeFunctionData(method, args));
  function proposal(kind) {
    const description = `${p.caseId} ${accountsSha256} ${SOURCE} ${kind}`;
    const args = [[c.Treasury], ['0'], [treasury.encodeFunctionData('disburse', [id(description + ' | requestId'), accounts.recipient, 1n])], id(description)];
    const proposalId = BigInt(keccak256(coder.encode(['address[]', 'uint256[]', 'bytes[]', 'bytes32'], args)));
    return { description, args, proposalId };
  }
  const executed = proposal('executed'), defeated = proposal('defeated');
  call('A', 'propose', [...executed.args.slice(0, 3), executed.description]);
  call('A', 'castVote', [executed.proposalId, 1]); call('B', 'castVote', [executed.proposalId, 1]);
  call('caller', 'queue', executed.args); call('caller', 'execute', executed.args);
  call('D', 'propose', [...defeated.args.slice(0, 3), defeated.description]); call('D', 'castVote', [defeated.proposalId, 1]);
  const all = [...funding, ...p.bootstrap, ...demo], cap = 500000000n;
  const cost = role => all.filter(op => op.role === role).reduce((sum, op) => sum + BigInt(op.gasLimit) * cap, 0n);
  for (const op of funding) op.valueWei = String(cost(op.recipientRole) + (cost(op.recipientRole) + 19n) / 20n);
  const total = ROLES.reduce((sum, role) => sum + cost(role) + (cost(role) + 19n) / 20n, 0n);
  const outflow = funding.reduce((sum, op) => sum + BigInt(op.valueWei) + BigInt(op.gasLimit) * cap, 0n);
  const initialBalancesWei = Object.fromEntries(ROLES.map(role => [role, role === 'deployer' ? '50000000000000000' : '0']));
  const profile = { format: 'dao-budget-sc10-case-profile-v1', caseId: p.caseId, owner: 'dung0611', deploymentSource: SOURCE,
    chainId: '11155111', endpoint: ENDPOINT, accountsSha256, basisSha256: '1'.repeat(64), provenanceSha256: '2'.repeat(64), manifestSha256: '3'.repeat(64),
    policy: { feeCapWei: String(cap), ttlSeconds: 300, confirmations: 2, gasPaddingNumerator: 120, gasPaddingDenominator: 100, planningCeilingWei: '50000000000000000' },
    totalBudgetWei: String(total), fundingOutflowCapWei: String(outflow), reserveAfterFundingWei: String(total - outflow),
    initialNonces: p.initialNonces, initialBalancesWei, creates: p.creates, funding, bootstrap: p.bootstrap, demo, manifestTemplate: p.manifestTemplate,
    sourceBindings: { sourceHashes: p.manifestTemplate.provenance.sourceHashes, artifacts: p.manifestTemplate.provenance.artifacts, testnetScripts: p.manifestTemplate.testnetScripts } };
  alterProfile(profile);
  const profileBytes = encode(profile), approvedProfileSha256 = sha256(profileBytes);
  const input = { profileBytes, accountsBytes, approvedProfileSha256, approvedAccountsSha256: accountsSha256 };
  validateCaseProfile(input);
  if (profileOnly) return { input, profile };
  const helperSha = '7'.repeat(40), campaignId = 'SYNTHETIC-NOT-REAL';
  const anchor = { number: '0', hash: SEPOLIA.genesisHash };
  const authorityBase = { caseId: profile.caseId, profileSha256: approvedProfileSha256, accountsSha256, deploymentSource: SOURCE,
    helperSha, owner: profile.owner, stage: 'FUNDING', sessionId: 'synthetic', createdAt: '2026-12-05T10:00:00.000Z',
    expiresAt: '2026-12-05T10:05:00.000Z', maxAgeSeconds: 300, feeCapWei: String(cap), fundingOutflowCapWei: String(outflow), totalBudgetWei: String(total),
    anchor, custodyExclusiveUse: 'CONFIRMED_BY_OWNER', backup: 'CONFIRMED_BY_OWNER' };
  const authorityRaw = encode({ format: 'dao-budget-sc10-case-authority-v1', ...authorityBase, prerequisiteJournalSha256: null }).toString();
  const balances = Object.fromEntries(ROLES.map(role => [role, BigInt(initialBalancesWei[role])])), fundingRecords = [];
  const fundingTransactions = new Map();
  for (const [i, op] of funding.entries()) {
    const tx = Transaction.from(await wallets.deployer.signTransaction({ type: 0, chainId: 11155111n, nonce: Number(op.nonce),
      to: op.to, data: op.data, value: BigInt(op.valueWei), gasLimit: BigInt(op.gasLimit), gasPrice: 100000000n }));
    const blockNumber = toQuantity(i + 1), blockHash = id(`block-${i + 1}`);
    const receipt = { transactionHash: tx.hash, from: tx.from, to: tx.to, status: '0x1', blockNumber, blockHash,
      transactionIndex: '0x0', gasUsed: '0x5208', effectiveGasPrice: '0x5f5e100', contractAddress: null, logs: [] };
    fundingTransactions.set(tx.hash, { hash: tx.hash, from: tx.from, to: tx.to, input: tx.data, nonce: toQuantity(tx.nonce), value: toQuantity(tx.value),
      gas: toQuantity(tx.gasLimit), gasPrice: toQuantity(tx.gasPrice), chainId: toQuantity(tx.chainId), type: '0x0', r: tx.signature.r, s: tx.signature.s,
      v: toQuantity(tx.signature.networkV), blockNumber, blockHash, transactionIndex: '0x0' });
    fundingRecords.push({ operationId: op.id, status: 'CONFIRMED_K2', transactionHash: tx.hash, receipt,
      unsigned: { from: op.from, to: op.to, data: op.data, valueWei: op.valueWei, nonce: op.nonce, gasLimit: op.gasLimit, gasPriceWei: '100000000' } });
    balances.deployer -= BigInt(op.valueWei) + 21000n * 100000000n; balances[op.recipientRole] += BigInt(op.valueWei);
  }
  const fundingJournalBytes = encode({ format: 'dao-budget-sc10-case-journal-v1', caseId: profile.caseId, stage: 'FUNDING',
    profileSha256: approvedProfileSha256, accountsSha256, deploymentSource: SOURCE, helperSha, chainId: '11155111', confirmations: '2',
    authorityRaw, authoritySha256: sha256(authorityRaw), prerequisiteJournalSha256: null, initialBalancesWei, records: fundingRecords, status: 'FUNDED_K2' });
  const approvedFundingJournalSha256 = sha256(fundingJournalBytes);
  const baseline = Object.fromEntries(ROLES.map(role => [role, String(balances[role])]));
  for (const [i, receipt] of f.activeReceipts.entries()) {
    Object.assign(receipt, { from: profile.bootstrap[i].from, to: profile.bootstrap[i].to, effectiveGasPrice: '0x5f5e100' });
    f.journal.records[i].receipt = structuredClone(receipt);
    balances[profile.bootstrap[i].role] -= BigInt(receipt.gasUsed) * 100000000n;
  }
  const binding = { caseId: profile.caseId, campaignId, profileSha256: approvedProfileSha256, accountsSha256, deploymentSource: SOURCE,
    helperSha, deployer: accounts.deployer, fundingJournalSha256: approvedFundingJournalSha256, stage: 'BOOTSTRAP', chainId: '11155111' };
  const history = [], records = f.journal.records;
  for (const end of [5, 10, 15, 17]) {
    const start = history.length ? history.at(-1).claim.toPrefix : 0;
    if (start >= prefix) break;
    const toPrefix = end, ordinal = history.length, historySha256 = historyHash(history);
    const prefixProofSha256 = sha256(JSON.stringify({ profileSha256: approvedProfileSha256, accountsSha256,
      fundingJournalSha256: approvedFundingJournalSha256, records: records.slice(0, start), initialBalancesWei: baseline }));
    const { stage, ...base } = authorityBase;
    const authorityRaw = encode({ format: 'dao-budget-sc10-bootstrap-segment-authority-v1', ...base, stage: 'BOOTSTRAP', campaignId,
      sessionId: `segment-${ordinal}`, sixSignerTrust: 'CONFIRMED_BY_OWNER', fundingJournalSha256: approvedFundingJournalSha256,
      fromPrefix: start, toPrefix, historySha256, prefixProofSha256 }).toString();
    const claim = { format: 'dao-budget-sc10-bootstrap-segment-claim-v1', ...binding, ordinal, fromPrefix: start, toPrefix, historySha256,
      authoritySha256: sha256(authorityRaw), prefixProofSha256 };
    const claimSha256 = sha256(JSON.stringify(claim) + '\n');
    const journalBytes = encode({ format: 'dao-budget-sc10-bootstrap-segment-journal-v1', ...binding, ordinal, claimSha256,
      fromPrefix: start, toPrefix, historySha256, authoritySha256: sha256(authorityRaw), prefixProofSha256, authorityRaw,
      initialBalancesWei: baseline, confirmations: '2', records: records.slice(start, Math.min(end, prefix)),
      status: end > prefix ? 'FAIL_STOP' : end === 17 ? 'BOOTSTRAP_K2' : 'SEGMENT_K2' });
    const journalSha256 = sha256(journalBytes);
    history.push({ claim, claimSha256, journalBytes, journalSha256,
      seal: { format: 'dao-budget-sc10-bootstrap-segment-seal-v1', ...binding, ordinal, claimSha256, journalSha256 } });
  }
  const calls = [], original = f.rpc;
  const rpc = async (method, params = []) => {
    calls.push([method, params]);
    assert.ok(!['eth_sendRawTransaction', 'eth_estimateGas', 'eth_gasPrice'].includes(method), 'Export must never quote/sign/send');
    if (method === 'eth_getBalance') return toQuantity(balances[ROLES.find(role => accounts[role].toLowerCase() === params[0].toLowerCase())]);
    if (method === 'eth_getTransactionByHash' && fundingTransactions.has(params[0])) return structuredClone(fundingTransactions.get(params[0]));
    if (method === 'eth_getTransactionReceipt' && fundingTransactions.has(params[0])) return structuredClone(fundingRecords.find(record => record.transactionHash === params[0]).receipt);
    if (method === 'eth_getBlockByNumber' && BigInt(params[0]) >= 1n && BigInt(params[0]) <= 6n) {
      const block = await original(method, params); block.transactions = [fundingRecords[Number(BigInt(params[0])) - 1].transactionHash]; return block;
    }
    return original(method, params);
  };
  const store = { readHistory: async () => history.map(entry => ({ ...structuredClone(entry), journalBytes: Buffer.from(entry.journalBytes) })),
    claim: () => { throw new Error('Export cannot mutate history'); } };
  const options = { ...input, fundingJournalBytes, approvedFundingJournalSha256, campaignId, helperSha, root, rpc, store, approvedHistorySha256: historyHash(history) };
  function rewrite(index, alter) {
    const entry = history[index], journal = JSON.parse(entry.journalBytes); alter(journal);
    entry.journalBytes = encode(journal); entry.journalSha256 = sha256(entry.journalBytes); entry.seal.journalSha256 = entry.journalSha256;
    options.approvedHistorySha256 = historyHash(history);
  }
  return { options, profile, history, f, calls, rewrite };
}

async function directory(t) {
  const path = await mkdtemp(join(tmpdir(), 'sc10-manifest-synthetic-'));
  t.after(() => rm(path, { recursive: true, force: true }));
  return path;
}
const absent = path => assert.rejects(readFile(path), { code: 'ENOENT' });

test('known-fake complete protocol exports source schema and all original compiler ABIs without real deployment claims', async t => {
  const c = await campaignFixture(), parent = await directory(t), output = join(parent, 'bundle');
  const historyBefore = c.history.map(entry => Buffer.from(entry.journalBytes));
  const summary = await exportBootstrapManifest({ ...c.options, output });
  const manifest = JSON.parse(await readFile(join(output, 'manifest.json'))), marker = JSON.parse(await readFile(join(output, 'complete.json')));
  const proof = JSON.parse(await readFile(join(output, 'proof.json'))).proof.bootstrapProof;
  assert.equal(proof.status, 'NOT_AUTHORIZED'); assert.equal(proof.confirmedPrefix, 17); assert.equal(proof.signedTail, false);
  assert.deepEqual(proof.remaining, []); assert.equal(proof.canSign || proof.canSend || proof.canResume, false);
  assert.equal(proof.sourceAudits.at(-1).sourceCommit, SOURCE);
  assert.equal(summary.status, 'EXPORTED_DEPLOYED_K2');
  assert.equal(manifest.format, 'dao-budget-sepolia-governance-v1'); assert.equal(manifest.chainId, '11155111');
  assert.equal(manifest.mode, 'SEPOLIA'); assert.equal(manifest.status, 'DEPLOYED_K2'); assert.equal(manifest.confirmations, '2');
  assert.equal(manifest.sourceCommit, SOURCE); assert.deepEqual(manifest.accounts, accounts); assert.deepEqual(manifest.config, CONFIG);
  assert.equal(manifest.transactions.length, 17); assert.equal(manifest.receipts.length, 17);
  for (const [i, op] of c.profile.bootstrap.entries()) {
    assert.equal(manifest.transactions[i].label, op.label); assert.equal(manifest.receipts[i].label, op.label);
    assert.equal(manifest.transactions[i].transactionHash, c.f.activeReceipts[i].transactionHash);
    assert.equal(manifest.receipts[i].blockHash, c.f.activeReceipts[i].blockHash);
  }
  for (const [i, key] of keys.entries()) {
    assert.equal(manifest.contracts[key].address, c.f.activeReceipts[i].contractAddress);
    assert.equal(manifest.contracts[key].deploymentBlock, String(BigInt(c.f.activeReceipts[i].blockNumber)));
    assert.equal(manifest.contracts[key].transactionHash, c.f.activeReceipts[i].transactionHash);
    const bytes = await readFile(join(output, `abi/${key}.json`));
    assert.deepEqual(JSON.parse(bytes), artifacts[key].abi); assert.equal(sha256(bytes), manifest.provenance.artifacts[key].abiSha256);
  }
  assert.equal(manifest.scanFromBlock, manifest.contracts.GOV.deploymentBlock);
  assert.equal(manifest.preRenounceRoleCheck.stage, 'bootstrap'); assert.equal(manifest.roleCheck.stage, 'final');
  assert.equal(manifest.roleCheck.anchorRecheck.blockHash, manifest.roleCheck.blockHash);
  assert.equal(manifest.roleCheck.tipAnchorRecheck.blockHash, manifest.roleCheck.tipCheck.blockHash);
  assert.equal(manifest.exportProvenance.historySha256, c.options.approvedHistorySha256);
  for (const [name, expected] of Object.entries(marker.outputs)) {
    const bytes = await readFile(join(output, name)); assert.equal(sha256(bytes), expected.sha256); assert.equal(bytes.length, expected.bytes);
  }
  assert.equal(sha256(await readFile(join(output, 'provenance.json'))), marker.provenanceSha256);
  assert.ok(!(await readdir(output)).includes('.complete.pending'));
  assert.deepEqual(c.history.map(entry => Buffer.from(entry.journalBytes)), historyBefore);
  assert.equal(summary.canSign || summary.canSend || summary.canResume, false);
});

test('partial, unsigned, signed unknown and pending bootstrap tails cannot export terminal status', async t => {
  const parent = await directory(t);
  for (const kind of ['partial', 'unsigned', 'unknown', 'pending']) {
    const c = await campaignFixture(kind === 'partial' ? 15 : 17), output = join(parent, kind);
    if (kind !== 'partial') c.rewrite(3, journal => {
      journal.status = 'FAIL_STOP'; const tail = journal.records.at(-1); delete tail.receipt;
      if (kind === 'unsigned') { tail.status = 'AWAITING_SIGNER'; delete tail.transactionHash; }
      else tail.status = 'SIGNED';
    });
    if (kind === 'unknown' || kind === 'pending') {
      const rpc = c.options.rpc, tailHash = c.f.activeReceipts.at(-1).transactionHash;
      c.options.rpc = (method, params = []) => {
        if (params[0] === tailHash && method === 'eth_getTransactionReceipt') return null;
        if (params[0] === tailHash && method === 'eth_getTransactionByHash') return kind === 'unknown' ? null :
          { ...c.f.transactions[tailHash], blockHash: null, blockNumber: null, transactionIndex: null };
        return rpc(method, params);
      };
    }
    await assert.rejects(exportBootstrapManifest({ ...c.options, output }), /refused/); await absent(join(output, 'manifest.json'));
  }
});

test('chain, deployment, receipt, canonical, runtime, role and late complete-receipt drift all refuse export', async t => {
  const parent = await directory(t);
  for (const kind of ['chain', 'genesis', 'receipt', 'creation', 'below-k2', 'membership', 'runtime', 'roles', 'reorg', 'late-fee', 'late-sender', 'late-destination']) {
    const c = await campaignFixture(), output = join(parent, kind), rpc = c.options.rpc, first = c.f.activeReceipts[0];
    let canonicalReads = 0, stateObserved = false;
    c.options.rpc = async (method, params = []) => {
      const result = await rpc(method, params);
      if (method === 'eth_call') stateObserved = true;
      if (kind === 'chain' && method === 'eth_chainId') return '0x1';
      if (kind === 'genesis' && method === 'eth_getBlockByNumber' && params[0] === '0x0') return { ...result, hash: id('wrong-genesis') };
      if (kind === 'below-k2' && method === 'eth_blockNumber') return c.f.activeReceipts.at(-1).blockNumber;
      if (kind === 'creation' && method === 'eth_getTransactionReceipt' && params[0] === first.transactionHash) return { ...result, contractAddress: accounts.outsider };
      if (stateObserved && method === 'eth_getTransactionReceipt' && params[0] === first.transactionHash) {
        if (kind === 'late-fee') return { ...result, effectiveGasPrice: '0x1' };
        if (kind === 'late-sender') return { ...result, from: accounts.outsider };
        if (kind === 'late-destination') return { ...result, to: accounts.outsider };
      }
      if (kind === 'receipt' && method === 'eth_getTransactionReceipt' && params[0] === first.transactionHash) return { ...result, gasUsed: '0x10001' };
      if (kind === 'membership' && method === 'eth_getBlockByNumber' && params[0] === first.blockNumber) return { ...result, transactions: [id('wrong-member')] };
      if (kind === 'runtime' && method === 'eth_getCode' && params[0].toLowerCase() === c.profile.creates[0].address.toLowerCase()) return '0x6000';
      if (kind === 'roles' && method === 'eth_call' && params[0].to.toLowerCase() === c.profile.creates[2].address.toLowerCase()) {
        const iface = new Interface(artifacts.Treasury.abi), parsed = iface.parseTransaction({ data: params[0].data });
        if (parsed.name === 'hasRole') return iface.encodeFunctionResult(parsed.fragment, [true]);
      }
      if (kind === 'reorg' && method === 'eth_getBlockByNumber' && params[0] === '0x3a' && ++canonicalReads >= 3) return { ...result, hash: id('reorg-during-export') };
      return result;
    };
    await assert.rejects(exportBootstrapManifest({ ...c.options, output }), /refused/); await absent(join(output, 'complete.json'));
  }
});

test('approved profile/source/artifact/ABI/history/funding mismatches and unsealed history refuse', async t => {
  const parent = await directory(t);
  for (const kind of ['profile-bytes', 'accounts', 'source', 'artifact', 'abi', 'history', 'funding', 'unsealed', 'history-changed']) {
    const c = await campaignFixture(17, profile => {
      if (kind === 'source') profile.manifestTemplate.provenance.sourceHashes[Object.keys(profile.manifestTemplate.provenance.sourceHashes)[0]] = '0'.repeat(64);
      if (kind === 'artifact') profile.manifestTemplate.provenance.artifacts.GOV.sha256 = '0'.repeat(64);
      if (kind === 'abi') profile.manifestTemplate.provenance.artifacts.GOV.abiSha256 = '0'.repeat(64);
    }), output = join(parent, kind);
    if (kind === 'profile-bytes') c.options.profileBytes = Buffer.concat([c.options.profileBytes, Buffer.from(' ')]);
    if (kind === 'accounts') c.options.approvedAccountsSha256 = '0'.repeat(64);
    if (kind === 'history') c.options.approvedHistorySha256 = '0'.repeat(64);
    if (kind === 'funding') c.options.approvedFundingJournalSha256 = '0'.repeat(64);
    if (kind === 'unsealed') c.options.store.readHistory = async () => { throw new Error('unsealed history HOLD'); };
    if (kind === 'history-changed') {
      const read = c.options.store.readHistory; let count = 0;
      c.options.store.readHistory = async () => { const history = await read(); if (++count > 1) history.at(-1).seal.ordinal = 99; return history; };
    }
    await assert.rejects(exportBootstrapManifest({ ...c.options, output }),
      ['source', 'artifact', 'abi'].includes(kind) ? /BOOTSTRAP_AUDIT_BLOCKED/ : undefined);
    await absent(join(output, 'manifest.json'));
  }
});

test('existing output directory/file/symlink and symlinked parent are never overwritten', async t => {
  const parent = await directory(t), c = await campaignFixture();
  const existing = join(parent, 'existing'), file = join(parent, 'file'), alias = join(parent, 'alias'), parentAlias = join(parent, 'parent-alias');
  await mkdir(existing); await writeFile(join(existing, 'sentinel'), 'unchanged'); await writeFile(file, 'unchanged');
  await symlink(existing, alias); await symlink(existing, parentAlias);
  for (const output of [existing, file, alias, join(parentAlias, 'new')]) await assert.rejects(exportBootstrapManifest({ ...c.options, output }));
  assert.equal(await readFile(file, 'utf8'), 'unchanged'); assert.equal(await readFile(join(existing, 'sentinel'), 'utf8'), 'unchanged');
  assert.deepEqual(await readdir(existing), ['sentinel']);
});

// Actual continuation engines produce every funding and bootstrap journal below.
// Source state is modeled by the existing exact-e17 synthetic RPC; the terminal
// exporter still performs its real source/runtime/role/ABI audit, without a stub.
async function bootstrap720Campaign(fundingVersion) {
  const { input, profile } = await campaignFixture(0, p => {
    p.format = PROFILE_TTL720; p.policy.ttlSeconds = 720;
  }, true);
  const helperSha = '7'.repeat(40), anchor = { number: '0', hash: SEPOLIA.genesisHash };
  const saved = { now: Date.parse('2026-12-05T10:00:00Z'), attempts: [], journals: [], loads: 0, signs: 0, sends: 0 };
  const balances = { ...profile.initialBalancesWei }, nonces = { ...profile.initialNonces };
  const transactions = new Map(), receipts = new Map();
  let prefix = 0, view = fixture(0);
  const roleOf = address => ROLES.find(role => accounts[role].toLowerCase() === address?.toLowerCase());
  const rpc = async (method, params = []) => {
    await saved.onRpc?.(method, params, prefix);
    if (method === 'eth_gasPrice') return toQuantity(100000000n);
    if (method === 'eth_getBalance') return toQuantity(BigInt((params[1] === '0x0' ? profile.initialBalancesWei : balances)[roleOf(params[0])] ?? '0'));
    if (method === 'eth_getTransactionCount') {
      const role = roleOf(params[0]);
      if (!role) return '0x0';
      if (['latest', 'pending'].includes(params[1])) return toQuantity(BigInt(nonces[role]));
      if (BigInt(params[1]) < 8n) return toQuantity(BigInt(profile.initialNonces[role])
        + (role === 'deployer' ? BigInt(Math.min(transactions.size, Number(BigInt(params[1])))) : 0n));
    }
    if (method === 'eth_estimateGas') {
      const op = [...profile.funding, ...profile.bootstrap].find(op => op.from.toLowerCase() === params[0].from.toLowerCase()
        && BigInt(op.nonce) === BigInt(params[0].nonce) && op.data === params[0].data);
      assert.ok(op, 'Estimate must match an approved operation');
      return toQuantity(BigInt(op.gasEstimate));
    }
    if (method === 'eth_getTransactionByHash' && transactions.has(params[0])) return structuredClone(transactions.get(params[0]));
    if (method === 'eth_getTransactionReceipt' && receipts.has(params[0])) return structuredClone(receipts.get(params[0]));
    if (method === 'eth_getBlockByNumber') {
      const block = await view.rpc(method, params);
      if (params[0] === 'pending') return { ...block, baseFeePerGas: toQuantity(50000000n), gasLimit: toQuantity(30000000n) };
      const height = BigInt(block.number);
      if (height >= 1n && height <= 6n) block.transactions = [...receipts.values()]
        .filter(receipt => BigInt(receipt.blockNumber) === height).map(receipt => receipt.transactionHash);
      return block;
    }
    if (method === 'eth_sendRawTransaction') {
      const tx = Transaction.from(params[0]), sender = roleOf(tx.from);
      const durable = saved.journals.at(-1).records.at(-1);
      assert.equal(durable.status, 'SIGNED'); assert.equal(durable.transactionHash, tx.hash);
      saved.sends++;
      let receipt;
      if (tx.data === '0x') {
        const index = transactions.size, blockNumber = toQuantity(index + 1), blockHash = id(`block-${index + 1}`);
        receipt = { transactionHash: tx.hash, from: tx.from, to: tx.to, status: '0x1', blockNumber, blockHash,
          transactionIndex: '0x0', gasUsed: '0x5208', effectiveGasPrice: toQuantity(tx.gasPrice), contractAddress: null, logs: [] };
        transactions.set(tx.hash, { hash: tx.hash, from: tx.from, to: tx.to, input: tx.data, nonce: toQuantity(tx.nonce),
          value: toQuantity(tx.value), gas: toQuantity(tx.gasLimit), gasPrice: toQuantity(tx.gasPrice), chainId: toQuantity(tx.chainId),
          type: '0x0', r: tx.signature.r, s: tx.signature.s, v: toQuantity(tx.signature.networkV),
          blockNumber, blockHash, transactionIndex: '0x0' });
        receipts.set(tx.hash, receipt);
        balances[roleOf(tx.to)] = String(BigInt(balances[roleOf(tx.to)]) + tx.value);
      } else {
        view = fixture(++prefix);
        for (const [index, item] of view.activeReceipts.entries())
          Object.assign(item, { from: profile.bootstrap[index].from, to: profile.bootstrap[index].to, effectiveGasPrice: toQuantity(tx.gasPrice) });
        receipt = view.activeReceipts.at(-1);
        assert.equal(tx.hash, receipt.transactionHash, 'The actual engine must sign the exact source-bound bootstrap transaction');
      }
      balances[sender] = String(BigInt(balances[sender]) - tx.value - BigInt(receipt.gasUsed) * tx.gasPrice);
      nonces[sender] = String(BigInt(nonces[sender]) + 1n);
      return tx.hash;
    }
    return view.rpc(method, params);
  };
  const binding = { caseId: profile.caseId, profileSha256: input.approvedProfileSha256, accountsSha256: input.approvedAccountsSha256,
    deploymentSource: SOURCE, helperSha, deployer: accounts.deployer, chainId: '11155111' };
  const fundingBinding = { ...binding, campaignId: 'SYNTHETIC-FUNDING720', segmentSize: 2, stage: 'FUNDING' };
  const fundingStore = memoryContinuationStore(fundingBinding, saved);
  const loadSigner = async () => {
    saved.loads++; await saved.onLoad?.();
    return async unsigned => {
      saved.signs++; await saved.onSign?.();
      const { from, ...request } = unsigned; return wallets[roleOf(from)].signTransaction(request);
    };
  };
  const baseOptions = { ...input, helperSha, rpc, clock: () => saved.now, loadSigner, confirmationOptions: { pollMs: 1, timeoutMs: 20 } };
  const baseAuthority = () => ({ caseId: profile.caseId, profileSha256: input.approvedProfileSha256,
    accountsSha256: input.approvedAccountsSha256, deploymentSource: SOURCE, helperSha, owner: profile.owner,
    createdAt: new Date(saved.now).toISOString(), expiresAt: new Date(saved.now + 720000).toISOString(), maxAgeSeconds: 720,
    feeCapWei: profile.policy.feeCapWei, fundingOutflowCapWei: profile.fundingOutflowCapWei, totalBudgetWei: profile.totalBudgetWei,
    anchor, custodyExclusiveUse: 'CONFIRMED_BY_OWNER', backup: 'CONFIRMED_BY_OWNER' });
  const approve = (options, authority) => {
    const authorityBytes = Buffer.concat([encode(authority), Buffer.from('\n ')]);
    return { ...options, authorityBytes, approvedAuthoritySha256: sha256(authorityBytes) };
  };
  const fundingOptions = { ...baseOptions, campaignId: fundingBinding.campaignId, segmentSize: 2, store: fundingStore.store };
  const fundingGrants = [];
  for (const fromPrefix of [0, 2, 4]) {
    const proof = await reconcileFundingCampaign(fundingOptions);
    assert.equal(proof.status, 'PREFIX_K2_REVIEWABLE', proof.errorCode); assert.equal(proof.confirmedPrefix, fromPrefix);
    const authority = { ...baseAuthority(), format: `dao-budget-sc10-funding-segment-authority-v${fundingVersion}`,
      stage: 'FUNDING', campaignId: fundingBinding.campaignId, segmentSize: 2, sessionId: `funding-${fromPrefix}`,
      fromPrefix, toPrefix: fromPrefix + 2, historySha256: proof.historySha256, prefixProofSha256: proof.prefixProofSha256,
      deadlineAdmission: { format: 'dao-budget-sc10-deadline-admission-v1', beforeClaimMs: 300000,
        beforePrivateMs: 240000, beforeSignMs: 120000, beforeDispatchMs: 30000 },
      remainingPathBudget: selectedFundingBudget(fromPrefix, fromPrefix + 2) };
    if (fundingVersion === 6) authority.sharedDeadline = { format: SHARED_DEADLINE_FORMAT, expiresAt: authority.expiresAt };
    const grant = approve(fundingOptions, authority); fundingGrants.push(grant);
    const result = await (fundingVersion === 6 ? executeFundingSharedDeadlineSegment : executeFundingSegment)(grant);
    assert.equal(result.authorityRaw, grant.authorityBytes.toString()); assert.equal(result.confirmedPrefix, fromPrefix + 2);
  }
  const fundingProof = await reconcileFundingCampaign(fundingOptions);
  assert.equal(fundingProof.status, 'COMPLETE_K2', fundingProof.errorCode);
  const fundingJournalBytes = encode(fundingProof.fundingEvidence);
  assert.deepEqual(copyFundingCampaignEvidenceBytes(fundingJournalBytes), fundingJournalBytes);
  for (const [index, entry] of fundingProof.fundingEvidence.history.entries()) {
    const journal = JSON.parse(entry.journalRaw);
    assert.equal(journal.authorityRaw, fundingGrants[index].authorityBytes.toString());
    assert.equal(journal.profileSha256, input.approvedProfileSha256);
    assert.equal(JSON.parse(journal.authorityRaw).maxAgeSeconds, 720);
  }
  saved.now += 720001; // Expired complete funding is factual evidence, never a bootstrap grant.
  const fundingJournalSha256 = sha256(fundingJournalBytes);
  const bootstrapBinding = { ...binding, campaignId: 'SYNTHETIC-BOOTSTRAP720', fundingJournalSha256, stage: 'BOOTSTRAP' };
  const bootstrapStore = memoryContinuationStore(bootstrapBinding, saved);
  const options = { ...baseOptions, campaignId: bootstrapBinding.campaignId, fundingJournalBytes,
    approvedFundingJournalSha256: fundingJournalSha256, store: bootstrapStore.store,
    bootstrapAudit: async ({ journal, confirmedPrefix }) => {
      assert.equal(journal.records.length, confirmedPrefix); assert.equal(confirmedPrefix, prefix);
      return { synthetic: true, confirmedPrefix };
    } };
  async function grant() {
    const proof = await reconcileBootstrapCampaign(options);
    assert.equal(proof.status, 'PREFIX_K2_REVIEWABLE', proof.errorCode);
    return approve(options, { ...baseAuthority(), format: 'dao-budget-sc10-bootstrap-segment-authority-v3',
      stage: 'BOOTSTRAP', campaignId: bootstrapBinding.campaignId, sessionId: `bootstrap-${proof.confirmedPrefix}`,
      sixSignerTrust: 'CONFIRMED_BY_OWNER', fundingJournalSha256, fromPrefix: proof.confirmedPrefix,
      toPrefix: [5, 10, 15, 17].find(end => end > proof.confirmedPrefix), historySha256: proof.historySha256,
      prefixProofSha256: proof.prefixProofSha256 });
  }
  return { options, profile, input, saved, grant, approve, entries: bootstrapStore.entries, state: bootstrapStore.state };
}

for (const fundingVersion of [5, 6]) test(`bootstrap720 funding-v${fundingVersion} actual engines retain one profile through all boundaries and manifest export`, async t => {
  const c = await bootstrap720Campaign(fundingVersion), profileBefore = Buffer.from(c.input.profileBytes);
  const fundingBefore = Buffer.from(c.options.fundingJournalBytes), rawAuthorities = [];
  const first = await c.grant(), firstAuthority = JSON.parse(first.authorityBytes);
  const baseline = { loads: c.saved.loads, signs: c.saved.signs, sends: c.saved.sends };
  const failures = [
    [{ ...firstAuthority, format: 'dao-budget-sc10-bootstrap-segment-authority-v2', maxAgeSeconds: 480,
      expiresAt: new Date(c.saved.now + 480000).toISOString() }, 'AUTHORITY_BINDING_MISMATCH'],
    [{ ...firstAuthority, maxAgeSeconds: 480 }, 'INVALID_AUTHORITY_TIME'],
    [{ ...firstAuthority, expiresAt: new Date(c.saved.now + 720001).toISOString() }, 'INVALID_AUTHORITY_TIME'],
    [{ ...firstAuthority, feeCapWei: '1' }, 'AUTHORITY_BINDING_MISMATCH'],
    [{ ...firstAuthority, profileSha256: '0'.repeat(64) }, 'AUTHORITY_BINDING_MISMATCH'],
    [{ ...firstAuthority, fundingJournalSha256: '0'.repeat(64) }, 'AUTHORITY_BINDING_MISMATCH'],
    [{ ...firstAuthority, sharedDeadline: { format: SHARED_DEADLINE_FORMAT, expiresAt: firstAuthority.expiresAt } }, 'INVALID_SEGMENT_AUTHORITY_SCHEMA'],
    [{ ...firstAuthority, deadlineAdmission: { beforeSignMs: 120000 } }, 'INVALID_SEGMENT_AUTHORITY_SCHEMA']
  ];
  for (const [authority, code] of failures) await assert.rejects(executeBootstrapSegment(c.approve(c.options, authority)), { code });
  await assert.rejects(executeBootstrapSegment({ ...first, authorityBytes: Buffer.concat([first.authorityBytes, Buffer.from(' ')]) }),
    { code: 'AUTHORITY_SHA_MISMATCH' });
  const historical = structuredClone(c.profile); historical.format = PROFILE_TTL480; historical.policy.ttlSeconds = 480;
  const profileBytes = encode(historical), digest = sha256(profileBytes);
  await assert.rejects(executeBootstrapSegment(c.approve({ ...c.options, profileBytes, approvedProfileSha256: digest },
    { ...firstAuthority, profileSha256: digest })), { code: 'AUTHORITY_BINDING_MISMATCH' });
  for (const delta of [-1, 720000, 720001]) {
    c.saved.now = Date.parse(firstAuthority.createdAt) + delta;
    await assert.rejects(executeBootstrapSegment(first), { code: 'AUTHORITY_EXPIRED_OR_FUTURE' });
  }
  c.saved.now = Date.parse(firstAuthority.createdAt);
  assert.equal(c.state.claims, 0);
  for (const key of Object.keys(baseline)) assert.equal(c.saved[key], baseline[key]);
  for (const end of [5, 10, 15, 17]) {
    const grant = await c.grant(), authority = JSON.parse(grant.authorityBytes);
    assert.equal(authority.fromPrefix, rawAuthorities.length ? [5, 10, 15][rawAuthorities.length - 1] : 0);
    assert.equal(authority.toPrefix, end); assert.equal(authority.profileSha256, c.input.approvedProfileSha256);
    c.saved.now += 480001; // Actually use the longer bootstrap lifetime, not a relabeled TTL480 grant.
    c.saved.onRpc = (method, params, prefix) => {
      if (method === 'eth_getTransactionReceipt' && prefix === end) c.saved.now = Date.parse(authority.expiresAt) + 1;
    };
    const result = await executeBootstrapSegment(grant);
    c.saved.onRpc = undefined;
    assert.equal(result.confirmedPrefix, end); assert.equal(result.authorityRaw, grant.authorityBytes.toString());
    assert.equal(result.authoritySha256, grant.approvedAuthoritySha256); rawAuthorities.push(result.authorityRaw);
    const proof = await reconcileBootstrapCampaign(c.options);
    assert.equal(proof.status, end === 17 ? 'COMPLETE_K2' : 'PREFIX_K2_REVIEWABLE', proof.errorCode);
    assert.equal(proof.confirmedPrefix, end); assert.equal(proof.canSign || proof.canSend || proof.canResume, false);
  }
  const before = c.entries.map(entry => Buffer.from(entry.journalBytes)), parent = await directory(t), output = join(parent, 'bootstrap720');
  const summary = await exportBootstrapManifest({ ...c.options, root, approvedHistorySha256: historyHash(c.entries), output });
  assert.equal(summary.status, 'EXPORTED_DEPLOYED_K2');
  const manifest = JSON.parse(await readFile(join(output, 'manifest.json')));
  assert.equal(manifest.sourceCommit, SOURCE); assert.equal(manifest.exportProvenance.profileSha256, c.input.approvedProfileSha256);
  for (const key of keys) assert.deepEqual(JSON.parse(await readFile(join(output, `abi/${key}.json`))), artifacts[key].abi);
  assert.deepEqual(c.input.profileBytes, profileBefore); assert.deepEqual(c.options.fundingJournalBytes, fundingBefore);
  assert.deepEqual(c.entries.map(entry => Buffer.from(entry.journalBytes)), before);
  assert.equal(c.saved.signs, 23); assert.equal(c.saved.sends, 23); assert.equal(c.state.claims, 4);
  for (const [index, entry] of c.entries.entries()) {
    const journal = JSON.parse(entry.journalBytes), authority = JSON.parse(journal.authorityRaw);
    assert.equal(journal.authorityRaw, rawAuthorities[index]); assert.equal(authority.maxAgeSeconds, 720);
    assert.equal(authority.format, 'dao-budget-sc10-bootstrap-segment-authority-v3');
    assert.equal(sha256(journal.authorityRaw), journal.authoritySha256);
  }
  // Repaired outer hashes must not launder an invalid original authority.
  const retained = structuredClone(c.entries.at(-1)), entry = c.entries.at(-1);
  for (const defect of ['lifetime', 'policy', 'raw-hash']) {
    Object.assign(entry, structuredClone(retained));
    const journal = JSON.parse(Buffer.from(entry.journalBytes)), authority = JSON.parse(journal.authorityRaw);
    if (defect === 'lifetime') authority.maxAgeSeconds = 480;
    if (defect === 'policy') authority.feeCapWei = '1';
    journal.authorityRaw = defect === 'raw-hash' ? journal.authorityRaw + ' ' : encode(authority).toString();
    if (defect !== 'raw-hash') journal.authoritySha256 = sha256(journal.authorityRaw);
    entry.claim.authoritySha256 = journal.authoritySha256; entry.claimSha256 = sha256(JSON.stringify(entry.claim) + '\n');
    journal.claimSha256 = entry.claimSha256; entry.journalBytes = encode(journal); entry.journalSha256 = sha256(entry.journalBytes);
    Object.assign(entry.seal, { claimSha256: entry.claimSha256, journalSha256: entry.journalSha256 });
    const proof = await reconcileBootstrapCampaign(c.options);
    assert.equal(proof.status, 'BLOCKED');
    assert.equal(proof.errorCode, { lifetime: 'INVALID_AUTHORITY_TIME', policy: 'AUTHORITY_BINDING_MISMATCH', 'raw-hash': 'AUTHORITY_SHA_MISMATCH' }[defect]);
    assert.equal(proof.canSign || proof.canSend || proof.canResume, false);
  }
  Object.assign(entry, retained);
});

test('bootstrap720 monotonic rollback after private entry retains failure and never signs or sends a bootstrap transaction', async () => {
  const c = await bootstrap720Campaign(6), grant = await c.grant();
  c.saved.onLoad = () => { c.saved.now--; };
  await assert.rejects(executeBootstrapSegment(grant), { code: 'AUTHORITY_CLOCK_ROLLBACK' });
  assert.equal(c.saved.signs, 6); assert.equal(c.saved.sends, 6);
  assert.equal(c.state.claims, 1); assert.equal(JSON.parse(c.entries[0].journalBytes).status, 'FAIL_STOP');
  assert.equal((await reconcileBootstrapCampaign(c.options)).confirmedPrefix, 0);
});
