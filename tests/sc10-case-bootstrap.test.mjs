import test from 'node:test';
import assert from 'node:assert/strict';
import { ZeroAddress, ZeroHash, id, toQuantity } from 'ethers';
import { auditCaseBootstrapPrefix } from '../scripts/sc10_case_bootstrap.mjs';
import { fixture, base, accounts, artifacts, keys, voters, interfaces, lower } from './helpers/sc10-bootstrap-synthetic.mjs';

async function blocked(f, pattern) {
  await assert.rejects(auditCaseBootstrapPrefix(f), error => error.code === 'BOOTSTRAP_AUDIT_BLOCKED'
    && error.failureEvidence.status === 'BLOCKED' && !error.failureEvidence.canSign
    && (!pattern || pattern.test(error.failureEvidence.reason)), pattern?.source);
}
const wrap = (f, alter) => { const rpc = f.rpc; f.rpc = async (method, params = []) => alter(method, params, await rpc(method, params)); };

for (let prefix = 0; prefix <= 17; prefix++) {
  test(`prefix ${prefix} proves only its source stage, never suffix authority`, async () => {
    const f = fixture(prefix), proof = await auditCaseBootstrapPrefix(f);
    assert.equal(proof.status, 'NOT_AUTHORIZED');
    assert.equal(proof.confirmedPrefix, prefix);
    assert.equal(proof.remaining.length, 17 - prefix);
    assert.equal(proof.createIdentities.filter(item => item.actual !== null).length, Math.min(prefix, 5));
    assert.deepEqual(proof.tokenState.delegated, voters.slice(0, Math.max(0, Math.min(prefix - 12, 4))));
    assert.equal(proof.tokenState.seeded, prefix === 17);
    assert.ok(Object.isFrozen(proof) && Object.isFrozen(proof.remaining));
    assert.equal(proof.canSign || proof.canSend || proof.canResume, false);
    assert.equal(proof.sourceAudits.length, prefix < 10 ? 0 : prefix < 12 ? 1 : 2);
    if (prefix >= 10) assert.equal(proof.sourceAudits[0].stage, 'bootstrap');
    if (prefix >= 12) assert.equal(proof.sourceAudits[1].stage, 'final');
    assert.ok(f.calls.every(([method]) => method.startsWith('eth_get') || ['eth_call', 'eth_chainId', 'eth_blockNumber'].includes(method)));
  });
}

test('e17 reads each role matrix afresh even after adapter observation at the same height', async () => {
  const f = fixture(10), iface = interfaces.Treasury;
  const [,, treasury,, governor] = f.context.profile.creates;
  const query = iface.encodeFunctionData('hasRole', [ZeroHash, governor.address]);
  const heights = new Map();
  wrap(f, (method, params, result) => {
    if (method !== 'eth_call' || lower(params[0].to) !== lower(treasury.address) || params[0].data !== query) return result;
    const height = params[1], occurrence = (heights.get(height) ?? 0) + 1;
    heights.set(height, occurrence);
    // The late tip observation contradicts the adapter and confirmed e17 pass.
    if (occurrence === 2 && height === toQuantity(39)) return iface.encodeFunctionResult('hasRole', [true]);
    return result;
  });
  await blocked(f, /hasRole mismatch/);
  assert.deepEqual([...heights.values()], [2, 2]);
});

test('the second actor pass rejects a late ownership change even when other actors finish first', async () => {
  const f = fixture(0);
  let passes = 0;
  wrap(f, async (method, params, result) => {
    if (method === 'eth_getCode' && params[0] === accounts.A && params[1] === 'pending') {
      await new Promise(resolve => setImmediate(resolve));
      if (++passes === 2) return '0x6000';
    }
    return result;
  });
  await blocked(f, /actor acquired code/);
  assert.equal(passes, 2);
});

test('all constructor and subsequent call data are checked even at prefix zero', async () => {
  for (const index of [0, 1, 2, 3, 4, 5, 10, 16]) {
    const f = fixture(0);
    f.context.profile.bootstrap[index].data += '00';
    await blocked(f, /source\/arguments|call data/i);
  }
});

test('wrong predicted or actual CREATE identities and signed deployment input fail closed', async () => {
  const predicted = fixture(0); predicted.context.profile.creates[0].address = accounts.outsider;
  await blocked(predicted, /predicted CREATE/);
  const actual = fixture(1); actual.activeReceipts[0].contractAddress = accounts.outsider;
  actual.journal.records[0].receipt.contractAddress = accounts.outsider;
  await blocked(actual, /actual CREATE/);
  const signed = fixture(1); signed.transactions[signed.journal.records[0].transactionHash].input += '00';
  await blocked(signed, /Signed calldata/);
});

