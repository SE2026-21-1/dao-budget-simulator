// Run as a standalone process. Only deterministic public fixtures, never a live endpoint.
import assert from 'node:assert/strict';
import { setImmediate as turn } from 'node:timers/promises';
import { createHash } from 'node:crypto';
import { campaignFixture } from './sc10-bootstrap-synthetic.mjs';
import { fundingFixture } from './sc10-funding-synthetic.mjs';
import { readonlyRpc } from '../../scripts/sc10_case_cli.mjs';
import { executeFundingSegment, reconcileFundingCampaign, reconcileBootstrapCampaign } from '../../scripts/sc10_case_execution.mjs';

const bump = (counts, key) => { counts[key] = (counts[key] ?? 0) + 1; };
async function profile(segment, options, reconcile, prefix) {
  const methods = {}, modules = {}, repeats = {}, transactions = {}, waveStarts = {};
  const identities = new Set(), requests = [];
  let posts = 0, waves = 0, barrier, nextMethod;
  // Equal service time: simultaneous POSTs finish on one event-loop turn. Count
  // dependencies, not JS CPU time, and serve each batch in reverse response order.
  globalThis.fetch = async (_, { body }) => {
    posts++;
    const wire = JSON.parse(body);
    if (!barrier) {
      waves++;
      bump(waveStarts, nextMethod);
      barrier = turn().then(() => { barrier = undefined; });
    }
    await barrier;
    const answer = async ({ id, method, params }) => ({ jsonrpc: '2.0', id, result: await options.rpc(method, params) });
    const result = Array.isArray(wire) ? await Promise.all(wire.reverse().map(answer)) : await answer(wire);
    return { ok: true, json: async () => result };
  };
  const transport = readonlyRpc();
  const rpc = (method, params = []) => {
    const identity = JSON.stringify([method, params]);
    if (identities.has(identity)) bump(repeats, method);
    identities.add(identity);
    requests.push(identity);
    bump(methods, method);
    const frame = new Error().stack.split('\n').slice(2).find(line => line.includes('/scripts/') && !line.includes('at file:') && !line.includes('at async file:'));
    bump(modules, frame?.match(/\/scripts\/([\w-]+)\.mjs/)?.[1] ?? 'adapter');
    if (method === 'eth_getTransactionByHash' || method === 'eth_getTransactionReceipt') {
      const counts = transactions[params[0]] ??= {};
      bump(counts, method);
    }
    nextMethod = method;
    return transport(method, params);
  };
  const start = performance.now();
  const result = await reconcile({ ...options, rpc });
  const localMs = Math.round(performance.now() - start);
  assert.ok(['COMPLETE_K2', 'PREFIX_K2_REVIEWABLE'].includes(result.status), result.errorCode ?? result.status);
  assert.equal(result.confirmedPrefix, prefix);
  const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
  return { segment, calls: requests.length, posts, waves, localMs, methods, modules, repeats, waveStarts,
    byTransaction: Object.values(transactions), sourceAudits: result.proof?.bootstrapProof?.sourceAudits?.length ?? 0,
    requestsSha256: digest(requests.sort()), proofSha256: digest(result),
    modeledRpcMs: Object.fromEntries([25, 50, 100, 250].map(ms => [ms, waves * ms])) };
}

const rows = [], funding = fundingFixture(2);
let now = Date.parse('2026-12-05T10:00:00Z');
Date.now = () => now++;
for (const end of [2, 4, 6]) {
  await executeFundingSegment(await funding.grant()); // in-memory fixture only, outside measurement
  assert.equal(funding.saved.sends, end);
  rows.push(await profile(`F${end - 2}-${end}`, funding.options, reconcileFundingCampaign, end));
}
let from = 0;
for (const end of [5, 10, 15, 17]) {
  const { options } = await campaignFixture(end);
  rows.push(await profile(`B${from}-${end}`, options, reconcileBootstrapCampaign, end));
  from = end;
}
console.log(JSON.stringify(rows, null, 2));
