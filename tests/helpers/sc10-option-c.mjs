// Synthetic loopback only. Prepared acceptance opts into NTS, never upstream RPC or live grants.
import assert from 'node:assert/strict';
import { execFileSync, fork as spawnChild } from 'node:child_process';
import { once } from 'node:events';
import { openBootstrap } from '../../scripts/sc10_checkpoint.mjs';
import { bounded } from '../../scripts/sc10_bootstrap_schedule.mjs';
import { measureGrant } from './sc10-grant-meter.mjs';
import { orderFormat } from '../../scripts/sc10_transaction_permit.mjs';
import { generateKeyPairSync, randomInt, sign } from 'node:crypto';
import { createInterface } from 'node:readline/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { syncBuiltinESMExports } from 'node:module';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import { detachedReject, preparePipeLoad, routeDelay } from './sc10-route-sample.mjs';
import { operatorAdapter } from '../../scripts/sc10_tx_operator.mjs';
import { reviewPacket } from '../../scripts/sc10_tx_packet.mjs';
import { fundingFrame, fundingFrameR2 } from './sc10-impact.mjs';
import { runDemo } from './sc10-option-c-demo.mjs';
import { appendFile, cp, readFile, realpath, statfs, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { Wallet, ZeroHash, encryptKeystoreJson } from 'ethers';
import { readCasePrivateFile } from '../../scripts/sc10_case_signers.mjs';
import { PROFILE_TTL480 } from '../../scripts/sc10_authority_policy.mjs';
import { sha256 } from '../../scripts/sc10_case_profile.mjs';
import { outputNew } from '../../scripts/sc10_case_cli.mjs';
import { buildDeploymentPlan } from '../../scripts/sc10_deployment_coordinator.mjs';
import { copyFundingCampaignEvidenceBytes } from '../../scripts/sc10_case_execution.mjs';
import { exportBootstrapManifest } from '../../scripts/sc10_manifest_export.mjs';
import { readVerifiedManifestBundle } from '../../indexer/be06/bundle.ts';
import { createOfflineCase, buildSyntheticCase, SOURCE_ROOT } from './sc10-case-fork.mjs';
import { fundingCampaign, encode, noAuthority } from './sc10-funding-continuation-fork.mjs';

// Synthetic wire pin, not the operational helper. Cold intake independently recomputes it.
import { rehearsalPin } from './sc10-option-c-pin.mjs';
const helperSha = await rehearsalPin();
const applicationReleaseSource = '3a6ffc8e653d160de042afb6d541899a9dfe2e48';

async function coldProcess(fork, options, approved) {
  const { approvedProfileSha256, approvedAccountsSha256, approvedFundingJournalSha256, approvedHistorySha256, campaignId } = options;
  const pins = { approvedProfileSha256, approvedAccountsSha256, approvedFundingJournalSha256, approvedHistorySha256, campaignId, helperSha, r2 };
  const start = performance.now();
  const child = spawnChild(new URL('./sc10-checkpoint-cold.mjs', import.meta.url), [], { execArgv: [], env: { PATH: process.env.PATH } });
  const exit = once(child, 'exit');
  try {
    child.send({ directory: fork.directory, url: fork.report.firewallEndpoint, pins, approved, root: SOURCE_ROOT });
    const [message] = await Promise.race([once(child, 'message'), exit.then(() => { throw new Error('Cold verifier exited without proof'); })]);
    if (!approved) {
      // Simulate an independent reviewer retaining the committed digest outside the journal directory.
      await outputNew(join(fork.directory, 'reviewer-pin'), Buffer.from(message.result.seal));
      child.kill('SIGKILL');
    }
    assert.deepEqual(await exit, approved ? [0, null] : [null, 'SIGKILL']);
    return { ...message, wallMs: performance.now() - start };
  } finally { if (child.exitCode === null && !child.signalCode) child.kill('SIGKILL'); }
}

// A synthetic operator, not a default decision in the engine. The inventory
// closes independently; advance past each permit during receipt observation.
const permits = process.env.SC10_OPTION_C_PERMITS === '1';
const r2 = permits && process.env.SC10_OPTION_C_R2 === '1';
function prepareSegment(segment, operator) {
  if (!permits) return segment;
  const { options } = segment;
  const { maxAgeSeconds, deadlineAdmission, remainingPathBudget, ...order } = JSON.parse(segment.authorityBytes);
  order.format = orderFormat;
  order.review = operator.review;
  const start = Date.parse(order.createdAt);
  order.expiresAt = new Date(start + 1_000_000).toISOString();
  const bytes = encode(order);
  let elapsed = 0;
  const { clock, rpc } = options;
  Object.assign(options, { authorityBytes: bytes, approvedAuthoritySha256: sha256(bytes), schedule: bounded,
    pendingFrame: options.store.r2 ? fundingFrameR2 : fundingFrame, clock: () => clock() + elapsed,
    approvedReviewSha256: operator.approvedReviewSha256,
    decide: input => {
      assert.equal(input.transaction.status, 'AWAITING_SIGNER');
      assert.equal(segment.stats.sends, segment.stats.signs);
      return operator.decide(input);
    },
    rpc: async (method, params) => {
      const result = await rpc(method, params);
      if (method === 'eth_sendRawTransaction' && !options.preparedClock) elapsed += 250_000;
      return result;
    } });
  segment.authorityBytes = bytes;
  return segment;
}

// Cast 1.8.5 uses eth-keystore 0.5.0: log2(N)=13, r=8, p=1, dklen=32.
// Encrypt only the public fixture role, never a supplied path, password or wallet.
const scrypt = { N: 8192, r: 8, p: 1 };
const readDelayMs = routeDelay(process.env.SC10_TEST_READ_DELAY_MS);
async function testKey(fixture, directory, stage, prefix) {
  const { role, from } = fixture.profile[stage.toLowerCase()][prefix];
  const wallet = fixture.wallets[role];
  assert.equal(wallet.address, from);
  const password = 'SC10_PUBLIC_SYNTHETIC_ONLY';
  const path = join(directory, 'synthetic-target.json');
  const store = await encryptKeystoreJson({ address: from, privateKey: wallet.privateKey }, password, { scrypt });
  const { n, r, p, dklen } = JSON.parse(store).Crypto.kdfparams;
  assert.deepEqual({ N: n, r, p, dklen }, { ...scrypt, dklen: 32 });
  await writeFile(path, store, { mode: 0o600, flag: 'wx' });
  if (readDelayMs) return preparePipeLoad(directory, stage, role, from, path);
  return async () => {
    const loaded = await Wallet.fromEncryptedJson((await readCasePrivateFile(path)).toString(), password);
    assert.equal(loaded.address, from);
    // The existing fixture signer looks this up by address at the actual sign gate.
    fixture.wallets[role] = loaded;
  };
}

// Measure real sync() calls within each store operation, not a surrogate write.
// Only scratch handles are instrumented; restore the builtin even on a failed gate.
async function meterPersistence(directory, run) {
  const open = fs.promises.open;
  let active;
  fs.promises.open = async (...args) => {
    const handle = await open(...args);
    const entry = active;
    if (entry && typeof args[0] === 'string' && args[0].startsWith(directory + '/')) {
      const sync = handle.sync.bind(handle);
      handle.sync = async () => {
        const start = performance.now();
        await sync();
        entry.syncMs.push(performance.now() - start);
      };
    }
    return handle;
  };
  syncBuiltinESMExports();
  try {
    return await run(async (entry, write) => {
      assert.equal(active, undefined);
      active = entry;
      const start = performance.now();
      try { return await write(); }
      finally { entry.ms = performance.now() - start; active = undefined; }
    });
  } finally {
    fs.promises.open = open;
    syncBuiltinESMExports();
  }
}

// A fresh REJECT token can never be a Direct decision, signature or password.
// Time the response alone, independently of the synthetic operator and KDF.
async function rejectChallenge(screen, timeoutMs) {
  const terminal = createInterface({ input: process.stdin, output: process.stderr, terminal: true, historySize: 0 });
  try {
    const token = `REJECT-${randomInt(100000, 1000000)}`;
    process.stderr.write(`\nSYNTHETIC ONLY / NO SEND\n${screen}\n`);
    const start = performance.now();
    const answer = await terminal.question(`Nhập ${token} rồi Enter (không nhập mật khẩu): `,
      { signal: AbortSignal.timeout(timeoutMs) });
    assert.ok(answer === token, 'INVALID_TEST_RESPONSE');
    return performance.now() - start;
  } finally { terminal.close(); }
}

async function preparedDryRun(segment, prefix, { fixture, directory, human, t }) {
  const { createPreparedClock } = await import('../../scripts/sc10_prepared_clock.mjs');
  const { options, stats } = segment;
  const { rpc, loadSigner, decide, store } = options;
  const order = JSON.parse(segment.authorityBytes);
  const { stage, review } = order;
  const prior = prefix - segment.fromPrefix;
  assert.equal(prior, 1);
  const target = () => stats.sends === prior;
  const unlock = await testKey(fixture, directory, stage, prefix);
  const gates = {}, writes = [];
  const result = { prefix, mode: readDelayMs ? 'DETACHED_REJECT_FD4' : human ? 'INVALID_TTY_CHALLENGE' : 'AUTOMATED_REHEARSAL_NOT_HUMAN',
    operatorReactionMs: null, scrypt, readDelayMs, gates, writes, blocked: 0 };
  const { quoteMs, loadMs, signMs, dispatchMs } = review;
  result.review = { quoteMs, loadMs, signMs, dispatchMs };
  let gate, opened, inflight = 0, q, quotedAt, screen, signedHash, k2;
  const since = start => performance.now() - start;
  function begin(name) {
    assert.equal(inflight, 0);
    assert.ok(!gates[name], 'No duplicate quote or gate');
    gate = gates[name] = { rpc: 0, waves: 0, estimateMs: [] };
    opened = performance.now();
  }
  function end() {
    assert.equal(inflight, 0);
    gate.ms = since(opened);
  }
  const clock = createPreparedClock({ binary: process.env.SC10_TEST_CHRONYD,
    onMargin({ phase, remainingMs, floorMs }) {
      if (q === undefined || result.blocked) return;
      gate.margin = { phase, remainingMs, floorMs, marginMs: remainingMs - floorMs };
    } });
  options.preparedClock = clock;
  options.prepareScreen = async input => {
    if (!target()) return;
    assert.ok(k2 && !screen);
    assert.equal(input.chainId, '11155111');
    assert.equal(input.caseId, order.caseId);
    assert.equal(input.stage, stage);
    assert.equal(input.prefix, prefix);
    assert.equal(input.claimSha256, segment.journal.claimSha256);
    const { from, to, nonce, data, valueWei, gasLimit, id } = input.operation;
    screen = { chainId: input.chainId, caseId: input.caseId, claimSha256: input.claimSha256, stage, prefix,
      operationId: id, unsigned: { from, to, nonce, data, valueWei, gasLimit },
      feeCapWei: order.feeCapWei, totalBudgetWei: order.totalBudgetWei, sessionClose: order.expiresAt };
    const preview = JSON.stringify(screen);
    if (human) process.stderr.write(`\nSYNTHETIC PREVIEW / NO SEND\n${preview}\n`);
  };
  options.onQuoteStart = timestamp => {
    if (!target()) return;
    assert.ok(screen && q === undefined);
    end();
    q = performance.now();
    quotedAt = timestamp;
    result.k2ToQuoteMs = q - k2;
    const { mode, acquisitionMs, intervals } = clock.evidence();
    const observed = Number(process.hrtime.bigint()) / 1e6;
    result.acquisitionMs = acquisitionMs;
    result.clock = { mode, intervals: intervals.map(({ host, lowMs, highMs, samples, lastMs }) =>
      ({ host, lowMs, highMs, samples: samples.length, lastAgeAtQuoteCallbackMs: observed - lastMs })) };
    begin('quote');
  };
  options.rpc = async (method, params) => {
    if (!target()) return rpc(method, params);
    if (method === 'eth_sendRawTransaction') {
      result.blocked++;
      result.stopAtMs = since(q);
      end();
      throw new Error('DRY_RUN_NO_TRANSPORT');
    }
    // Receipt polling before the predecessor is durably K2 is not target work.
    if (!k2) return rpc(method, params);
    if (gate === gates.quote && !gate.rpc) assert.equal(method, 'eth_gasPrice');
    gate.rpc++;
    // A wave is a contiguous group of overlapping reads, not an RTT model.
    if (!inflight++) gate.waves++;
    const start = performance.now();
    try {
      if (readDelayMs) await delay(readDelayMs);
      const value = await rpc(method, params);
      if (signedHash && params?.[0] === signedHash && value === null) {
        if (method === 'eth_getTransactionByHash') gate.absentTransaction = true;
        if (method === 'eth_getTransactionReceipt') gate.absentReceipt = true;
      }
      return value;
    } finally {
      if (method === 'eth_estimateGas') gate.estimateMs.push(since(start));
      inflight--;
    }
  };
  options.decide = async input => {
    const started = performance.now();
    if (target()) {
      end();
      result.quoteMs = since(q);
      assert.equal(input.quotedAt, quotedAt);
      assert.equal(input.prefix, prefix);
      result.operationId = input.transaction.operationId;
      assert.equal(result.operationId, screen.operationId);
      const { gasPriceWei, ...unsigned } = input.transaction.unsigned;
      assert.deepEqual(unsigned, screen.unsigned);
      assert.equal(input.claimSha256, screen.claimSha256);
      const cutoff = Math.min(Date.parse(order.expiresAt), quotedAt + review.quoteMs);
      const maxWei = String(BigInt(unsigned.gasLimit) * BigInt(gasPriceWei) + BigInt(unsigned.valueWei));
      const marginMs = input.displayMargin({ expiresAt: cutoff });
      const finalScreen = JSON.stringify({ ...screen, gasPriceWei, maxWei, marginMs, intent: input.intent,
        quotedAt: new Date(quotedAt).toISOString(), cutoff: new Date(cutoff).toISOString() });
      if (readDelayMs) result.operatorReactionMs = await detachedReject(finalScreen, () => input.displayMargin({ expiresAt: cutoff }));
      else if (human) result.operatorReactionMs = await rejectChallenge(finalScreen, Math.ceil(marginMs));
    }
    const decision = await decide(input);
    // The fixture issues at requestedAt. Do not backdate or waive UTC_early
    // for immediate machine decisions, including the loopback predecessor.
    const wait = performance.now();
    const remaining = 510 - (wait - started);
    if (remaining > 0) await delay(Math.ceil(remaining));
    if (target()) {
      if (remaining > 0) result.notBeforeWaitMs = since(wait);
      result.decisionAtMs = since(q);
      assert.equal(decision.expiresAt, Math.min(Date.parse(order.expiresAt), quotedAt + review.quoteMs));
    }
    return decision;
  };
  options.loadSigner = async input => {
    if (!target()) return loadSigner(input);
    result.loadAtMs = since(q);
    const start = performance.now();
    await unlock();
    const signer = await loadSigner(input);
    result.testKeyLoadMs = since(start);
    return async tx => {
      end();
      result.signAtMs = since(q);
      const start = performance.now();
      const raw = await signer(tx);
      result.syntheticSignMs = since(start);
      return raw;
    };
  };
  await delay(510); // Session created by grant() must also satisfy UTC_early.
  const failure = await meterPersistence(directory, async measure => {
    const persist = (kind, write) => {
      const entry = { kind, syncMs: [] };
      writes.push(entry);
      return measure(entry, write);
    };
    options.store = { ...store, async claim(request) {
      const lease = await persist('segmentClaim', () => store.claim(request));
      return { ...lease,
        acquireCapability(index) {
          if (!target()) return lease.acquireCapability(index);
          end();
          return persist('capability', () => lease.acquireCapability(index));
        },
        async persistAttempt(value) {
          if (!target() || !q || result.blocked) return lease.persistAttempt(value);
          const name = { PRE_SIGN_PERSISTED_GATE: 'sign', SIGNED_PERSISTED_GATE: 'dispatch1', SUBMISSION_GATE: 'dispatch2' }[value.phase];
          if (name === 'dispatch2') end();
          await persist(value.phase, () => lease.persistAttempt(value));
          if (name) begin(name);
        },
        async persistJournal(journal) {
          const row = journal.records.at(-1);
          if (!row) return persist('initialJournal', () => lease.persistJournal(journal));
          if (row.status === 'CONFIRMED_K2' && journal.records.length === prior) {
            await lease.persistJournal(journal);
            k2 = performance.now();
            begin('prepare');
          } else if (target() && journal.status !== 'FAIL_STOP' && journal.records.length === prior + 1) {
            await persist(row.status, () => lease.persistJournal(journal));
            if (row.status === 'AWAITING_SIGNER') begin('load');
            if (row.status === 'SIGNED') signedHash = row.transactionHash;
          } else await lease.persistJournal(journal);
        } };
    } };
    try { await segment.execute(); } catch (error) { return error; }
  });
  if (failure?.failureEvidence?.phase !== 'SUBMITTING' || result.blocked !== 1) {
    t.diagnostic(JSON.stringify({ ...result, phase: failure?.failureEvidence?.phase, errorCode: failure?.code,
      clockHold: failure?.diagnostics }));
    assert.fail(`Prepared no-send HOLD: ${failure?.failureEvidence?.phase} / ${failure?.code}`);
  }
  assert.deepEqual([stats.loads, stats.signs, stats.sends], [prior + 1, prior + 1, prior]);
  assert.ok(signedHash && result.acquisitionMs > 0 && result.testKeyLoadMs > 0 && result.syntheticSignMs > 0);
  assert.ok(writes.every(entry => entry.syncMs.length > 0));
  const postQuoteWrites = writes.filter(entry => !['segmentClaim', 'initialJournal'].includes(entry.kind));
  result.postQuoteStoreMs = postQuoteWrites.reduce((sum, entry) => sum + entry.ms, 0);
  result.postQuoteFsyncMs = postQuoteWrites.reduce((sum, entry) => entry.syncMs.reduce((a, b) => a + b, sum), 0);
  assert.ok(gates.quote.estimateMs.length);
  for (const name of ['load', 'sign', 'dispatch1', 'dispatch2']) {
    const gate = gates[name];
    assert.ok(gate.rpc && gate.waves && gate.margin?.marginMs > 0, name);
    if (name.startsWith('dispatch')) assert.ok(gate.absentTransaction && gate.absentReceipt, name);
  }
  return result;
}

// Same funded state, independent scratch claims. Stop before transport,
// including on the legacy control. Times use real monotonic elapsed time.
async function dryRun(segment, prefix = segment.fromPrefix, acceptance) {
  if (acceptance) return preparedDryRun(segment, prefix, acceptance);
  const { options } = segment;
  const { rpc, loadSigner, decide, clock, store } = options;
  const prior = prefix - segment.fromPrefix, origin = performance.now();
  let pending = 0, start, rpcCount = 0, waves = 0;
  const target = () => segment.stats.sends === prior;
  options.clock = () => clock() + Math.floor(performance.now() - origin);
  if (store.r2) options.onQuoteStart = () => {
    if (target() && result.quoteMs === undefined) start = performance.now();
  };
  const elapsed = () => Math.ceil(performance.now() - start);
  const result = { r2: !!store.r2, prefix };
  options.store = { ...store, async claim(input) {
    const lease = await store.claim(input);
    return { ...lease, async persistJournal(journal) {
      await lease.persistJournal(journal);
      if (target() && journal.records[prior]?.status === 'AWAITING_SIGNER') result.persistMs = elapsed();
    } };
  } };
  options.rpc = async (method, params) => {
    if (!target()) return rpc(method, params);
    if (method === 'eth_sendRawTransaction') {
      result.dispatchMs = elapsed();
      throw new Error('DRY_RUN_NO_TRANSPORT');
    }
    if (!options.store.r2 && method === 'eth_gasPrice') start ??= performance.now();
    rpcCount++;
    if (!pending++) waves++;
    try { return await rpc(method, params); } finally { pending--; }
  };
  options.decide = async input => {
    if (!target()) return decide(input);
    assert.equal(input.prefix, prefix);
    assert.ok(Number.isFinite(start));
    result.operationId = input.transaction.operationId;
    result.quoteMs = elapsed();
    result.windowMs = Math.min(Date.parse(input.order.expiresAt) - input.quotedAt, input.order.review.quoteMs);
    const decision = await decide(input);
    result.approvalMs = elapsed();
    return decision;
  };
  options.loadSigner = async input => {
    if (!target()) return loadSigner(input);
    result.loadMs = elapsed();
    const signer = await loadSigner(input);
    return transaction => { result.signMs = elapsed(); return signer(transaction); };
  };
  await assert.rejects(segment.execute(), error => error.failureEvidence?.phase === 'SUBMITTING');
  const { loads, signs, sends } = segment.stats;
  assert.deepEqual([loads, signs, sends], [prior + 1, prior + 1, prior]);
  const timeline = ['quoteMs', 'approvalMs', 'persistMs', 'loadMs', 'signMs', 'dispatchMs'].map(k => result[k]);
  assert.ok(timeline.every((value, i) => Number.isFinite(value) && (!i || value >= timeline[i - 1])));
  const { review } = JSON.parse(segment.authorityBytes);
  for (const key of ['loadMs', 'signMs', 'dispatchMs']) assert.ok(result.windowMs - result[key] >= review[key], key);
  return { ...result, rpcCount, waves };
}

async function execute(run, boundaries, metrics, prepare, stopAt, acceptance) {
  let proof;
  for (const end of boundaries) {
    const segment = prepare(await run.grant());
    assert.equal(segment.toPrefix, end);
    const label = `${run.base.schedule ? 'B' : 'F'}${segment.fromPrefix}-${end}`;
    if (stopAt !== undefined && stopAt < end) return dryRun(segment, stopAt, acceptance);
    if (permits) {
      if (r2 && !segment.fromPrefix) {
        // Stop after row zero is K2, before approving row one. Re-enter
        // explicitly with the original claim, never re-sign the prefix.
        const { decide } = segment.options;
        segment.options.decide = input => {
          if (input.prefix === 1) throw new Error('STOP_BEFORE_APPROVAL');
          return decide(input);
        };
        await assert.rejects(segment.execute(), { recovery: 'NEW_DECISION_REQUIRED' });
        assert.equal(segment.stats.sends, 1);
        segment.options.decide = decide;
        segment.options.recoverBeforeCapability = true;
      }
      const result = await segment.execute();
      assert.equal(result.permits.length, end - segment.fromPrefix);
      if (r2 && !segment.fromPrefix) {
        assert.equal(result.aborts.length, 1);
        assert.equal(result.aborts[0].index, 1);
        assert.equal(result.aborts[0].permit, null);
      }
      assert.equal(segment.stats.loads, result.permits.length);
      assert.ok(result.permits.every(p => p.expiresAt < segment.options.clock()));
      metrics.push({ segment: label, permits: result.permits.length, status: result.status });
      proof = await run.reconcile();
    } else {
      const metric = await measureGrant(segment, label);
      const start = performance.now();
      proof = await run.reconcile();
      metric.externalReconciliationMs = performance.now() - start;
      metrics.push(metric);
      console.log('GRANT', label, metric.dispatch.rpc, metric.dispatch.waves, metric.model.requiredMs, metric.model.minMarginMs);
    }
    if (run.base.schedule && [3, 8, 13].includes(end)) {
      assert.equal(proof.status, 'PREFIX_K2_REVIEWABLE');
      await assert.rejects(exportBootstrapManifest({ ...run.base, approvedHistorySha256: proof.historySha256,
        root: SOURCE_ROOT, output: join(run.directory, `premature-${end}`) }), /Bootstrap export refused/);
    }
    noAuthority(proof);
    assert.equal(proof.confirmedPrefix, end, proof.errorCode);
    const signs = segment.stats.signs;
    await assert.rejects(segment.execute());
    assert.equal(segment.stats.signs, signs, 'Consumed grant must not sign again');
  }
  assert.equal(proof.status, 'COMPLETE_K2');
  return proof;
}

async function accounting(fork, profile, funding, bootstrap) {
  const records = [...funding.history.flatMap(entry => JSON.parse(entry.journalRaw).records), ...bootstrap.records];
  const operations = [...profile.funding, ...profile.bootstrap];
  assert.equal(records.length, 23);
  assert.equal(new Set(records.map(r => r.transactionHash)).size, 23);
  const balances = new Map(Object.entries(profile.manifestTemplate.accounts).map(([role, address]) =>
    [address, BigInt(profile.initialBalancesWei[role])]));
  const rows = [];
  let gross = 0n;
  const head = BigInt(await fork.rpc('eth_blockNumber'));
  for (const [i, op] of operations.entries()) {
    const { transactionHash } = records[i];
    assert.equal(records[i].operationId, op.id);
    const tx = await fork.rpc('eth_getTransactionByHash', [transactionHash]);
    const r = await fork.rpc('eth_getTransactionReceipt', [transactionHash]);
    assert.equal(tx.from, op.from.toLowerCase());
    assert.equal(BigInt(tx.nonce), BigInt(op.nonce));
    assert.equal(BigInt(tx.value), BigInt(op.valueWei));
    assert.equal(r.transactionHash, tx.hash);
    assert.equal(r.status, '0x1');
    const block = await fork.rpc('eth_getBlockByNumber', [r.blockNumber, false]);
    assert.equal(block.hash, r.blockHash);
    assert.equal(block.transactions[Number(r.transactionIndex)], transactionHash);
    assert.ok(BigInt(r.blockNumber) + 2n <= head);
    const gas = BigInt(r.gasUsed), price = BigInt(r.effectiveGasPrice), fee = gas * price;
    assert.ok(price <= BigInt(profile.policy.feeCapWei) && gas <= BigInt(op.gasLimit));
    balances.set(op.from, balances.get(op.from) - fee - BigInt(tx.value));
    if (op.stage === 'FUNDING') balances.set(op.to, balances.get(op.to) + BigInt(tx.value));
    // Prefunds already reserve the non-deployer actors' fees; do not charge them twice.
    if (op.role === 'deployer') gross += fee + BigInt(tx.value);
    assert.ok(gross <= BigInt(op.stage === 'FUNDING' ? profile.fundingOutflowCapWei : profile.totalBudgetWei));
    rows.push({ id: op.id, role: op.role, nonce: op.nonce, transactionHash, block: Number(r.blockNumber),
      blockHash: block.hash, gas: String(gas), priceWei: String(price), feeWei: String(fee), deployerGrossWei: String(gross) });
  }
  for (const [address, expected] of balances) assert.equal(BigInt(await fork.rpc('eth_getBalance', [address, 'latest'])), expected);
  return rows;
}

async function negativeExports(options, bundle, digest, directory) {
  const rejected = [];
  for (const [name, method, change] of [
    ['chain', 'eth_chainId', () => '0x7a69'], ['timeout', 'eth_chainId', () => { throw new DOMException('timeout', 'TimeoutError'); }],
    ['K2', 'eth_blockNumber', n => '0x' + (BigInt(n) - 1n).toString(16)],
    ['nonce', 'eth_getTransactionByHash', tx => ({ ...tx, nonce: '0xff' })],
    ['hash', 'eth_getTransactionByHash', tx => ({ ...tx, hash: ZeroHash })],
    ['receipt', 'eth_getTransactionReceipt', r => ({ ...r, status: '0x0' })],
    ['block', 'eth_getTransactionReceipt', r => ({ ...r, blockHash: ZeroHash })],
    ['accounting', 'eth_getTransactionReceipt', r => ({ ...r, gasUsed: '0x1' })],
    ['feeCap', 'eth_getTransactionReceipt', r => ({ ...r, effectiveGasPrice: '0x1dcd6501' })],
  ]) {
    let injected = false;
    await assert.rejects(exportBootstrapManifest({ ...options, output: join(directory, name), rpc: async (m, p) => {
      const result = await options.rpc(m, p);
      if (m !== method) return result;
      injected = true;
      return change(result);
    } }));
    assert.ok(injected, name);
    rejected.push(name);
  }
  for (const [name, delta] of [
    ['account', { accountsBytes: Buffer.from('{}') }], ['missingJournal', { fundingJournalBytes: Buffer.alloc(0) }],
    ['changedJournal', { fundingJournalBytes: Buffer.concat([options.fundingJournalBytes, Buffer.from(' ')]) }],
    ['missingSegment', { store: { readHistory: async () => (await options.store.readHistory()).slice(0, -1) } }],
  ]) {
    await assert.rejects(exportBootstrapManifest({ ...options, ...delta, output: join(directory, name) }));
    rejected.push(name);
  }
  for (const file of ['manifest.json', 'abi/GOV.json']) {
    const copy = join(directory, 'changed-' + file.split('/').at(-1));
    await cp(bundle, copy, { recursive: true });
    await readVerifiedManifestBundle(copy, digest);
    await appendFile(join(copy, file), ' ');
    await assert.rejects(readVerifiedManifestBundle(copy, digest));
    rejected.push(file);
  }
  return rejected;
}

export async function rehearse(t, campaign, stopAt) {
  if (stopAt !== undefined) assert.ok(r2 && ['F1', 'B16'].includes(stopAt));
  const prepared = stopAt !== undefined && process.env.SC10_PREPARED_ACCEPTANCE === '1';
  const human = process.env.SC10_TEST_TTY === '1';
  if (readDelayMs) assert.ok(prepared && human, 'Route sample requires prepared no-send and human TTY');
  if (prepared) {
    const root = await realpath(tmpdir());
    assert.ok(!`${root}/`.startsWith(resolve(import.meta.dirname, '../..') + '/'), 'Scratch must be outside the checkout');
    assert.ok([0xef53, 0x9123683e, 0x58465342].includes((await statfs(root)).type >>> 0), 'Real disk required');
    if (human) assert.ok(process.stdin.isTTY && process.stderr.isTTY, 'Interactive TTY required');
  }
  const fork = await createOfflineCase();
  t.diagnostic(`Local only: ${fork.directory}`);
  try {
    const fixture = await buildSyntheticCase(fork, PROFILE_TTL480);
    const acceptance = prepared && { t, fixture, directory: fork.directory, human };
    const operationalPolicySha256 = sha256(await readFile('scripts/sc10_authority_policy.mjs'));
    const plan = buildDeploymentPlan({ ...fixture.approval, helperSource: helperSha, operationalPolicySha256, applicationReleaseSource });
    noAuthority(plan);
    const planBytes = encode(buildDeploymentPlan({ ...fixture.approval, ...plan.identities, strategy: 'TRANSACTION_SCOPED_PROPOSED' }));
    const packet = reviewPacket({ ...fixture.approval, planBytes, approvedPlanSha256: sha256(planBytes) },
      { helper: helperSha, policy: operationalPolicySha256, application: applicationReleaseSource });
    const { privateKey, publicKey } = generateKeyPairSync('ed25519');
    const review = { publicKey: publicKey.export({ type: 'spki', format: 'der' }).toString('hex'),
      packetSha256: sha256(JSON.stringify(packet, null, 2) + '\n'), quoteMs: 60000, loadMs: 20000,
      signMs: prepared ? 13000 : 5000, dispatchMs: prepared ? 3000 : 1000 };
    const operator = { review, ...operatorAdapter(packet, review, sha256(JSON.stringify(review)),
      ({ message }) => sign(null, Buffer.from(message), privateKey).toString('hex')) };
    const prepare = segment => prepareSegment(segment, operator);
    const funding = await fundingCampaign(fork, fixture, permits ? 'tx-funding' : 'option-funding', { helperSha, r2 });
    const invalid = prepare(await funding.grant(undefined, { totalBudgetWei: String(BigInt(plan.budget.totalBudgetWei) + 1n) }));
    await assert.rejects(invalid.execute());
    assert.equal(invalid.stats.loads, 0);
    const metrics = [];
    if (stopAt === 'F1') {
      const result = await dryRun(prepare(await funding.grant()), 1, acceptance);
      assert.equal(fork.report.sends.length, 1);
      return result;
    }
    const funded = await execute(funding, plan.reviewBoundaries.FUNDING, metrics, prepare);
    const bytes = copyFundingCampaignEvidenceBytes(encode(funded.fundingEvidence));
    await writeFile(join(fork.directory, 'funding.json'), bytes, { flag: 'wx', mode: 0o600 });
    const evidence = JSON.parse(await readFile(join(fork.directory, 'funding.json')));
    const snapshot = await fork.snapshot();
    const rehearsal = { helperSha, schedule: bounded, r2 };
    if (stopAt === 'B16') {
      const run = await campaign(fork, fixture, evidence, 'dry-b16', rehearsal);
      const result = await execute(run, bounded.ends, metrics, prepare, 16, acceptance);
      assert.equal(fork.report.sends.length, 22);
      return result;
    }
    const dryRuns = [];
    if (r2) for (const enabled of [false, true]) {
      const scratch = await campaign(fork, fixture, evidence, `dry-${enabled}`, { ...rehearsal, r2: enabled });
      dryRuns.push(await dryRun(prepare(await scratch.grant())));
      assert.equal(fork.report.sends.length, 6);
    }
    const before = await campaign(fork, fixture, evidence, 'before-claim', rehearsal);
    const unused = prepare(await before.grant('before-claim'));
    await assert.rejects(unused.execute(), error => error.failureEvidence.phase === 'RESERVING_ATTEMPT');
    assert.deepEqual(await before.store.readHistory(), []);
    for (const fault of ['hard-crash-after-claim', 'before-journal', 'expiry-before-sign', 'after-signed-persist', 'ambiguous-submission']) {
      const held = await campaign(fork, fixture, evidence, fault, rehearsal);
      const attempt = prepare(await held.grant(fault));
      await assert.rejects(attempt.execute());
      assert.equal(attempt.stats.signs, ['after-signed-persist', 'ambiguous-submission'].includes(fault) ? 1 : 0);
      const proof = await held.reconcile();
      noAuthority(proof);
      assert.ok(!['PREFIX_K2_REVIEWABLE', 'COMPLETE_K2'].includes(proof.status));
      const signs = attempt.stats.signs;
      await assert.rejects(attempt.execute());
      assert.equal(attempt.stats.signs, signs);
      assert.equal(fork.report.sends.length, 6);
    }
    if (permits) {
      for (const code of ['ACTOR_NONCE_DRIFT', 'PENDING_UNKNOWN_WITHDRAWALS', 'ACTOR_CODE_DRIFT', 'PERMIT_EXPIRED_OR_FUTURE']) {
        const held = await campaign(fork, fixture, evidence, `approval-${code}`, rehearsal);
        const attempt = prepare(await held.grant());
        const { decide, rpc, clock } = attempt.options;
        let approved = false;
        attempt.options.decide = input => { approved = true; return decide(input); };
        attempt.options.clock = () => clock() + (attempt.journal?.permits?.length && code === 'PERMIT_EXPIRED_OR_FUTURE' ? 60_000 : 0);
        attempt.options.rpc = async (method, params) => {
          const value = await rpc(method, params);
          if (!approved) return value;
          if (code === 'PENDING_UNKNOWN_WITHDRAWALS' && method === 'eth_getBlockByNumber' && params[0] === 'pending')
            return { ...value, withdrawals: undefined };
          if (params?.[0] === fixture.accounts.deployer) {
            if (code === 'ACTOR_NONCE_DRIFT' && method === 'eth_getTransactionCount') return '0xff';
            if (code === 'ACTOR_CODE_DRIFT' && method === 'eth_getCode') return '0x01';
          }
          return value;
        };
        await assert.rejects(attempt.execute(), { code });
        assert.equal(attempt.journal.permits.length, 1);
        assert.deepEqual(attempt.stats, { loads: 0, signs: 0, sends: 0 });
      }
    }
    if (r2) for (const [phase, loads, signs] of [
      ['LOADING_SIGNER', 0, 0], ['PRE_SIGN_PERSISTED_GATE', 1, 0],
      ['SIGNED_PERSISTED_GATE', 1, 1], ['SUBMISSION_GATE', 1, 1],
    ]) {
      const held = await campaign(fork, fixture, evidence, `missing-code-${phase}`, rehearsal);
      const attempt = prepare(await held.grant());
      const { rpc } = attempt.options;
      attempt.options.rpc = async (method, params) => {
        if (method === 'eth_sendRawTransaction') throw new Error('UNEXPECTED_TRANSPORT');
        if (attempt.journal?.permits.length && attempt.attempt.phase === phase &&
          method === 'eth_call' && !params[0].to && params[1] === 'pending') return null;
        return rpc(method, params);
      };
      await assert.rejects(attempt.execute(), { code: 'CHECKPOINT_CODE_FRAME_MISSING' });
      assert.deepEqual(attempt.stats, { loads, signs, sends: 0 });
      if (signs) assert.match(attempt.journal.records[0].transactionHash, /^0x[0-9a-f]{64}$/);
    }
    const run = await campaign(fork, fixture, evidence, 'option-bootstrap', rehearsal);
    const probe = prepare(await run.grant());
    const original = JSON.parse(probe.authorityBytes);
    for (const delta of [{ toPrefix: 5 }, { fromPrefix: 1 }, { scheduleVersion: undefined },
      { caseId: 'historical' }, { helperSha: '0'.repeat(64) }, { totalBudgetWei: '1' },
      { expiresAt: permits ? original.createdAt : new Date(Date.parse(original.expiresAt) + 1).toISOString() }]) {
      const bytes = encode({ ...original, ...delta });
      Object.assign(probe.options, { authorityBytes: bytes, approvedAuthoritySha256: sha256(bytes) });
      await assert.rejects(probe.execute(), error => error.failureEvidence.phase === 'VALIDATING');
    }
    assert.equal(probe.stats.loads, 0);
    assert.deepEqual(await run.store.readHistory(), []);
    assert.equal(run.base.approvedFundingJournalSha256, sha256(bytes));
    const bootstrap = await execute(run, bounded.ends, metrics, prepare);
    const rows = await accounting(fork, fixture.profile, evidence, bootstrap);
    const bundle = join(fork.directory, 'local-only-bundle');
    const options = { ...run.base, root: SOURCE_ROOT, approvedHistorySha256: bootstrap.historySha256 };
    const writer = await coldProcess(fork, options);
    noAuthority(writer.result);
    const approved = await readFile(join(fork.directory, 'reviewer-pin'), 'utf8');
    const restart = await coldProcess(fork, options, approved);
    const exported = restart.result;
    assert.equal(exported.delta.transactions, 17);
    assert.equal(exported.checkpointSha256, approved);
    noAuthority(exported);
    const { provenanceSha256 } = exported;
    const { chainProof } = await readVerifiedManifestBundle(bundle, provenanceSha256);
    assert.equal(chainProof.receipts.length, 17);
    const rejected = await negativeExports(options, bundle, provenanceSha256, fork.directory);
    const { checkIntake } = await import('./sc10-option-c-intake.mjs');
    const intake = await checkIntake({ bundle, provenanceSha256, rpcUrl: fork.report.firewallEndpoint, root: SOURCE_ROOT,
      postgresBin: process.env.SC10_PG_BIN, browserModule: process.env.QA07_PLAYWRIGHT_MODULE, chromeBin: process.env.QA07_CHROME_BIN });
    const demo = await runDemo({ fork, fixture, bundle, provenanceSha256 });
    assert.equal(await fork.revert(snapshot), true);
    await assert.rejects(openBootstrap(options, join(fork.directory, 'bootstrap-checkpoint.json'), approved));
    const reorg = await run.reconcile();
    noAuthority(reorg);
    assert.ok(['BLOCKED', 'HOLD'].includes(reorg.status));
    assert.equal(fork.report.sends.length, 30);
    // Separate branch after reverting the demo: actual local admission but no response.
    const lost = await campaign(fork, fixture, evidence, 'lost-response', rehearsal);
    const accepted = prepare(await lost.grant('lost-response'));
    await assert.rejects(accepted.execute());
    assert.equal(accepted.stats.sends, 1);
    assert.equal((await lost.reconcile()).status, 'BLOCKED');
    await assert.rejects(accepted.execute());
    assert.equal(accepted.stats.sends, 1);
    assert.equal(t.signal.aborted, false);
    const report = { scope: fork.report.classification, checkout: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
      schedule: bounded, metrics, dryRuns, identities: plan.identities, profile: plan.profileSha256, accounts: plan.accountsSha256, budget: plan.budget,
      fundingHistory: funded.historySha256, fundingJournal: sha256(bytes), bootstrapHistory: bootstrap.historySha256,
      manifest: exported.manifestSha256, provenanceSha256, rows, rejected, reorg: reorg.status, intake, writer, restart, demo };
    await fork.save('option-c.json', report);
    t.diagnostic(`OPTION_C_LOCAL ${JSON.stringify(report)}`);
  } finally { await fork.close(); }
}
