// Owned-Anvil experiment only. The ephemeral operator is NOT an installed trust root.
import assert from 'node:assert/strict';
import { generateKeyPairSync, randomUUID, sign, verify } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { Transaction } from 'ethers';
import { directGasPrice } from '../../scripts/sc10_case_execution.mjs';
import { SOURCE, sha256 } from '../../scripts/sc10_case_profile.mjs';
import { approve, remaining } from './sc10-academic-gates.mjs';
import { accounting, actors, confirmed, digest, header, transaction } from './sc10-academic-proof.mjs';
import { fundingFrameR2 } from './sc10-impact.mjs';

// Bind the running test installation, not a claimed operational helper revision.
export function inventory() {
  const files = ['../../package-lock.json', '../../scripts/sc10_clock_sample.py', './sc10-operator-clock.py'];
  for (const dir of ['../../scripts/', './']) {
    for (const name of readdirSync(new URL(dir, import.meta.url)).sort()) {
      if (name.endsWith('.mjs')) files.push(dir + name);
    }
  }
  return digest(files.map(file => [file, sha256(readFileSync(new URL(file, import.meta.url)))]));
}

export function syntheticSession(context, binding, segment) {
  const { profile, accounts, profileSha256, accountsSha256 } = context;
  assert.equal(profile.deploymentSource, SOURCE);
  assert.equal(binding.source, SOURCE);
  assert.equal(binding.caseId, profile.caseId);
  assert.equal(binding.chainId, profile.chainId);
  assert.equal(binding.genesis, profile.manifestTemplate.network.genesisHash);
  assert.equal(binding.config, digest(profile.manifestTemplate));
  assert.equal(binding.profileSha256, profileSha256);
  assert.equal(binding.accountsSha256, accountsSha256);
  assert.deepEqual(binding.addresses, profile.creates.map(c => c.address));
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  // Independent solc 0.8.37 / Foundry 1.8.5 e17 build, including metadata.
  assert.deepEqual(Object.fromEntries(Object.entries(profile.sourceBindings.artifacts).map(([k, a]) => [k, a.sha256])), {
    GOV: '0939fa6b4718d9a65ebd4bfbce7ef24e351e8f34ad4061647e1d54916ba9db87',
    BUD: '3206a32cb3b9c45bd34a3bb6d07f99adf0324bfaee38209f2a7d065382b8a06f',
    Treasury: '5db02f7586c88f478906e9f28b8d9f18c398b7d16ba2419d6525c03a3ee05685',
    Timelock: '7ab1952cfff5622abde02b0df708828a576835edbe8bd7f8e9f8eeb6b7b488c5',
    Governor: '4f736ebeb43a104c6d8d041aafeb2dfaf4497b7965aa7bcd9d04298229e0a4be',
  }, 'ARTIFACT_INVENTORY');
  const opened = performance.now();
  const session = Object.freeze({ id: randomUUID(), inventory: inventory(), deployment: digest(binding),
    ...(segment && { segment: Object.freeze({ ...segment }) }),
    operator: publicKey.export({ type: 'spki', format: 'der' }).toString('base64'),
    opened, expires: opened + profile.policy.ttlSeconds * 1000 });
  const issued = new Set();
  let closed = false;
  let prepared;
  function live(deadline, floor) {
    assert.ok(!closed, 'SESSION_CLOSED');
    remaining(performance.now(), Math.min(deadline, session.expires), floor);
  }
  function prepare(scope, index, op, wallet) {
    const { ledger, prefix, ...deployment } = scope;
    assert.equal(digest(deployment), session.deployment, 'DEPLOYMENT');
    assert.equal(inventory(), session.inventory, 'INVENTORY');
    assert.match(ledger, /^[a-f0-9]{64}$/);
    assert.equal(prefix, index);
    if (session.segment) {
      const { start, end, seal } = session.segment;
      assert.ok(index === start + issued.size && index < end, 'SESSION_SCOPE');
      if (index === start) assert.equal(ledger, seal, 'SESSION_SEAL');
    }
    assert.equal(op, index < 6 ? profile.funding[index] : profile.bootstrap[index - 6], 'PLAN');
    assert.equal(accounts[op.role], op.from, 'ROLE');
    assert.equal(wallet.address, op.from, 'SIGNER');
    assert.ok(!issued.has(index), 'ALREADY_APPROVED');
    live(session.expires, 20000);
    prepared = digest(scope);
  }
  function issue(scope, index, intent) {
    assert.equal(intent.session, session);
    assert.equal(digest(scope), prepared, 'UNPREPARED_SCOPE');
    assert.equal(scope.prefix, index);
    assert.ok(!issued.has(index), 'ALREADY_APPROVED');
    const intentSha256 = approve(context, scope, index, intent);
    live(intent.deadline, 20000);
    issued.add(index);
    const signature = sign(null, Buffer.from(intentSha256, 'hex'), privateKey).toString('base64');
    return { index, phase: 'APPROVED', intent, intentSha256, signature };
  }
  function check(entry, index, intent) {
    assert.ok(issued.has(index) && entry.index === index && entry.phase === 'APPROVED', 'APPROVAL');
    assert.equal(intent.session, session, 'SESSION');
    assert.equal(entry.intentSha256, digest(intent), 'INTENT');
    assert.equal(entry.intentSha256, digest(entry.intent), 'JOURNAL_INTENT');
    assert.ok(verify(null, Buffer.from(entry.intentSha256, 'hex'), publicKey, Buffer.from(entry.signature, 'base64')), 'OPERATOR');
  }
  return { session, prepare, issue, check, live, close() { closed = true; } };
}

