// Inactive: only the owned, manually mined node and public synthetic actors.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { PROFILE_TTL480 } from '../../scripts/sc10_authority_policy.mjs';
import { outputNew, readPublic } from '../../scripts/sc10_case_cli.mjs';
import { validateCaseProfile } from '../../scripts/sc10_case_profile.mjs';
import { readLogPages } from '../../scripts/sc10_log_pages.mjs';
import { prepareGate } from './sc10-academic-gates.mjs';
import { openLedger } from './sc10-academic-ledger.mjs';
import { anchor, audit, digest, header, reconcile } from './sc10-academic-proof.mjs';
import { createState } from './sc10-academic-state.mjs';
import { meter } from './sc10-academic-transport.mjs';
import { buildSyntheticCase, createOfflineCase, loadPinnedCaseSource, syntheticActors } from './sc10-case-fork.mjs';
import { createWitness, resumeWitness } from './sc10-e-recovery.mjs';
import { operatorAdmission } from './sc10-operator-admission.mjs';
import { operatorClock } from './sc10-operator-clock.mjs';
import { dispatch, sign } from './sc10-sequential-demo.mjs';
import { guardDispatch, inventory, signFloor, syntheticSession } from './sc10-sequential-guard.mjs';

function transport(node, admission) {
  const read = meter((method, params) => admission.read(node.rpc, method, params), { admission, waves: [] });
  return (method, params) => method === 'eth_getLogs' ? readLogPages(read, params) : read(method, params);
}

// No permission exists during display. A delayed answer can expire, but never
// consumes the fresh quote or changes the transaction the reviewer saw.
async function decide(node, env, reviewOnce, fence) {
  const { binding, context, plan, rpc, ledger, clock, admission, record, reopen } = env;
  const { profile } = context;
  const disk = await reopen();
  assert.ok(disk.entries.length < plan.length * 3, 'DEPLOYMENT_COMPLETE');
  const gate = prepareGate(env, disk);
  const { scope, op, index, offer } = gate;
  assert.equal(inventory(), binding.operatorInventory, 'INVENTORY');
  await gate.prime(rpc);
  await gate.observe(rpc);
  const price = await offer(rpc);
  const expiresAt = Math.floor(clock.check()) + profile.policy.ttlSeconds * 1000;
  const review = { scope, op, chain: profile.chainId, price: String(price), tip: 1,
    maximumWei: String(BigInt(op.valueWei) + BigInt(op.gasLimit) * price),
    create: op.createdRole ? profile.creates[index - 6].address : null,
    effect: op.id, expiresAt, challenge: randomUUID() };
  const point = { start: index, end: index + 1, seal: ledger.seal, deployment: digest(binding),
    plan: digest(plan), audit: env.audit, inventory: binding.operatorInventory, review: digest(review) };
  const grant = digest(point);
  const answer = await reviewOnce(structuredClone({ review, point, grant }));
  assert.equal(answer, `APPROVE_ONCE ${grant}`, 'REVIEW_REQUIRED');
  const valid = floor => {
    assert.ok(expiresAt - clock.check() > floor, 'AUTHORIZATION_EXPIRED');
  };
  valid(20000);
  const authority = syntheticSession(context, binding, { ...point, claim: review.challenge, grant });
  const wallet = env.wallets[op.role];
  try {
    authority.prepare(scope, index, op, wallet);
    // Catch up outside q, including all blocks that appeared during review.
    // This node mines only on dispatch: its time is NOT the host clock.
    await gate.prime(rpc);
    await admission.beforeQuote();
    valid(20000);
    const q = performance.now(), deadline = q + 60000;
    assert.equal(await offer(rpc), price, 'REVIEW_PRICE_CHANGED');
    const intent = { scope, op, session: authority.session, chain: review.chain, q, deadline,
      price: review.price, tip: review.tip, maximumWei: review.maximumWei, create: review.create, review };
    await admission.align(() => header(rpc, 'latest'), node.report.args.includes('--no-mining'));
    const approval = authority.issue(scope, index, intent);
    authority.live(deadline, 20000);
    valid(20000);
    const start = performance.now();
    const frame = await gate.observe(rpc, price);
    assert.equal(digest(review), point.review, 'REVIEW_CHANGED');
    assert.equal((await reopen()).seal, point.seal, 'STALE_PREFIX');
    valid(signFloor(performance.now() - start));
    authority.live(deadline, signFloor(performance.now() - start));
    admission.beforeSign(frame.tip, index < 6);
    // From the first durable write even an APPROVED-only tail is ambiguous.
    fence();
    await ledger.append(approval);
    await record('APPROVED');
    authority.check((await reopen()).entries.at(-1), index, intent);
    assert.equal(inventory(), point.inventory, 'INVENTORY');
    const floor = Math.max(20000, signFloor(performance.now() - start));
    valid(floor);
    authority.live(deadline, floor);
    admission.afterPersistence(frame.tip);
    const signed = await sign(wallet, op, price);
    await ledger.append({ index, phase: 'SIGNED', transactionHash: signed.hash });
    await record('SIGNED');
    const seal = ledger.seal;
    await dispatch(node, op, signed, async () => {
      await guardDispatch({ ...env, authority, offer }, reopen, intent, frame, signed, seal, signed.started);
      valid(3000);
      admission.beforeSend(frame.tip);
      authority.live(deadline, 3000);
      assert.ok(performance.now() - signed.started < 10000, 'GUARD_DEADLINE');
    });
  } finally { authority.close(); }
}

