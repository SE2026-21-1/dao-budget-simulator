#!/usr/bin/env node
// Offline architecture analysis only. Never imported by a producer/controller/engine.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeFile } from 'node:fs/promises';
import { executeFundingSegment, executeFundingSharedDeadlineSegment, reconcileFundingCampaign } from './sc10_case_execution.mjs';
import { PROFILE_TTL480, PROFILE_TTL720 } from './sc10_authority_policy.mjs';
import { selectedFundingBudget, requiredFundingRemaining } from './sc10_funding_budget.mjs';
import { sha256 } from './sc10_case_profile.mjs';
import { createVirtualScheduler } from './sc10_measure_funding_latency.mjs';
import { fundingFixture, encode } from '../tests/helpers/sc10-funding-synthetic.mjs';

const admission = { format: 'dao-budget-sc10-deadline-admission-v1', beforeClaimMs: 300000,
  beforePrivateMs: 240000, beforeSignMs: 120000, beforeDispatchMs: 30000 };
const approve = (grant, sharedDeadline = false) => {
  const authority = JSON.parse(grant.authorityBytes);
  authority.format = sharedDeadline ? 'dao-budget-sc10-funding-segment-authority-v6' : 'dao-budget-sc10-funding-segment-authority-v4';
  if (sharedDeadline) authority.sharedDeadline = { format: 'dao-budget-sc10-shared-absolute-deadline-v1', expiresAt: authority.expiresAt };
  authority.deadlineAdmission = admission;
  authority.remainingPathBudget = selectedFundingBudget(authority.fromPrefix, authority.toPrefix);
  const authorityBytes = encode(authority);
  return { ...grant, authorityBytes, approvedAuthoritySha256: sha256(authorityBytes) };
};

/** Real engine dependency trace, exclusively known-fake identities and memory history.
 * Odd suffixes are reached via an expired old grant AFTER a factual fake K2 receipt;
 * they are not permission to split a clean two-row grant into single transactions.
 */
export async function traceFundingPrefix(prefix, { sharedDeadline = false } = {}) {
  assert(Number.isInteger(prefix) && prefix >= 0 && prefix < 6);
  assert.equal(typeof sharedDeadline, 'boolean');
  const c = fundingFixture(2, sharedDeadline ? PROFILE_TTL720 : PROFILE_TTL480);
  const execute = sharedDeadline ? executeFundingSharedDeadlineSegment : executeFundingSegment;
  const approveGrant = grant => approve(grant, sharedDeadline);
  while (c.saved.sends < prefix - (prefix % 2)) await execute(approveGrant(await c.grant()));
  if (prefix % 2) {
    const old = approveGrant(await c.grant()), end = Date.parse(JSON.parse(old.authorityBytes).expiresAt);
    c.saved.onJournal = async journal => {
      if (journal.records.length === 1 && journal.records[0].status === 'CONFIRMED_K2') c.saved.now = end;
    };
    await assert.rejects(execute(old), sharedDeadline ? error =>
      ['AUTHORITY_EXPIRED_OR_FUTURE', 'EXECUTION_DEADLINE_EXPIRED'].includes(error.code)
      : { code: 'AUTHORITY_EXPIRED_OR_FUTURE' });
    c.saved.onJournal = undefined;
    const proof = await reconcileFundingCampaign(c.options);
    assert.equal(proof.status, 'PREFIX_K2_REVIEWABLE');
    assert.equal(proof.confirmedPrefix, prefix);
    c.saved.now = end + 1;
  }
  const grant = approveGrant(await c.grant()), authority = JSON.parse(grant.authorityBytes);
  const epoch = c.saved.now, scheduler = createVirtualScheduler();
  let writes = 0, signs = 0, sends = 0, interRowWaits = 0, receiptSeen = false;
  const events = [];
  const event = (phase, minimumFloorMs) => {
    const index = prefix + (phase === 'sign' ? signs : sends);
    const remainingPathMs = phase === 'private' ? 0 : requiredFundingRemaining(authority, index, { phase });
    events.push({ phase, minimumFloorMs, remainingPathMs, floorMs: Math.max(minimumFloorMs, remainingPathMs),
      rpcWaves: scheduler.now, durableCalls: writes, signatures: signs, interRowWaits });
  };
  c.saved.onAttempt = c.saved.onJournal = async () => { writes++; };
  c.saved.onLoad = async () => event('private', 300000); // controller's stronger private-input floor
  c.saved.onSign = async () => { event('sign', 120000); signs++; };
  const result = await execute({ ...grant, clock: () => epoch + scheduler.now,
    confirmationOptions: { pollMs: 1, timeoutMs: 1000 },
    rpc: async (method, params) => {
      if (method === 'eth_sendRawTransaction') { event('dispatch', 30000); sends++; }
      if (method === 'eth_getTransactionReceipt' && sends === 1 && !receiptSeen) {
        receiptSeen = true; interRowWaits++;
      }
      await scheduler.wait(1);
      return grant.rpc(method, params);
    } });
  assert.equal(result.confirmedPrefix, Math.floor(prefix / 2) * 2 + 2);
  return { prefix, toPrefix: result.confirmedPrefix, events };
}