export function signFloor(elapsed) {
  return Math.max(13000, 2 * elapsed + 3000);
}

// Never race a transport call. A late read or durable marker cannot submit.
export async function guardDispatch(env, reopen, intent, frame, signed, seal, started) {
  const { context, rpc, authority } = env;
  const { op, scope: { prefix: index }, deadline } = intent;
  const price = BigInt(intent.price);
  const cutoff = Math.min(started + 10000, deadline - 3000, authority.session.expires - 3000);
  const timeLeft = () => cutoff - performance.now();
  async function inspect() {
    async function fresh(method, params) {
      assert.ok(timeLeft() > 0, 'GUARD_DEADLINE');
      const value = await rpc(method, params);
      if (method === 'eth_getBlockByNumber' && params[0] === 'pending') {
        directGasPrice({ approvedTipWei: intent.tip }, 0n, BigInt(value.baseFeePerGas),
          BigInt(context.profile.policy.feeCapWei), price);
      }
      return value;
    }
    const disk = await reopen();
    assert.equal(disk.seal, seal, 'SIGNED_SEAL');
    const entries = disk.entries;
    assert.deepEqual(entries.at(-1), { index, phase: 'SIGNED', transactionHash: signed.hash }, 'SIGNED_TAIL');
    authority.check(entries.at(-2), index, intent);
    const decoded = Transaction.from(signed.raw);
    assert.equal(decoded.hash, signed.hash, 'SIGNED_HASH');
    assert.equal(decoded.from, op.from, 'SIGNED_SIGNER');
    assert.equal(decoded.unsignedHash, Transaction.from(transaction(op, price)).unsignedHash, 'SIGNED_PAYLOAD');
    const expected = accounting(context.profile, confirmed(disk));
    const roles = [op.role, op.recipientRole].filter(Boolean);
    const [chain, genesis, open] = await Promise.all([fresh('eth_chainId'), header(fresh, '0x0'),
      fundingFrameR2(fresh, context.profile, op, frame)]);
    assert.equal(chain, '0xaa36a7', 'CHAIN');
    assert.equal(genesis.hash, intent.scope.genesis, 'GENESIS');
    await Promise.all([actors(fresh, context.accounts, expected, roles, open.tip.number),
      actors(fresh, context.accounts, expected, roles, 'pending'), env.offer(fresh, price)]);
    // Write ahead of the last frame close: fsync delay must not separate
    // the final pending/hash/receipt checks from submission. A crash from
    // this point is ambiguous, even if the provider never observes the hash.
    if (env.record) {
      assert.ok(timeLeft() > 0, 'GUARD_DEADLINE');
      await env.record('DISPATCHING');
    }
    const [tx, receipt, chainClose] = await Promise.all([fresh('eth_getTransactionByHash', [signed.hash]),
      fresh('eth_getTransactionReceipt', [signed.hash]), fresh('eth_chainId'),
      fundingFrameR2(fresh, context.profile, op, open)]);
    assert.equal(chainClose, chain, 'CHAIN_DRIFT');
    assert.equal(tx, null, 'TAIL_TRANSACTION');
    assert.equal(receipt, null, 'TAIL_RECEIPT');
    assert.equal((await reopen()).seal, seal, 'SIGNED_SEAL');
  }
  assert.ok(timeLeft() > 0, 'GUARD_DEADLINE');
  let timer;
  try {
    await Promise.race([inspect(), new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('GUARD_DEADLINE')), Math.ceil(timeLeft()));
    })]);
    authority.live(deadline, 3000);
    assert.ok(timeLeft() > 0, 'GUARD_DEADLINE');
  } finally { clearTimeout(timer); }
}
