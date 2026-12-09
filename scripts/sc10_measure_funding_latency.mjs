#!/usr/bin/env node
// Public reads and known-fake fixture execution only. This module never opens a ledger or private file.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { performance } from 'node:perf_hooks';

const candidateRoot = fileURLToPath(new URL('../', import.meta.url));
const BASELINE = '58c179d369c1981b042305ba4b2742408510586f';
const PROFILE = '8c15c49b01317807b904ffdb54db76af9ecca898b6314783d1bcc4c2c498184d';
const ACCOUNTS = '9a4fa2624c20d2ff8213428e59a93020dd3ef26e2a1bfb87ace3401d2f2f24ac';
const BASIS = 'a73c161636a4a2f277560e13fe60a8b6f78900f1982e1e1917c78deec4209c8e';
const reviewed = ['governance_sepolia.mjs', 'governance_local.mjs', 'governance_operations.mjs', 'receipt.mjs',
  'deploy_sepolia.mjs', 'check_roles_sepolia.mjs', 'preflight_sepolia.mjs', 'sepolia_cli.mjs', 'check_sepolia_readonly.mjs', 'smoke_lifecycle.mjs'];
const readMethods = new Set(['eth_chainId', 'eth_blockNumber', 'eth_getBlockByNumber', 'eth_getBlockByHash',
  'eth_getTransactionByHash', 'eth_getTransactionReceipt', 'eth_getBalance', 'eth_getTransactionCount', 'eth_getCode']);