/** Conditional capability horizon; not receipt-completion time or a latency bound.
 * Every omitted post-grant cost must be supplied explicitly before any feasibility claim.
 */
export function compareTiming(trace, { rpcMs, humanMs = 30000, loaderMs = 20000,
  durableMs = 3000, signingMs = 1000, inclusionK2PollingMs = 68000,
  omittedPostGrantMs = null, ownerMarginMs = null } = {}) {
  for (const value of [rpcMs, humanMs, loaderMs, durableMs, signingMs, inclusionK2PollingMs])
    assert(Number.isFinite(value) && value >= 0);
  for (const value of [omittedPostGrantMs, ownerMarginMs])
    assert(value === null || (Number.isFinite(value) && value >= 0));
  const constraints = trace.events.map(event => ({ ...event,
    requiredHorizonMs: humanMs + (event.phase === 'private' ? 0 : loaderMs)
      + event.rpcWaves * rpcMs + event.durableCalls * durableMs
      + event.signatures * signingMs + event.interRowWaits * inclusionK2PollingMs + event.floorMs }));
  const enumeratedHorizonMs = Math.max(400000 + humanMs, ...constraints.map(c => c.requiredHorizonMs));
  const qualified = omittedPostGrantMs !== null && ownerMarginMs !== null;
  return { prefix: trace.prefix, toPrefix: trace.toPrefix, constraints, enumeratedHorizonMs,
    omittedPostGrantMs, ownerMarginMs,
    candidates: [480, 600, 720, 900].map(ttlSeconds => ({ ttlSeconds,
      availableHorizonMs: ttlSeconds * 1000,
      enumeratedSlackMs: ttlSeconds * 1000 - enumeratedHorizonMs,
      qualifiedSlackMs: qualified ? ttlSeconds * 1000 - enumeratedHorizonMs - omittedPostGrantMs - ownerMarginMs : null,
      operationalDisposition: 'NOT_ESTABLISHED_NOT_AUTHORITY' })) };
}

async function main(args) {
  assert(args.length === 2 && args[0] === '--output');
  const traces = [];
  for (let prefix = 0; prefix < 6; prefix++) traces.push(await traceFundingPrefix(prefix));
  const report = { format: 'sc10-timing-architecture-proposal-v1', policyStatus: 'UNAPPROVED_NON_EXECUTABLE',
    executionPolicy: 'UNCHANGED_V4_480_222', classification: 'CONDITIONAL_OFFLINE_MODEL_NOT_OPERATIONAL_GO',
    assumptions: { humanMs: 30000, loaderMs: 20000, durableMs: 3000, signingMs: 1000,
      inclusionK2PollingMs: 68000, omittedPostGrantMs: null, ownerMarginMs: null },
    omittedCosts: ['claim/history physical durability', 'authority/packet publication',
      'controller authorization/verification/selection', 'local CPU/I/O not in dependency waves',
      'RPC timeout/retry envelope beyond selected quantum'],
    traces, scenarios: [187.657, 267.3447759302325, 380.276402].map(rpcMs => ({ rpcMs,
      rows: traces.map(trace => compareTiming(trace, { rpcMs })) })) };
  await writeFile(args[1], JSON.stringify(report, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
  console.log(JSON.stringify({ output: resolve(args[1]), status: report.classification, prefixes: traces.length }));
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  main(process.argv.slice(2)).catch(error => { console.error(error); process.exitCode = 1; });