// Keep the owner alive across sessions. Reconstruct everything else from
// disk, the independent reviewer pin, pinned source and canonical chain.
async function session(node, clock, expectedPin) {
  clock.check();
  const root = node.directory, archive = `${root}.review`;
  const directory = join(root, 'sequential-ledger'), evidence = join(root, 'witness');
  const admission = await operatorAdmission({ directory: root, now: clock.now, sleep: clock.sleep });
  const rpc = transport(node, admission);
  const read = name => readPublic(join(root, name));
  let binding, context, source, wallets, ordinal = 0;
  if (expectedPin === undefined) {
    ({ context, source, wallets } = await buildSyntheticCase({ save: node.save, rpc: (method, params) =>
      method.startsWith('anvil_') ? node.rpc(method, params) : rpc(method, params) }, PROFILE_TTL480));
    const { profile } = context;
    binding = { mode: 'ONE_TX', operatorInventory: inventory(), chainId: profile.chainId,
      genesis: source.SEPOLIA.genesisHash, localGenesis: node.anchor.hash, caseId: profile.caseId,
      source: profile.deploymentSource, profileSha256: context.profileSha256, accountsSha256: context.accountsSha256,
      policy: 'OFFLINE_SEQUENTIAL_E_ONLY', config: digest(profile.manifestTemplate),
      addresses: profile.creates.map(c => c.address), start: anchor(await header(rpc, 'latest')) };
    await node.save('binding.json', binding);
    await mkdir(archive, { mode: 0o700 });
  } else {
    ordinal = (await readdir(archive)).length;
    assert.equal((await readPublic(join(archive, String(ordinal)))).toString(), expectedPin, 'REVIEWER_PIN');
    binding = JSON.parse(await read('binding.json'));
    assert.equal(binding.mode, 'ONE_TX');
    assert.equal(binding.operatorInventory, inventory(), 'INVENTORY');
    assert.equal(binding.localGenesis, node.anchor.hash);
    context = validateCaseProfile({ profileBytes: await read('synthetic-profile.json'),
      accountsBytes: await read('synthetic-accounts.json'), approvedProfileSha256: binding.profileSha256,
      approvedAccountsSha256: binding.accountsSha256 });
    source = await loadPinnedCaseSource();
    ({ wallets } = syntheticActors());
  }
  const { profile } = context;
  assert.equal(profile.manifestTemplate.confirmations, '2');
  const env = { binding, context, wallets, clock, admission, rpc, state: await createState(profile, source),
    plan: [...profile.funding, ...profile.bootstrap] };
  const witness = expectedPin === undefined ? await createWitness(evidence, binding)
    : await resumeWitness(evidence, { ...env, expectedPin });
  env.ledger = await openLedger(directory, binding, expectedPin === undefined ? null : witness.seal);
  env.reopen = () => openLedger(directory, binding, env.ledger.seal);
  env.record = async event => {
    const pin = await witness.record(env.ledger, event, undefined,
      ['START', 'CONFIRMED'].includes(event) ? env.audit : undefined);
    await outputNew(join(archive, String(++ordinal)), pin);
    env.pin = pin;
  };
  if (expectedPin === undefined) {
    env.audit = digest(await audit(env, env.ledger));
    await env.record('START');
  } else {
    env.pin = expectedPin;
    env.audit = witness.audit;
  }
  return env;
}

