import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { appendFile, copyFile, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { Transaction, ZeroHash } from 'ethers';
import { PROFILE_TTL480 } from '../scripts/sc10_authority_policy.mjs';
import { outputNew } from '../scripts/sc10_case_cli.mjs';
import { sha256 } from '../scripts/sc10_case_profile.mjs';
import { prepareGate } from './helpers/sc10-academic-gates.mjs';
import { openLedger } from './helpers/sc10-academic-ledger.mjs';
import { anchor, audit, digest, header, reconcile, transaction } from './helpers/sc10-academic-proof.mjs';
import { createState } from './helpers/sc10-academic-state.mjs';
import { buildSyntheticCase, createOfflineCase } from './helpers/sc10-case-fork.mjs';
import { createWitness, recover, resumeWitness } from './helpers/sc10-e-recovery.mjs';
import { guardDispatch, inventory, syntheticSession } from './helpers/sc10-sequential-guard.mjs';

function worker(mode, root) {
  const { PATH, SC10_OPTION_C_LOCAL, SC10_CASE_SOURCE_ROOT } = process.env;
  return fork(new URL('./sc10-e-recovery-worker.mjs', import.meta.url), [mode, root], {
    execArgv: [], env: { PATH, SC10_OPTION_C_LOCAL, SC10_CASE_SOURCE_ROOT }, timeout: 40000,
  });
}

async function restart(root, rpc) {
  const reader = worker('reader', root);
  let result;
  reader.on('message', async message => {
    if (message.result) { result = message.result; return; }
    const { id, method, params } = message;
    assert.match(method, /^eth_(?:get[A-Z]|chainId$|blockNumber$|call$)/);
    reader.send({ id, value: await rpc(method, params) });
  });
  assert.deepEqual(await once(reader, 'exit'), [0, null]);
  return result;
}

function check(result, reason, status = 'HOLD') {
  assert.equal(result.reason, reason);
  assert.equal(result.status, status);
  for (const flag of ['canSign', 'canSend', 'canResume']) assert.equal(result[flag], false);
}

async function snapshot(root) {
  const hashes = {};
  for (const dir of [join(root, 'sequential-ledger'), join(root, 'witness'), join(root, 'witness.pins'), `${root}.review`])
    for (const name of await readdir(dir)) hashes[join(dir, name)] = sha256(await readFile(join(dir, name)));
  return hashes;
}

// The child alone owns the ledger writer and signing key of the witness.
// Keep the owned Anvil transport in the parent so SIGKILL cannot orphan it.
async function crash(node, fixture, stop, target = 0) {
  const root = join(node.directory, stop);
  await mkdir(root, { mode: 0o700 });
  await mkdir(`${root}.review`, { mode: 0o700 });
  for (const file of ['synthetic-profile.json', 'synthetic-accounts.json'])
    await copyFile(join(node.directory, file), join(root, file));
  const { context, wallets, source } = fixture;
  const { profile } = context;
  const binding = { chainId: profile.chainId, genesis: source.SEPOLIA.genesisHash, localGenesis: node.anchor.hash,
    mode: 'ONE_TX', operatorInventory: inventory(),
    caseId: profile.caseId, source: profile.deploymentSource, profileSha256: context.profileSha256,
    accountsSha256: context.accountsSha256, policy: 'OFFLINE_SEQUENTIAL_E_ONLY', config: digest(profile.manifestTemplate),
    addresses: profile.creates.map(c => c.address), start: anchor(await header(node.rpc, 'latest')) };
  await node.save(`${stop}/binding.json`, binding);
  const state = await createState(profile, source);
  const writer = worker('writer', root);
  const exit = once(writer, 'exit');
  const env = { binding, context, state, plan: [...profile.funding, ...profile.bootstrap], rpc: node.rpc };
  let ordinal = 0, latestPin, priorAudit;
  async function reply(archive = true) {
    const [message] = await once(writer, 'message', { signal: AbortSignal.timeout(10000) });
    if (message.auditSeal) {
      const disk = await openLedger(ledgerDir, binding, message.auditSeal);
      priorAudit = digest(await audit(env, disk));
      writer.send({ proof: priorAudit });
      return reply();
    }
    if (message.pin && archive) {
      await outputNew(join(`${root}.review`, String(++ordinal)), message.pin);
      latestPin = message.pin;
    }
    return message;
  }
  const ledgerDir = join(root, 'sequential-ledger');
  const directory = join(root, 'witness');
  try {
    let { seal } = await reply();
    const reopen = () => openLedger(ledgerDir, binding, seal);
    const sample = () => ({ wall: Date.now(), mono: performance.now() });
    async function record(row, gap = false, timing) {
      writer.send({ row, gap, timing });
      const response = await reply(gap !== 'review');
      if (gap === 'review') assert.match(response.pin, /^[0-9a-f]{64}$/);
      else if (gap) assert.equal(response.gap, gap);
      else seal = response.seal;
    }
    for (let index = 0; index <= target; index++) {
      const gate = prepareGate(env, await reopen());
      const { scope, op, offer } = gate;
      const wallet = wallets[op.role];
      await gate.observe(node.rpc);
      const price = await offer(node.rpc), issuedAt = Date.now();
      const review = { scope, op, chain: profile.chainId, price: String(price), tip: 1,
        maximumWei: String(BigInt(op.valueWei) + BigInt(op.gasLimit) * price),
        create: op.createdRole ? profile.creates[index - 6].address : null,
        effect: op.id, issuedAt, expiresAt: issuedAt + 480000, challenge: randomUUID() };
      const point = { start: index, end: index + 1, seal, deployment: digest(binding), plan: digest(env.plan),
        audit: priorAudit, inventory: binding.operatorInventory, review: digest(review) };
      const claimedAt = Date.now();
      const authority = syntheticSession(context, binding, { ...point, claim: review.challenge, grant: digest(point) });
      env.authority = authority;
      authority.prepare(scope, index, op, wallet);
      const q = performance.now();
      assert.equal(await offer(node.rpc), price);
      const intent = { scope, op, session: authority.session, chain: profile.chainId, q, deadline: q + 60000,
        claimedAt, approvedAt: sample(),
        price: review.price, tip: 1, maximumWei: review.maximumWei, create: review.create, review };
      await record(authority.issue(scope, index, intent));
      if (stop === 'APPROVED') break;
      const observation = performance.now();
      const frame = await gate.observe(node.rpc, price);
      const signing = sample();
      const raw = await wallet.signTransaction(transaction(op, price));
      if (stop === 'UNJOURNALED_SIGNATURE') break;
      const hash = Transaction.from(raw).hash, started = performance.now();
      await record({ index, phase: 'SIGNED', transactionHash: hash }, stop === 'GAP' && 'ledger',
        { observation, signing, returned: started });
      let dispatchedAt;
      if (stop === 'GAP' || stop === 'SIGNED') break;
      if (stop === 'HEAD') await node.rpc('anvil_mine', ['0x1']);
      node.beginScenario(`${stop}:${op.id}`, async tx => {
        assert.equal(tx.hash, hash);
        await guardDispatch({ ...env, offer, record: async event => {
          assert.equal(event, 'DISPATCHING');
          if (stop === 'WITNESS_GAP' || stop === 'REVIEW_GAP') {
            await record(undefined, stop === 'WITNESS_GAP' ? 'witness' : 'review', sample());
            throw new Error('INTERRUPTED_MARKER');
          }
          await record(undefined, false, sample());
        } }, reopen, intent, frame, { raw, hash }, seal, started);
        if (stop === 'TIMEOUT') throw new Error('TIMEOUT');
        dispatchedAt = sample();
      });
      const send = node.rpc('eth_sendRawTransaction', [raw]);
      if (stop === 'WITNESS_GAP' || stop === 'REVIEW_GAP') {
        await assert.rejects(send, /INTERRUPTED_MARKER/);
        break;
      }
      if (stop === 'HEAD' || stop === 'TIMEOUT') {
        await assert.rejects(send, stop === 'HEAD' ? { code: 'CHECKPOINT_HEAD_CHANGED' } : /TIMEOUT/);
        break;
      }
      const ack = await send;
      if (index === target && stop === 'LOST_ACK') break; // no ACK delivered to writer
      authority.close();
      assert.equal(ack, hash);
      const { entries } = await reopen();
      await reconcile(env, { entries, seal, async append(row) {
        await record(row, false, dispatchedAt);
        entries.push(row);
      } });
    }
  } finally {
    writer.kill('SIGKILL');
    assert.deepEqual(await exit, [null, 'SIGKILL']);
  }
  const review = (rpc = node.rpc, expectedPin = latestPin) => recover(directory, { binding, context, state, rpc, expectedPin });
  await assert.rejects(resumeWitness(directory, { ...env, expectedPin: latestPin }));
  return { root, directory, ledgerDir, binding, review };
}

test('offline E: SIGKILL, independent pins, cold reads only; never reopen a claim', async t => {
  const node = await createOfflineCase();
  t.after(async () => { await node.close(); await rm(node.directory, { recursive: true, force: true }); });
  const fixture = await buildSyntheticCase(node, PROFILE_TTL480);
  const { deployer } = fixture.accounts;
  for (const [stop, reason] of [['APPROVED', 'APPROVED_ONLY'], ['UNJOURNALED_SIGNATURE', 'APPROVED_ONLY'],
    ['GAP', 'INTEGRITY'], ['SIGNED', 'PRE_TRANSPORT'], ['HEAD', 'PRE_TRANSPORT'],
    ['WITNESS_GAP', 'INTEGRITY'], ['REVIEW_GAP', 'INTEGRITY'], ['TIMEOUT', 'OUTCOME_UNKNOWN']]) {
    await t.test(stop, async () => {
      const { root, directory, ledgerDir, binding, review } = await crash(node, fixture, stop);
      const before = await snapshot(root);
      const result = await restart(root, node.rpc);
      check(result, reason);
      assert.deepEqual(await snapshot(root), before);
      if (reason === 'APPROVED_ONLY') {
        assert.equal(result.event, 'APPROVED');
        assert.equal(result.transactionHash, null);
      }
      assert.equal(node.report.sends.length, 0);
      if (stop === 'SIGNED') {
        check(await review((m, p) => m === 'eth_getTransactionByHash' ? { hash: p[0] } : node.rpc(m, p)),
          'TRANSPORT_CONFLICT');
        await assert.rejects(createWitness(directory, binding), { code: 'EEXIST' });
        check(await recover(directory, { binding, context: fixture.context, rpc: node.rpc }), 'INTEGRITY');
        check(await review(undefined, '0'.repeat(64)), 'INTEGRITY');
        const signed = join(ledgerDir, '02.json');
        await appendFile(signed, '\n');
        check(await review(), 'INTEGRITY');
        await rm(signed);
        check(await review(), 'INTEGRITY');
      }
      if (stop === 'TIMEOUT') {
        const inject = (method, value) => review((m, p) => m === method ? value(p) : node.rpc(m, p));
        check(await inject('eth_getTransactionByHash', ([hash]) => ({ hash })), 'HASH_ONLY');
        // Project an unresolved mempool observation across more than one
        // 16-block audit window, then let the provider forget it entirely.
        const pending = (method, params) => {
          if (method === 'eth_getTransactionByHash' && params[0] === result.transactionHash)
            return { hash: params[0], blockHash: null, blockNumber: null, transactionIndex: null };
          if (method === 'eth_getTransactionCount' && params[0] === deployer && params[1] === 'pending') return '0x1';
          return node.rpc(method, params);
        };
        check(await review(pending), 'HASH_ONLY');
        await node.rpc('anvil_mine', ['0x12']);
        const delayed = await restart(root, pending);
        check(delayed, 'HASH_ONLY');
        assert.equal(delayed.pin, result.pin);
        assert.deepEqual(await restart(root, node.rpc), result);
        assert.deepEqual(await snapshot(root), before);
        assert.equal(node.report.sends.length, 0);
        check(await review((m, p) => m === 'eth_getTransactionCount' && p[0] === deployer && p[1] === 'pending'
          ? '0x1' : node.rpc(m, p)), 'NONCE_DRIFT');
        check(await inject('eth_getTransactionReceipt', () => { throw new Error('provider timeout'); }), 'UNRESOLVED');
        // SIGNED and DISPATCHING share one ledger seal. Deleting just the
        // latter must not turn an ambiguous attempt into PRE_TRANSPORT.
        await rm(join(directory, '03.json'));
        check(await review(), 'INTEGRITY');
        await rm(join(`${directory}.pins`, '03.json'));
        check(await review(undefined, result.pin), 'INTEGRITY');
      }
    });
  }

  await t.test('F1–F6 prefix + lost B1 ACK: full replay and read-only K2, drift and rollback', async () => {
    const { root, directory, review } = await crash(node, fixture, 'LOST_ACK', 6);
    const before = await snapshot(root);
    await node.rpc('anvil_mine', ['0x12']); // restart beyond the 16-block delta limit
    const result = await restart(root, node.rpc);
    check(result, 'OBSERVED_K2', 'REVIEW_ONLY');
    assert.equal(result.confirmed, 6);
    assert.equal(result.event, 'DISPATCHING');
    const hash = node.report.sends.at(-1).hash;
    assert.equal(result.transactionHash, hash);
    const receipt = await node.rpc('eth_getTransactionReceipt', [hash]);
    check(await review((m, p) => m === 'eth_getTransactionByHash' && p[0] === hash
      ? null : node.rpc(m, p)), 'MISSING_TRANSACTION');
    check(await review((m, p) => m === 'eth_getTransactionReceipt' && p[0] === hash
      ? { ...receipt, status: '0x0', logs: [], contractAddress: null } : node.rpc(m, p)), 'REVERTED');
    check(await review(async (m, p) => {
      const value = await node.rpc(m, p);
      return m === 'eth_getTransactionByHash' && p[0] === hash ? { ...value, blockHash: ZeroHash } : value;
    }), 'REORG');
    check(await review((m, p) => m === 'eth_getBlockByNumber' && p[0] === 'latest'
      ? header(node.rpc, receipt.blockNumber) : node.rpc(m, p)), 'RECEIPT_PRE_K2');
    check(await review(async (m, p) => {
      const value = await node.rpc(m, p);
      return m === 'eth_getBlockByNumber' && p[0] === receipt.blockNumber ? { ...value, hash: ZeroHash } : value;
    }), 'REORG');
    check(await review((m, p) => m === 'eth_getTransactionReceipt' && p[0] === node.report.sends[0].hash
      ? null : node.rpc(m, p)), 'UNRESOLVED');
    assert.deepEqual(await snapshot(root), before);
    assert.equal(node.report.sends.length, 7);
    assert.equal(node.report.remoteMutations, 0);
    const dispatch = join(directory, '27.json');
    const forged = JSON.parse(await readFile(dispatch));
    forged.signature = Buffer.alloc(64).toString('base64');
    const bytes = JSON.stringify(forged) + '\n';
    await writeFile(dispatch, bytes);
    await writeFile(join(`${directory}.pins`, '27.json'), sha256(bytes));
    check(await review(undefined, sha256(bytes)), 'INTEGRITY');
  });
});
