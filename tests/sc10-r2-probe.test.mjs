import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { concat, getAddress, getCreateAddress, id, keccak256, toBeHex, ZeroAddress, ZeroHash } from 'ethers';
import { ROLES, sha256, SOURCE } from '../scripts/sc10_case_profile.mjs';
import { approvedMap, checkHistory, checkReceipt, codeEvidence, summarize } from './helpers/sc10-r2-probe.mjs';
import { checkCodeFrame } from '../scripts/sc10_code_frame.mjs';

const caseId = 'sc10-fresh-11111111-2222-4333-8444-555555555555';
const accounts = Object.fromEntries(ROLES.map(role => [role, getAddress(`0x${id(`probe:${role}`).slice(-40)}`)]));
const map = { format: 'dao-budget-sepolia-accounts-v1', approvedSourceCommit: SOURCE, chainId: '11155111',
  signerOwner: 'dung0611', accounts };
const encode = value => Buffer.from(JSON.stringify(value));
const approve = bytes => approvedMap(caseId, bytes, sha256(bytes));

test('only separately pinned, exact public ceremony bytes can select a probe subject', () => {
  const bytes = encode(map);
  const subject = approve(bytes);
  assert.equal(subject.creates[0].address, getCreateAddress({ from: accounts.deployer, nonce: 6 }));
  assert.throws(() => approvedMap(caseId, Buffer.concat([bytes, Buffer.from('\n')]), sha256(bytes)), /Unapproved/);
  assert.throws(() => approvedMap('sc10-old', bytes, sha256(bytes)));
  assert.throws(() => approvedMap('sc10-fresh-39e1460e-7899-431f-812f-7516ffa2385d', bytes, sha256(bytes)), /Wrong ceremony binding/);
  for (const patch of [{ signerOwner: 'other' }, { approvedSourceCommit: '0'.repeat(40) }, { chainId: '1' },
    { extra: true }, { accounts: { ...accounts, A: accounts.B } }, { accounts: { ...accounts, A: ZeroAddress } },
    { accounts: { ...accounts, A: subject.creates[4].address } }]) {
    assert.throws(() => approve(encode({ ...map, ...patch })));
  }
  assert.throws(() => approve(Buffer.from(`{"chainId":"1",${bytes.toString().slice(1)}`)), /Duplicate/);
});

test('a newly pinned map still excludes both archived actor and CREATE sets', async () => {
  for (const file of ['examples/sepolia-normalization.expected.json', 'evidence/sc10-new-case-adapter-20261205/accounts.json']) {
    const archived = JSON.parse(await readFile(new URL(`../docs/${file}`, import.meta.url))).accounts;
    for (const A of [archived.A, getCreateAddress({ from: archived.deployer, nonce: 0 }),
      getCreateAddress({ from: archived.deployer, nonce: 10 })]) {
      assert.throws(() => approve(encode({ ...map, accounts: { ...accounts, A } })), { code: 'HISTORICAL_ADDRESS_OVERLAP' });
    }
  }
});

test('one EVM frame binds height and a nonempty control to all nine actors and five CREATE slots', () => {
  const control = '0x6000';
  const words = [toBeHex(21, 32), keccak256(control), keccak256('0x'), ...Array(13).fill(ZeroHash)];
  assert.equal(checkCodeFrame(concat(words), 21, control), 'EMPTY');
  assert.equal(checkCodeFrame(concat(words), 20, control), 'INCONSISTENT');
  assert.equal(checkCodeFrame(concat(words), 21, '0x00'), 'INCONSISTENT');
  assert.equal(checkCodeFrame(concat(words), 21, '0x'), 'MISSING');
  assert.equal(checkCodeFrame(concat(words.slice(0, -1)), 21, control), 'MISSING');
  for (const i of [2, 10, 11, 15]) {
    assert.equal(checkCodeFrame(concat(words.with(i, id('unexpected code'))), 21, control), 'NONEMPTY');
  }
});