export async function openOperator({ newClock = operatorClock } = {}) {
  const clock = newClock();
  const node = await createOfflineCase();
  let env, busy = false, held = false, closed = false;
  try {
    assert.equal(node.report.endpoint, null);
    assert.equal(node.report.classification, 'OFFLINE_ANVIL_WITH_SEPOLIA_GENESIS_FIXTURE_NOT_TESTNET');
    env = await session(node, clock);
  } catch (error) { await node.close(); throw error; }
  const checkpoint = () => ({ pin: env.pin, seal: env.ledger.seal, audit: env.audit,
    confirmed: env.ledger.entries.length / 3 });
  function enter() {
    assert.ok(!busy && !closed, 'SESSION_UNAVAILABLE');
    assert.ok(!held, 'TRANSACTION_STATE_UNKNOWN');
    busy = true;
  }
  return Object.freeze({ directory: node.directory,
    checkpoint() {
      enter();
      busy = false;
      return checkpoint();
    },
    async restart(pin) {
      enter();
      try {
        assert.equal(pin, env.pin, 'REVIEWER_PIN');
        // A failed cold audit may already have spent account credit. Never
        // resume the old dispatcher after such a handoff.
        env.rpc = null;
        env = await session(node, newClock(), pin);
        return checkpoint();
      } finally { busy = false; }
    },
    async next(reviewOnce) {
      enter();
      try {
        assert.ok(env.rpc, 'RESTART_REQUIRED');
        env.clock.check();
        await decide(node, env, reviewOnce, () => { held = true; });
        await reconcile(env, env.ledger);
        env.ledger = await env.reopen();
        const proof = await audit(env, env.ledger, { warm: true });
        env.audit = digest(proof);
        await env.record('CONFIRMED');
        assert.equal(node.report.sends.length * 3, env.ledger.entries.length);
        assert.equal(node.report.remoteMutations, 0);
        held = false;
        return { ...checkpoint(), proof };
      } catch (cause) {
        if (held) throw new Error('TRANSACTION_STATE_UNKNOWN', { cause });
        if (!env.rpc) throw cause;
        env.admission.resetUnsigned();
        env.rpc = transport(node, env.admission);
        throw cause;
      } finally { busy = false; }
    },
    async close() {
      assert.ok(!busy, 'SESSION_BUSY');
      closed = true;
      await node.close();
    }
  });
}

export async function reviewTerminal(options) {
  assert.ok(process.stdin.isTTY && process.stdout.isTTY, 'INTERACTIVE_REVIEW_REQUIRED');
  const deployment = await openOperator(options);
  const tty = createInterface({ input: process.stdin, output: process.stdout });
  try {
    console.log('Owned Anvil only. No Sepolia authority.', deployment.directory);
    for (;;) {
      let result;
      try {
        result = await deployment.next(({ review, point, grant }) => {
          console.log(JSON.stringify({ review, point }, null, 2));
          return tty.question(`TV4: type APPROVE_ONCE ${grant} or stop: `);
        });
      } catch (error) {
        if (error.message.startsWith('REVIEW_REQUIRED')) break;
        if (!/^(AUTHORIZATION_EXPIRED|REVIEW_PRICE_CHANGED|RPC_SLOW|RPC_QUOTA|CLOCK_|UNSIGNED_|FRESH_QUOTA|ADMISSION_|SIGNED_PRICE_|GAS_HEADROOM_|FEE_CAP_|BLOCK_GAS_LIMIT_|DEADLINE)/.test(error.message))
          throw error;
        console.log(error.message, 'No signature. A new session and review are required.');
        if (await tty.question('RESTART / stop: ') !== 'RESTART') break;
        await deployment.restart(deployment.checkpoint().pin);
        continue;
      }
      const { confirmed, pin, seal } = result;
      console.log({ confirmed, pin, seal });
      if (confirmed === 23) break;
      const action = await tty.question('NEXT / RESTART (cold audit) / stop: ');
      if (action === 'RESTART') await deployment.restart(pin);
      else if (action !== 'NEXT') break;
    }
  } finally { tty.close(); await deployment.close(); }
}

if (import.meta.main) {
  try { await reviewTerminal(); }
  catch (error) {
    if (!error.code?.startsWith('CLOCK_')) throw error;
    console.error(`HOLD: ${error.code}. Verify Linux host sync before a new rehearsal.`);
    process.exitCode = 1;
  }
}