test('unexpected code, runtime edits, internal links, and actor nonce/code drift block', async () => {
  for (const kind of ['early-code', 'runtime', 'link', 'nonce', 'actor-code', 'pending-code']) {
    const f = fixture(kind === 'early-code' ? 0 : 5);
    wrap(f, (method, params, result) => {
      if (method === 'eth_getCode' && lower(params[0]) === lower(f.context.profile.creates[kind === 'pending-code' ? 4 : 0].address)) {
        if (kind === 'early-code') return '0x6000';
        if (kind === 'runtime') return `0x00${result.slice(4)}`;
        if (kind === 'pending-code' && params[1] === 'pending') return '0x6000';
      }
      if (kind === 'nonce' && method === 'eth_getTransactionCount' && params[1] === 'pending') return toQuantity(BigInt(result) + 1n);
      if (kind === 'actor-code' && method === 'eth_getCode' && lower(params[0]) === lower(accounts.recipient)) return '0x6000';
      if (kind === 'link' && method === 'eth_call' && lower(params[0].to) === lower(f.context.profile.creates[2].address)
        && interfaces.Treasury.parseTransaction({ data: params[0].data }).name === 'budgetToken') return interfaces.Treasury.encodeFunctionResult('budgetToken', [accounts.outsider]);
      return result;
    });
    await blocked(f, /unexpected code|runtime identity|internal link|nonce drift|acquired code|pending code/);
  }
});

test('immutable normalization does not mask a changed linked-contract getter', async () => {
  const f = fixture(3), treasury = f.context.profile.creates[2].address;
  wrap(f, (method, params, result) => {
    if (method === 'eth_getCode' && lower(params[0]) === lower(treasury)) {
      const bytes = Buffer.from(result.slice(2), 'hex');
      for (const ranges of Object.values(artifacts.Treasury.deployedBytecode.immutableReferences)) for (const range of ranges) bytes.fill(0xaa, range.start, range.start + range.length);
      return `0x${bytes.toString('hex')}`;
    }
    return result;
  });
  assert.equal((await auditCaseBootstrapPrefix(f)).confirmedPrefix, 3);
  wrap(f, (method, params, result) => method === 'eth_call' && lower(params[0].to) === lower(treasury)
    && interfaces.Treasury.parseTransaction({ data: params[0].data }).name === 'budgetToken'
    ? interfaces.Treasury.encodeFunctionResult('budgetToken', [accounts.outsider]) : result);
  await blocked(f, /internal link/);
});

test('extra grant, premature renounce, missing grant and filtered-history omission block', async () => {
  for (const kind of ['extra-grant', 'renounce', 'missing-grant', 'log-omission']) {
    const f = fixture(10);
    if (kind === 'log-omission') wrap(f, (method, params, result) => method === 'eth_getLogs' ? [] : result);
    else {
      const receipt = f.activeReceipts[6];
      if (kind === 'missing-grant') receipt.logs = [];
      else {
        const encoded = interfaces.Treasury.encodeEventLog(interfaces.Treasury.getEvent(kind === 'renounce' ? 'RoleRevoked' : 'RoleGranted'),
          [ZeroHash, kind === 'renounce' ? accounts.deployer : accounts.outsider, accounts.deployer]);
        receipt.logs.push({ ...receipt.logs[0], ...encoded, logIndex: '0x1' });
      }
      f.journal.records[6].receipt = structuredClone(receipt);
    }
    await blocked(f, /grant\/renounce|Role history|holder|history/);
  }
});

test('receipt, signature, canonical membership, journal gaps and confirmation drift block', async () => {
  for (const kind of ['receipt-drift', 'signature', 'membership', 'gap', 'not-k2', 'wrong-block']) {
    const f = fixture(2);
    if (kind === 'receipt-drift') f.journal.records[0].receipt.gasUsed = '0x10001';
    if (kind === 'signature') f.transactions[f.journal.records[0].transactionHash].r = id('bad-signature');
    if (kind === 'gap') f.journal.records[0].operationId = 'not-the-first-operation';
    if (kind === 'not-k2') wrap(f, (method, params, result) => method === 'eth_blockNumber' ? '0xd' : result);
    if (kind === 'membership') wrap(f, (method, params, result) => method === 'eth_getBlockByNumber' && params[0] === '0xa' ? { ...result, transactions: [id('not-the-signed-transaction')] } : result);
    if (kind === 'wrong-block') f.transactions[f.journal.records[0].transactionHash].blockHash = id('wrong-block');
    await blocked(f);
  }
});