test('equal, missing or unstable code never proves pending; delegation must match the expected designator', () => {
  const target = [{ kind: 'CREATE' }];
  const values = ['0x', '0x', '0x6000'];
  assert.equal(codeEvidence(true, target, values), 'CREATE');
  assert.equal(codeEvidence(false, target, values), 'UNSTABLE');
  assert.equal(codeEvidence(true, [], []), 'NO_CANDIDATE');
  assert.equal(codeEvidence(true, target, ['0x', '0x', '0x']), 'EQUAL');
  assert.equal(codeEvidence(true, target, ['0x', '0x', null]), 'MISSING');
  assert.equal(codeEvidence(true, target, ['0xaa', '0x', '0xbb']), 'INCONSISTENT');
  const expected = `0xef0100${accounts.B.slice(2).toLowerCase()}`;
  const delegation = [{ kind: 'EIP7702', expected }];
  assert.equal(codeEvidence(true, delegation, values), 'INCONSISTENT');
  assert.equal(codeEvidence(true, delegation, ['0x', '0x', expected]), 'EIP7702');
  const upper = `0x${expected.slice(2).toUpperCase()}`;
  assert.equal(codeEvidence(true, delegation, [upper, upper, expected]), 'EQUAL');
});

test('missing evidence or a single dirty protected read blocks an otherwise positive observation pair', () => {
  const dossierCase = 'sc10-fresh-39e1460e-7899-431f-812f-7516ffa2385d';
  const sample = { stable: true, historical: true, full: true, r2: { result: 'PASS' }, nonempty: 0,
    child: true, canonicalK2: true, pendingParent: id('tip'), hash: id('tip'), protectedReads: 126,
    codeFrames: ['EMPTY', 'EMPTY', 'EMPTY'],
    missingNonceBalanceCode: [0, 0, 0], numberWitness: true, balanceWitness: true, nonceWitness: true,
    senderReadsComplete: true, codeWitness: false, codeResult: 'EQUAL' };
  const positive = { ...sample, codeResult: 'CREATE', codeWitness: true };
  assert.equal(summarize([sample, sample]), 'HOLD');
  assert.equal(summarize([sample, sample], caseId), 'HOLD');
  assert.equal(summarize([sample], dossierCase), 'HOLD');
  assert.equal(summarize([{ ...sample, nonceWitness: false }, { ...sample, balanceWitness: false,
    codeResult: 'NO_CANDIDATE' }], dossierCase), 'OBSERVED_NOT_AUTHORIZED');
  for (const patch of [{ nonceWitness: false }, { balanceWitness: false }, { pendingParent: id('fork') },
    { child: false }, { canonicalK2: false }, { protectedReads: 125 }, { codeFrames: ['EMPTY', 'EMPTY'] },
    { codeFrames: ['EMPTY', 'EMPTY', 'INCONSISTENT'] }, { codeResult: undefined }]) {
    const bad = { ...sample, ...patch };
    assert.equal(summarize([bad, bad], dossierCase), 'HOLD');
  }
  assert.equal(summarize([positive, sample]), 'OBSERVED_NOT_AUTHORIZED');
  for (const patch of [{ nonempty: 1 }, { missingNonceBalanceCode: [0, 0, 1] }, { stable: false },
    { historical: false }, { numberWitness: false }, { senderReadsComplete: false },
    { r2: { result: 'HOLD' } }, { codeResult: 'INCONSISTENT' }]) {
    assert.equal(summarize([positive, { ...sample, ...patch }]), 'HOLD');
    assert.equal(summarize([sample, { ...sample, ...patch }], dossierCase), 'HOLD');
  }
});

test('reorg, wrong canonical inclusion and disappearing or changing receipt stop the probe', () => {
  const transactionHash = id('public sample');
  const anchor = { number: '0x4', hash: id('four'), transactions: [transactionHash] };
  const middle = { number: '0x5', parentHash: anchor.hash, hash: id('five') };
  const tip = { number: '0x6', parentHash: middle.hash, hash: id('six') };
  const history = (a, b, c) => checkHistory([a, b, c], 4, anchor.hash, tip.hash);
  assert.throws(() => history({ ...anchor, hash: id('fork') }, middle, tip), /Anchor reorganized/);
  assert.throws(() => history(anchor, { ...middle, parentHash: id('fork') }, tip), /ancestry/);
  assert.throws(() => history(anchor, middle, { ...tip, hash: id('fork') }), /Tip reorganized/);
  const receipt = { transactionHash, blockNumber: anchor.number, blockHash: anchor.hash, transactionIndex: '0x0', status: '0x1' };
  for (const patch of [{ transactionHash: id('other') }, { blockNumber: '0x5' }, { transactionIndex: '0x1' }, { blockHash: id('fork') }]) {
    const changed = { ...receipt, ...patch };
    assert.throws(() => checkReceipt(anchor, changed, changed));
  }
  assert.throws(() => checkReceipt(anchor, receipt, null), /Receipt changed/);
  assert.throws(() => checkReceipt(anchor, receipt, { ...receipt, status: '0x0' }), /Receipt changed/);
});
