import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { digest } from './helpers/sc10-academic-proof.mjs';
import { openLedger } from './helpers/sc10-academic-ledger.mjs';
import { operatorClock } from './helpers/sc10-operator-clock.mjs';
import { openOperator } from './helpers/sc10-operator.mjs';
import { createProfile } from './helpers/sc10-operator-profile.mjs';

// Only the host, human and quota sleeps are virtual. The node, estimation,
// guards, signatures, gas debits, K2, disk writes and cold audits are real.
test('one exact decision per owned Anvil transaction across review delays, expiry and restart', async t => {
  let ms = 0, seed = 20261222;
  const newClock = () => ({ ...operatorClock(() => ({ mono: 50000 + ms, boot: 60000 + ms,
    wall: Date.UTC(2026, 11, 22) + ms, bootId: '12345678-1234-4abc-8def-123456789abc',
    pid: process.pid, synced: true, captureMs: 0.008, resolutionMs: 0.001 })),
    sleep: async delay => { ms += delay; } });
  const trace = createProfile(() => ms);
  const deployment = await openOperator({ newClock, trace });
  t.after(() => deployment.close());
  await assert.rejects(deployment.demo(), /DEMO_PREFIX/);
  const load = async name => JSON.parse(await readFile(join(deployment.directory, name)));
  const binding = await load('binding.json');
  const profile = await load('synthetic-profile.json');
  const plan = [...profile.funding, ...profile.bootstrap];
  const delays = [5, 10, 15, 20, 22, 25, 30, 45, 60, 120];
  while (delays.length < 23) {
    seed = seed * 16807 % 2147483647;
    delays.push(1 + seed % 120);
  }
  const grants = new Set();
  let last, previousAnswer;
  for (const [index, seconds] of delays.entries()) {
    if (index === 1) {
      await assert.rejects(deployment.next(() => previousAnswer), /REVIEW_REQUIRED/);
      await assert.rejects(deployment.next(({ review, point }) => {
        review.price = String(BigInt(review.price) + 1n);
        return `APPROVE_ONCE ${digest({ ...point, review: digest(review) })}`;
      }), /REVIEW_REQUIRED/);
      await assert.rejects(deployment.next(({ grant }) => {
        ms += 480000;
        return `APPROVE_ONCE ${grant}`;
      }), /AUTHORIZATION_EXPIRED|CLOCK_EXPIRED/);
      await assert.rejects(deployment.restart('0'.repeat(64)), /REVIEWER_PIN/);
    }
    if ([1, 6, 12, 22].includes(index)) {
      ms += 720000;
      const { proof, ...checkpoint } = last;
      assert.deepEqual(await deployment.restart(last.pin), checkpoint);
    }
    last = await deployment.next(async ({ review, point, grant }) => {
      assert.deepEqual(review.op, plan[index]);
      assert.equal(review.scope.prefix, index);
      assert.equal(review.scope.ledger, point.seal);
      assert.equal(review.chain, binding.chainId);
      assert.equal(point.deployment, digest(binding));
      assert.equal(point.plan, digest(plan));
      assert.equal(point.inventory, binding.operatorInventory);
      assert.equal(point.review, digest(review));
      assert.equal(grant, digest(point));
      assert.ok(!grants.has(grant));
      grants.add(grant);
      if (last) {
        assert.equal(point.audit, last.audit);
        assert.equal(point.seal, last.seal);
      }
      if (!index) await assert.rejects(deployment.next(() => 'APPROVE_ONCE'), /SESSION_UNAVAILABLE/);
      ms += seconds * 1000;
      previousAnswer = `APPROVE_ONCE ${grant}`;
      return previousAnswer;
    });
    assert.equal(last.confirmed, index + 1);
    assert.equal(last.audit, digest(last.proof));
  }
  assert.equal(last.proof.confirmedPrefix, 17);
  assert.equal(last.proof.tokenState.seeded, true);
  assert.deepEqual(last.proof.tokenState.delegated, ['A', 'B', 'C', 'D']);
  assert.equal(last.proof.canSend, false);
  const disk = await openLedger(join(deployment.directory, 'sequential-ledger'), binding, last.seal);
  assert.equal(new Set(disk.entries.filter(r => r.phase === 'CONFIRMED').map(r => r.transactionHash)).size, 23);
  assert.deepEqual(disk.entries.filter(r => r.phase === 'APPROVED').map(r => r.intent.session.segment.grant), [...grants]);
  await assert.rejects(deployment.next(() => previousAnswer), /DEPLOYMENT_COMPLETE/);
  const report = trace.report();
  assert.ok(report.summary.peak10s <= 2550);
  await writeFile(join(deployment.directory, 'rpc.json'), JSON.stringify(report), { flag: 'wx' });
  const demo = await deployment.demo();
  assert.deepEqual(demo.proposals.map(p => [p.state, p.paid]), [['Executed', true], ['Defeated', false]]);
  assert.equal(demo.treasuryBUD, '9000');
  assert.equal(demo.recipientBUD, '1000');
  assert.equal(demo.transactions.length, 7);
  await assert.rejects(deployment.demo(), /DEMO_PREFIX/);
  t.diagnostic(JSON.stringify({ rpc: report.summary.rpc, cu: report.summary.cu, peak: report.summary.peak10s,
    wall: report.summary.wallMs, demo: demo.proposals.map(p => p.state), directory: deployment.directory }));
  await assert.rejects(deployment.restart(last.pin), /WITNESS_RESUME/);
  await assert.rejects(deployment.next(() => previousAnswer), /RESTART_REQUIRED/);
  t.diagnostic(JSON.stringify({ delays, confirmed: last.confirmed, directory: deployment.directory }));
});

test('owned Anvil: a real extra block before signing re-primes without a second approval or signature', async t => {
  let ms = 0, polls = 0, observations = 0, reviews = 0;
  const trace = createProfile(() => ms);
  const deployment = await openOperator({ trace,
    newClock: () => ({ now: () => ms, check: () => Date.UTC(2026, 11, 22) + ms,
      sleep: async delay => { ms += delay; } }),
    publish: phase => phase === 'align' ? ++polls % 2 === 0 : ++observations === 1 });
  t.after(() => deployment.close());
  const result = await deployment.next(({ grant }) => {
    reviews++;
    return `APPROVE_ONCE ${grant}`;
  });
  assert.equal(result.confirmed, 1);
  assert.equal(reviews, 1);
  assert.equal(observations, 2);
  const { stages } = trace.report();
  assert.equal(stages.quote.spans, 1);
  assert.equal(stages.approval.spans, 1);
  assert.equal(stages.readmission.spans, 1);
  assert.equal(stages.sign.spans, 1);
  assert.equal(stages.send.rpc, 1);
  assert.equal((await deployment.restart(result.pin)).confirmed, 1);
});