const git = (root, args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const moduleAt = (root, path) => import(pathToFileURL(join(root, path)).href);
const round = n => Math.round(n * 1000) / 1000;
const encode = value => JSON.stringify(value, null, 2) + '\n';

/** A discrete-event clock. Host CPU time is not part of this model. */
export function createVirtualScheduler() {
  let now = 0, scheduled = false, active = 0, maxActive = 0;
  const pending = [];
  function flush() {
    scheduled = false;
    const due = Math.min(...pending.map(item => item.due));
    now = due;
    const ready = pending.filter(item => item.due === due);
    for (const item of ready) pending.splice(pending.indexOf(item), 1);
    for (const item of ready) { active--; item.resolve(); }
    // Resume source await chains (and their dispatches) before advancing again.
    if (pending.length) schedule();
  }
  function schedule() { if (!scheduled) { scheduled = true; setImmediate(flush); } }
  return {
    get now() { return now; },
    get maxActive() { return maxActive; },
    wait(milliseconds) {
      assert(Number.isFinite(milliseconds) && milliseconds >= 0);
      active++; maxActive = Math.max(maxActive, active);
      return new Promise(resolve => { pending.push({ due: now + milliseconds, resolve }); schedule(); });
    },
  };
}

async function source(root, baseline = false) {
  root = resolve(root);
  const helperHead = git(root, ['rev-parse', 'HEAD']);
  if (baseline || helperHead === BASELINE) {
    assert.equal(helperHead, BASELINE, 'baseline source root must be exact58c');
    git(root, ['diff', '--quiet', 'HEAD', '--', 'scripts', 'tests/helpers/sc10-funding-synthetic.mjs']);
  }
  const engine = await moduleAt(root, 'scripts/sc10_case_execution.mjs');
  const { fundingFixture } = await moduleAt(root, 'tests/helpers/sc10-funding-synthetic.mjs');
  const { sha256 } = await moduleAt(root, 'scripts/sc10_case_profile.mjs');
  return { root, engine, fundingFixture, sha256, helperHead,
    executionSha256: sha256(await readFile(join(root, 'scripts/sc10_case_execution.mjs'))),
    independentReadsSha256: helperHead === BASELINE ? null : sha256(await readFile(join(root, 'scripts/sc10_independent_reads.mjs'))) };
}

function rawEntries(entries) {
  return entries.map(({ journalBytes, attemptBytes, ...entry }) => ({ ...entry,
    journalRaw: Buffer.from(journalBytes).toString('utf8'), attemptRaw: Buffer.from(attemptBytes).toString('utf8') }));
}

/** No real account, socket, grant, ledger or signing capability is consumed here. */
export async function measureSyntheticBoundary({ root = candidateRoot, prefix, latencyMs, firstRowK2Ms,
  enforceExpiry = true }) {
  assert([0, 2, 4].includes(prefix));
  assert(Number.isFinite(latencyMs) && latencyMs >= 0);
  assert(Number.isFinite(firstRowK2Ms) && firstRowK2Ms >= 0);
  const implementation = await source(root), c = implementation.fundingFixture(2);
  // Histories are produced only by actual engine invocations, including fake-key signatures,
  // persisted attempts/journals and seals; never rewrite or synthesize a legacy journal.
  while (c.entries.length * 2 < prefix) {
    const grant = await c.grant();
    const completed = await implementation.engine.executeFundingSegment(grant);
    assert.equal(completed.confirmedPrefix, c.entries.length * 2);
  }
  const grant = await c.grant(), retainedBefore = rawEntries(c.entries), scheduler = createVirtualScheduler();
  const epoch = c.saved.now, rpc = c.options.rpc, originalLoad = c.options.loadSigner;
  const requests = [], stages = [], signs = [], sends = [], journals = [];
  let delayInjected = false, measuredSends = 0;
  const dispatch = (method, params) => {
    const event = { index: requests.length, method, params: structuredClone(params), dispatchMs: round(scheduler.now) };
    requests.push(event); return event;
  };
  c.saved.onAttempt = async attempt => stages.push({ phase: attempt.phase, atMs: round(scheduler.now),
    signAttempted: attempt.signAttempted, signedIdentityPersisted: attempt.signedIdentityPersisted,
    submitAttempted: attempt.submitAttempted });
  c.saved.onJournal = async journal => journals.push({ atMs: round(scheduler.now), status: journal.status,
    records: journal.records.map(({ status, transactionHash, signAttempted }) => ({ status, transactionHash, signAttempted })) });
  const options = { ...grant,
    clock: () => epoch + (enforceExpiry ? scheduler.now : 0),
    loadSigner: async context => {
      const signer = await originalLoad(context);
      return async transaction => { signs.push({ atMs: round(scheduler.now), nonce: transaction.nonce }); return signer(transaction); };
    },
    rpc: async (method, params = []) => {
      const event = dispatch(method, params);
      if (method === 'eth_sendRawTransaction') {
        measuredSends++;
        const record = c.saved.journals.at(-1).records.at(-1);
        assert.equal(record.status, 'SIGNED'); assert(record.transactionHash);
        sends.push({ atMs: round(scheduler.now), requestCount: requests.length,
          persistedStatus: record.status, persistedHash: record.transactionHash });
      }
      const k2Delay = method === 'eth_getTransactionReceipt' && measuredSends === 1 && !delayInjected;
      if (k2Delay) delayInjected = true;
      await scheduler.wait(latencyMs + (k2Delay ? firstRowK2Ms : 0));
      // This is an awaited-response delay, not a claim to have simulated chain mining or poll jitter.
      const result = await rpc(method, params);
      event.settledMs = round(scheduler.now);
      return result;
    },
  };
  const start = performance.now();
  let result, failure;
  try { result = await implementation.engine.executeFundingSegment(options); }
  catch (error) { failure = { code: error.code ?? error.message, evidence: error.failureEvidence }; }
  const cpuWallMs = performance.now() - start;
  const finalAttempt = c.saved.attempts.at(-1), finalJournal = c.saved.journals.at(-1);
  const lastDispatch = sends.length === 2 ? sends[1] : null;
  const status = failure ? await implementation.engine.reconcileFundingCampaign({ ...c.options,
    // Reconciliation is outside the measured suffix, using immediate fake RPC and no authority.
    clock: () => epoch + scheduler.now }) : null;
  return { kind: 'FULL_ENGINE_SYNTHETIC_MODEL_NOT_A_FUTURE_GUARANTEE', prefix, latencyMs, firstRowK2Ms,
    enforceExpiry, clock: enforceExpiry ? 'VIRTUAL_AUTHORITY_300_SECONDS' : 'FROZEN_COUNTERFACTUAL_NO_TTL_ENFORCEMENT',
    sourceRoot: implementation.root, helperHead: implementation.helperHead,
    executionSha256: implementation.executionSha256, independentReadsSha256: implementation.independentReadsSha256,
    virtualElapsedMs: round(scheduler.now), cpuWallMs: round(cpuWallMs), cpuWallIncludes: 'engine, fixture signing, local persistence and event scheduling; not RPC wait',
    logicalRequests: requests.length, maxOutstanding: scheduler.maxActive, lastDispatchMs: lastDispatch?.atMs ?? null,
    logicalRequestsThroughLastDispatch: lastDispatch?.requestCount ?? null, stages, signs, sends,
    resultStatus: result?.status ?? null, failure: failure ?? null,
    holdStatusAfterFailure: status?.status ?? null, holdErrorCode: status?.errorCode ?? null,
    finalAttempt, finalJournalStatus: finalJournal?.status ?? null, finalJournalRecords: finalJournal?.records ?? [],
    sealed: !c.state.active, retainedBefore, retainedAfter: rawEntries(c.entries), journals, requests };
}

/** Current V4/480 model, including durable work BEFORE the first signature.
 * All identities, RPC and stores are synthetic; no real authority is created.
 */
export async function measureGuardedFundingBoundary({ prefix, latencyMs }) {
  assert([0, 2, 4].includes(prefix));
  assert(Number.isFinite(latencyMs) && latencyMs >= 0 && latencyMs <= 5000);
  const implementation = await source(candidateRoot);
  const { PROFILE_TTL480 } = await moduleAt(candidateRoot, 'scripts/sc10_authority_policy.mjs');
  const { selectedFundingBudget, requiredFundingRemaining } = await moduleAt(candidateRoot, 'scripts/sc10_funding_budget.mjs');
  const c = implementation.fundingFixture(2, PROFILE_TTL480);
  while (c.saved.sends < prefix) await implementation.engine.executeFundingSegment(await c.grant());
  const grant = await c.grant(), authority = JSON.parse(grant.authorityBytes);
  authority.format = 'dao-budget-sc10-funding-segment-authority-v4';
  authority.deadlineAdmission = { format: 'dao-budget-sc10-deadline-admission-v1',
    beforeClaimMs: 300000, beforePrivateMs: 240000, beforeSignMs: 120000, beforeDispatchMs: 30000 };
  authority.remainingPathBudget = selectedFundingBudget(prefix, prefix + 2);
  const authorityBytes = Buffer.from(encode(authority)), scheduler = createVirtualScheduler(), epoch = c.saved.now;
  const signs = [], sends = [];
  let delayed = false, writes = 0, lastClockMs = 0, loaderEntryMs;
  c.saved.onJournal = async () => { writes++; await scheduler.wait(3000); };
  c.saved.onAttempt = async () => { writes++; await scheduler.wait(3000); };
  c.saved.onLoad = async () => { loaderEntryMs = scheduler.now; await scheduler.wait(20000); };
  c.saved.onSign = async () => {
    signs.push({ atMs: scheduler.now, remainingMs: 480000 - scheduler.now, precedingWrites: writes });
    await scheduler.wait(1000);
  };
  await scheduler.wait(30000); // HUMAN assumption once, not a measured duration.
  let result, failure;
  try {
    result = await implementation.engine.executeFundingSegment({ ...grant, authorityBytes,
      approvedAuthoritySha256: implementation.sha256(authorityBytes),
      clock: () => { lastClockMs = scheduler.now; return epoch + lastClockMs; },
      // Only this known-fake scheduler's receipt watchdog, not an execution
      // policy or authority expiry; immediate fake K2 never waits for mining.
      confirmationOptions: { pollMs: 1, timeoutMs: 1000 },
      rpc: async (method, params) => {
        if (method === 'eth_sendRawTransaction') sends.push(scheduler.now);
        const interRow = method === 'eth_getTransactionReceipt' && sends.length === 1 && !delayed;
        if (interRow) delayed = true;
        await scheduler.wait(latencyMs + (interRow ? 68000 : 0));
        return grant.rpc(method, params);
      } });
  } catch (error) {
    failure = { code: error.code, phase: error.failureEvidence?.phase, remainingMs: 480000 - lastClockMs };
  }
  return { classification: 'CURRENT_V4_VIRTUAL_MODEL_NOT_LIVE_TIMING_OR_BOUND',
    helperHead: implementation.helperHead, executionSha256: implementation.executionSha256,
    prefix, latencyMs, ttlMs: 480000,
    assumptions: { humanMs: 30000, loaderMs: 20000, signingMs: 1000, durableCallMs: 3000,
      interRowInclusionK2Ms: 60000, interRowPollingMs: 8000 },
    requiredFirstSignMs: requiredFundingRemaining(authority, prefix), loaderEntryMs, signs, sends,
    writes, maxOutstanding: scheduler.maxActive, virtualElapsedMs: scheduler.now,
    status: result?.status ?? 'SYNTHETIC_FAIL_STOP', failure: failure ?? null };
}

export async function measureSyntheticMatrix({ baselineSourceRoot, timingModelPath, transportProbePath }) {
  assert(baselineSourceRoot, 'explicit read-only baselineSourceRoot is required');
  const baseline = await source(baselineSourceRoot, true);
  const timing = JSON.parse(await readFile(timingModelPath, 'utf8'));
  assert.equal(timing.format, 'sc10-revised-offline-verify-timing-model-v1');
  const transport = JSON.parse(await readFile(transportProbePath, 'utf8'));
  const models = [
    { label: 'CURRENT_MEASURED_MEAN_MODEL', latencyMs: timing.meanMilliseconds },
    { label: 'EVERY_CALL_AT_EMPIRICAL_P95_STRESS_NOT_CONFIDENCE_BOUND', latencyMs: timing.empiricalP95Milliseconds },
    { label: 'WARM_TWO_SAMPLE_TRANSPORT_SINGLETON_143_99_MODEL_NOT_ROUTE_PREDICTION', latencyMs: 143.99 },
  ];
  const rows = [];
  for (const [name, root] of [['baseline58c', baseline.root], ['candidate', candidateRoot]])
    for (const prefix of [0, 2, 4]) for (const model of models) for (const firstRowK2Ms of [36000, 48000, 60000]) {
      const row = await measureSyntheticBoundary({ root, prefix, latencyMs: model.latencyMs, firstRowK2Ms });
      row.implementation = name; row.latencyModel = model.label;
      // An expired source run cannot tell us its hypothetical last-dispatch horizon. Run the
      // same actual source with a frozen fake clock, explicitly separate from TTL correctness.
      if (row.lastDispatchMs === null && row.failure?.code === 'AUTHORITY_EXPIRED_OR_FUTURE') {
        row.counterfactual = await measureSyntheticBoundary({ root, prefix, latencyMs: model.latencyMs,
          firstRowK2Ms, enforceExpiry: false });
      }
      const horizon = row.lastDispatchMs ?? row.counterfactual?.lastDispatchMs ?? null;
      row.engineOnlyLastDispatchModelMs = horizon;
      row.lastDispatchPlusSeparateProposedAllowancesMs = horizon === null ? null : round(horizon + 88000);
      row.withSeparateProposedAllowancesUnder300Seconds = horizon !== null && horizon + 88000 < 300000;
      rows.push(row);
    }
  return { format: 'sc10-full-engine-latency-model-v1', generatedAt: new Date().toISOString(),
    status: 'NO_GO_DEFAULT_MODELS_NOT_AUTHORITY', baselineCommit: BASELINE,
    baselinePublicProofSecondsReusedNotRerun: [22.12, 20.65],
    timingModelPath, transportProbePath, timingInput: timing, transportProbeInput: transport,
    allowancesSeconds: { humanReview: 30, unlockSignFsync: 20, margin: 30, pollJitter: 8 },
    allowanceStatus: 'PROPOSED_UNMEASURED_NOT_ACCEPTED_NOT_AUTHORITY; separate from modeled engine milliseconds',
    limits: ['All future prefix2/4 histories are synthetic actual retained fake-key engine output, not production history.',
      'A first-row K2 response delay is injected once. No mining process, polling jitter or RPC distribution is modeled.',
      'Equal per-request latency models preserve real source awaits and independent group scheduling, not future latency correlation.',
      'Transport143.99ms is one warm singleton-concurrency4 observation, not a per-request route distribution.',
      'Host CPU wall time is measured separately and never extrapolated into virtual RPC seconds.',
      'No production store, actual authority, private material, real signing or real submission is used.'], rows };
}

/** Exactly one or two bounded actual prefix0 proofs with assumed-empty memory history. */
export async function measurePublicPrefix0({ sourceRoot, profilePath, accountsPath, samples = 1 }) {
  assert([1, 2].includes(samples));
  const { validateCaseProfile, sha256, SOURCE, ENDPOINT, quantity } = await moduleAt(candidateRoot, 'scripts/sc10_case_profile.mjs');
  const { createRpc, loadProject } = await moduleAt(candidateRoot, 'scripts/governance_local.mjs');
  const { reconcileFundingCampaign } = await moduleAt(candidateRoot, 'scripts/sc10_case_execution.mjs');
  const profileBytes = await readFile(profilePath), accountsBytes = await readFile(accountsPath);
  assert.equal(sha256(profileBytes), PROFILE); assert.equal(sha256(accountsBytes), ACCOUNTS);
  const input = { profileBytes, accountsBytes, approvedProfileSha256: PROFILE, approvedAccountsSha256: ACCOUNTS };
  const context = validateCaseProfile(input); assert.equal(context.profile.basisSha256, BASIS);
  assert.equal(git(sourceRoot, ['rev-parse', 'HEAD']), SOURCE);
  git(sourceRoot, ['diff', '--quiet', 'HEAD', '--']);
  const reviewedHashes = {};
  for (const name of reviewed) {
    const original = await readFile(join(sourceRoot, 'scripts', name));
    assert(original.equals(await readFile(join(candidateRoot, 'scripts', name))));
    reviewedHashes[name] = sha256(original);
  }
  const project = await loadProject(sourceRoot);
  assert.deepEqual(project.provenance, context.profile.manifestTemplate.provenance);
  const transport = createRpc(ENDPOINT), runs = [];
  for (let sample = 0; sample < samples; sample++) {
    const observations = [];
    let active = 0, maxActive = 0;
    const rpc = async (method, params = []) => {
      assert(readMethods.has(method), 'READ_ONLY_METHOD_DENIED');
      const request = { index: observations.length, method, params: structuredClone(params), startedAt: new Date().toISOString() };
      observations.push(request); active++; maxActive = Math.max(maxActive, active); const start = performance.now();
      try { const result = await transport(method, params); request.result = result; return result; }
      catch (error) { request.error = error.message; throw error; }
      finally { active--; request.elapsedMs = round(performance.now() - start); request.completedAt = new Date().toISOString(); }
    };
    // Metadata stays outside the exact200-request proof, with a fresh H-2 anchor.
    const metadataRpc = async (method, params) => {
      assert(readMethods.has(method), 'READ_ONLY_METHOD_DENIED');
      return transport(method, params);
    };
    const metadataHead = quantity(await metadataRpc('eth_blockNumber', []));
    assert(metadataHead >= 2n);
    const anchorNumber = '0x' + (metadataHead - 2n).toString(16);
    const block = await metadataRpc('eth_getBlockByNumber', [anchorNumber, false]);
    const startedAt = new Date().toISOString(), start = performance.now();
    const helperHead = git(candidateRoot, ['rev-parse', 'HEAD']);
    const proof = await reconcileFundingCampaign({ ...input, helperSha: helperHead, campaignId: 'public-latency-assumed-empty',
      segmentSize: 2, rpc, store: { async readHistory() { return []; }, async claim() { throw new Error('READ_ONLY_NO_CLAIM'); } } });
    const elapsedMs = round(performance.now() - start);
    const rechecked = await metadataRpc('eth_getBlockByNumber', [anchorNumber, false]);
    runs.push({ sample, helperHead, startedAt, completedAt: new Date().toISOString(), elapsedMs,
      head: { number: block.number, hash: block.hash, timestamp: block.timestamp, observedDescendantsAtStart: 2,
        canonicalRecheckHash: rechecked?.hash, canonicalRecheckMatched: rechecked?.hash === block.hash },
      logicalProofRequests: observations.length, maxOutstanding: maxActive, proof, observations });
    // Preserve the real blocked result rather than manufacturing a successful200-read report.
    if (proof.status !== 'PREFIX_K2_REVIEWABLE' || observations.length !== 200) break;
  }
  return { format: 'sc10-candidate-public-prefix0-latency-v1', generatedAt: new Date().toISOString(),
    status: 'PUBLIC_READ_ONLY_ASSUMED_EMPTY_IN_MEMORY_NOT_LEDGER_READINESS', endpoint: ENDPOINT,
    sourceRoot: resolve(sourceRoot), sourceCommit: SOURCE, reviewedHashes,
    candidateExecutionSha256: sha256(await readFile(join(candidateRoot, 'scripts/sc10_case_execution.mjs'))),
    candidateIndependentReadsSha256: sha256(await readFile(join(candidateRoot, 'scripts/sc10_independent_reads.mjs'))),
    profileSha256: PROFILE, accountsSha256: ACCOUNTS, basisSha256: BASIS,
    metadataReadsPerSampleOutsideProof: 3, baselineSecondsReusedNotRerun: [22.12, 20.65],
    actualPrivateLedgerReadiness: 'UNKNOWN_NOT_READ', noAuthorityCreated: true, runs,
    limits: ['Tiny sequential sample(s), warm endpoint possible; not a future performance or TTL guarantee.',
      'Empty history is an explicit memory assumption, not evidence about production ledger history.',
      'Only prefix0 is publicly measured; future prefix2/4 retained histories remain synthetic.',
      'Source provenance and ten reviewed module bytes are checked before any network request.'] };
}

async function main(argv) {
  const [mode, ...args] = argv, flags = {};
  assert(args.length % 2 === 0);
  const allowed = mode === 'synthetic' ? ['--baseline-source-root', '--timing-model', '--transport-probe', '--output']
    : mode === 'public' ? ['--source-root', '--profile', '--accounts', '--samples', '--output']
      : mode === 'guarded' ? ['--latency-ms', '--output'] : [];
  assert(allowed.length, 'mode must be synthetic, public or guarded');
  for (let i = 0; i < args.length; i += 2) {
    assert(allowed.includes(args[i]) && !Object.hasOwn(flags, args[i])); flags[args[i]] = args[i + 1];
  }
  assert(flags['--output']);
  let report;
  if (mode === 'synthetic') {
    for (const flag of allowed) assert(flags[flag], `missing ${flag}`);
    report = await measureSyntheticMatrix({ baselineSourceRoot: flags['--baseline-source-root'],
      timingModelPath: flags['--timing-model'], transportProbePath: flags['--transport-probe'] });
  } else if (mode === 'guarded') {
    assert(flags['--latency-ms'], 'missing --latency-ms');
    const rows = [];
    for (const prefix of [0, 2, 4])
      rows.push(await measureGuardedFundingBoundary({ prefix, latencyMs: Number(flags['--latency-ms']) }));
    report = { format: 'sc10-guarded-funding-model-v1', status: 'SYNTHETIC_ONLY_NOT_AUTHORITY', rows };
  } else {
    for (const flag of ['--source-root', '--profile', '--accounts']) assert(flags[flag], `missing ${flag}`);
    report = await measurePublicPrefix0({ sourceRoot: flags['--source-root'], profilePath: flags['--profile'],
      accountsPath: flags['--accounts'], samples: flags['--samples'] === undefined ? 1 : Number(flags['--samples']) });
  }
  await writeFile(flags['--output'], encode(report), { flag: 'wx', mode: 0o600 });
  console.log(JSON.stringify({ output: resolve(flags['--output']), format: report.format, status: report.status,
    runs: report.rows?.length ?? report.runs?.length }));
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch(error => { console.error(error.stack); process.exitCode = 1; });
}