test('delegation/seed current state and complete transfer history are stage exact', async () => {
  for (const [prefix, kind] of [[12, 'delegation'], [16, 'seed'], [17, 'seed'], [5, 'transfer-history']]) {
    const f = fixture(prefix);
    wrap(f, (method, params, result) => {
      if (method !== 'eth_call') return result;
      const key = keys.find(key => lower(f.context.profile.manifestTemplate.contracts[key].address) === lower(params[0].to));
      const parsed = interfaces[key].parseTransaction({ data: params[0].data });
      if (kind === 'delegation' && parsed.name === 'delegates') return interfaces[key].encodeFunctionResult(parsed.fragment, [accounts.A]);
      if (kind === 'seed' && key === 'BUD' && parsed.name === 'balanceOf') return interfaces[key].encodeFunctionResult(parsed.fragment, [42n]);
      return result;
    });
    if (kind === 'transfer-history') {
      f.activeReceipts[0].logs[0].data = interfaces.GOV.encodeEventLog(interfaces.GOV.getEvent('Transfer'), [ZeroAddress, accounts.A, 1n]).data;
      f.journal.records[0].receipt = structuredClone(f.activeReceipts[0]);
    }
    await blocked(f, /Delegation stage|seed stage|transfer history/);
  }
});

test('a missing K=2 source bootstrap boundary before renounce is not a skipped successful gate', async () => {
  const f = fixture(11);
  // Shift the fifth grant to immediately before the renounce, preserving its identity elsewhere.
  const receipt = f.activeReceipts[9], oldHash = receipt.transactionHash;
  receipt.blockNumber = '0x27'; receipt.blockHash = id('block-39');
  for (const log of receipt.logs) { log.blockNumber = receipt.blockNumber; log.blockHash = receipt.blockHash; }
  Object.assign(f.transactions[oldHash], { blockNumber: receipt.blockNumber, blockHash: receipt.blockHash });
  f.journal.records[9].receipt = structuredClone(receipt);
  await blocked(f, /bootstrap audit boundary/);
});

test('reobserved receipts and canonical anchors fail closed on a reorg mid-audit', async () => {
  for (const kind of ['receipt', 'anchor']) {
    const f = fixture(3), counts = new Map();
    wrap(f, (method, params, result) => {
      const key = `${method}:${params[0]}`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
      if (kind === 'receipt' && method === 'eth_getTransactionReceipt' && params[0] === f.activeReceipts[0].transactionHash && counts.get(key) >= 3)
        return { ...result, blockHash: id('reorg') };
      if (kind === 'anchor' && method === 'eth_getBlockByNumber' && params[0] === '0x10' && counts.get(key) >= 3)
        return { ...result, hash: id('reorg') };
      return result;
    });
    await blocked(f, /changed|reorganiz|Noncanonical/);
  }
});

test('source/artifact/config approval mismatch is blocked, never an audit skip', async () => {
  for (const kind of ['source', 'artifact', 'config', 'root']) {
    const f = fixture(0);
    if (kind === 'source') f.context.profile.manifestTemplate.sourceCommit = '0'.repeat(40);
    if (kind === 'artifact') f.context.profile.manifestTemplate.provenance.artifacts.GOV.sha256 = '0'.repeat(64);
    if (kind === 'config') f.context.profile.manifestTemplate.config.minDelay = '0';
    if (kind === 'root') f.root = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
    await blocked(f);
  }
});

test('durable signed pre-send tail cannot become a reviewable remaining-operation proposal', async () => {
  const f = fixture(0), tail = structuredClone(base.records[0]);
  tail.status = 'SIGNED'; delete tail.receipt; f.journal.records.push(tail);
  const proof = await auditCaseBootstrapPrefix(f);
  assert.equal(proof.signedTail, true);
  assert.equal(proof.remainingProposalBlocked, true);
  assert.deepEqual(proof.remaining, []);
  assert.equal(proof.canSign || proof.canSend || proof.canResume, false);
  wrap(f, (method, params, result) => method === 'eth_getTransactionByHash' && params[0] === tail.transactionHash ? base.transactions[tail.transactionHash] : result);
  await blocked(f, /tail is present/);
});

test('creation-time quorum uses the initialized historical checkpoint, never a permissive zero fallback', async () => {
  const initial = fixture(5);
  const proof = await auditCaseBootstrapPrefix(initial);
  assert.equal(proof.confirmedPrefix, 5);
  const later = fixture(6);
  wrap(later, (method, params, result) => method === 'eth_call' && lower(params[0].to) === lower(later.context.profile.creates[4].address)
    && interfaces.Governor.parseTransaction({ data: params[0].data }).name === 'quorum'
    ? interfaces.Governor.encodeFunctionResult('quorum', [0]) : result);
  await blocked(later, /historical quorum/);
});
