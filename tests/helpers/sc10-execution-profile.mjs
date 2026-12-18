// Standalone offline benchmark, Node 24.15.0. No upstream, operator inputs or real keys.
import assert from 'node:assert/strict';
import { AsyncLocalStorage } from 'node:async_hooks';
import { registerHooks } from 'node:module';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const root = new URL('../../', import.meta.url);
const scopes = new AsyncLocalStorage();
const round = n => Math.round(n * 1000) / 1000;
let active;
function meter(authority) {
  const expires = authority && Date.parse(JSON.parse(authority).expiresAt);
  const start = performance.now(), cpu = process.cpuUsage();
  let rpc = 0, http = 0, waves = 0, nextWave = true;
  const functions = {}, gates = [], methods = {};
  const stat = name => functions[name] ??= { count: 0, rpc: 0, waves: 0, ms: 0 };
  function snapshot() {
    const usage = process.cpuUsage(cpu);
    return { rpc, http, waves, wallMs: round(performance.now() - start), cpuMs: round((usage.user + usage.system) / 1000) };
  }
  function detail() {
    const copy = structuredClone(functions);
    for (const item of Object.values(copy)) item.ms = round(item.ms);
    return { ...snapshot(), functions: copy, methods: { ...methods } };
  }
  return {
    detail, gates, post() { http++; },
    gate(name) { const s = snapshot(); gates.push([name, s.rpc, s.waves, s.wallMs, expires - Date.now()]); },
    invoke(name, fn, args) {
      const slot = stat(name), then = performance.now(); slot.count++;
      const done = () => { slot.ms += performance.now() - then; };
      const result = scopes.run([...(scopes.getStore() ?? []), name], () => fn(...args));
      if (result instanceof Promise) return result.finally(done);
      done(); return result;
    },
    async call(send, method, params) {
      const first = nextWave;
      if (first) { waves++; nextWave = false; }
      const path = scopes.getStore() ?? ['other'];
      for (const key of path) { const slot = stat(key); slot.rpc++; if (first) slot.waves++; }
      rpc++; methods[method] = (methods[method] ?? 0) + 1;
      if (method === 'eth_sendRawTransaction') { this.gate('dispatch'); this.dispatch = detail(); }
      try { return await send(method, params); } finally { if (first) nextWave = true; }
    },
  };
}

// Add measurement boundaries only to the helper in this disposable process. No
// rewrite of the pinned deployment source, RPC answers, guards or clock.
const observed = ['campaignProof', 'fundingCampaignProof', 'fundingPrerequisite', 'receiptProof', 'reobservePrefix',
  'campaignAccounting', 'fundingAccounting', 'actors', 'chainGate', 'fee', 'estimate', 'emptyCreations',
  'auditBootstrapPrefix', 'canonicalHistory', 'observeState', 'signedReceipt'];
globalThis.sc10Measure = (name, fn, ...args) => active ? active.invoke(name, fn, args) : fn(...args);
globalThis.sc10Gate = name => active?.gate(name);
const instrumented = new Set();
registerHooks({ load(url, context, next) {
  const result = next(url, context);
  if (!url.startsWith(root.href)) return result;
  const path = url.slice(root.href.length);
  if (path === 'tests/sc10-bootstrap-continuation-fork.test.mjs') {
    // Reuse the same private fixture without registering unrelated node:test cases.
    const source = result.source.toString().split("test('Option C:")[0];
    assert.ok(source.includes('async function campaign(') && !source.includes("test('"));
    return { ...result, source: source + '\nexport { campaign };' };
  }
  if (!['scripts/sc10_case_bootstrap.mjs', 'scripts/sc10_case_execution.mjs'].includes(path)) return result;
  let source = result.source.toString();
  for (const name of observed) {
    source = source.replace(new RegExp(`^(async )?function ${name}\\(`, 'm'), (_, async = '') => {
      instrumented.add(name);
      return `function ${name}(...args) { return sc10Measure('${name}', measured_${name}, ...args); }\n${async}function measured_${name}(`;
    });
  }
  source = source.replace(/const (executionAudit|observeActors) = async /g, (_, name) =>
    `const ${name} = (...args) => sc10Measure('${name}', measured_${name}, ...args); const measured_${name} = async `)
    .replaceAll('await checkSepoliaRoles(', "await sc10Measure('checkSepoliaRoles', checkSepoliaRoles, ")
    .replaceAll('await gate();', 'await gate(); sc10Gate(phase);')
    .replaceAll('await own.store.claim(', "await sc10Measure('claim', own.store.claim.bind(own.store), ");
  return { ...result, source };
} });

const { createOfflineCase, buildSyntheticCase } = await import('./sc10-case-fork.mjs');
const { fundingCampaign, encode, noAuthority } = await import('./sc10-funding-continuation-fork.mjs');
const { campaign } = await import('../sc10-bootstrap-continuation-fork.test.mjs');
const { PROFILE_TTL480 } = await import('../../scripts/sc10_authority_policy.mjs');
const { copyFundingCampaignEvidenceBytes } = await import('../../scripts/sc10_case_execution.mjs');
assert.deepEqual(instrumented, new Set(observed));
const helperSha = '02c19b9da2c3ad238d1c51faaad681ac7a9d0ef4';
const fetchLocal = globalThis.fetch;
globalThis.fetch = (url, init) => {
  assert.equal(new URL(url).hostname, '127.0.0.1');
  active?.post(); return fetchLocal(url, init);
};
const fork = await createOfflineCase();
const raw = fork.rpc;
fork.rpc = (method, params) => active ? active.call(raw, method, params) : raw(method, params);
async function measure(run, stage, ends) {
  let proof;
  for (const end of ends) {
    const segment = await run.grant();
    assert.equal(segment.toPrefix, end);
    const o = segment.options;
    delete o.clock;
    const claim = o.store.claim, load = o.loadSigner;
    o.store = { ...o.store, claim: async input => {
      active.gate('claim');
      const lease = await claim(input), wrapped = { ...lease };
      for (const key of ['persistJournal', 'persistAttempt', 'finish'])
        wrapped[key] = (...args) => active.invoke(key, lease[key].bind(lease), args);
      return wrapped;
    } };
    o.loadSigner = async (...args) => {
      active.gate('private'); const sign = await load(...args);
      return (...values) => { active.gate('sign'); return sign(...values); };
    };
    active = meter(segment.authorityBytes);
    await segment.execute();
    const execution = active.detail(), { gates, dispatch } = active;
    assert.equal(segment.stats.sends, end - segment.fromPrefix);
    active = meter();
    proof = await run.reconcile();
    const reconcile = active.detail(); active = undefined;
    noAuthority(proof); assert.equal(proof.confirmedPrefix, end, proof.errorCode);
    console.log(JSON.stringify({ segment: `${stage}${segment.fromPrefix}-${end}`, dispatch, execution, reconcile, gates }));
  }
  assert.equal(proof.status, 'COMPLETE_K2'); return proof;
}
try {
  const fixture = await buildSyntheticCase(fork, PROFILE_TTL480);
  const digest = value => createHash('sha256').update(value).digest('hex');
  const files = ['case_execution', 'case_bootstrap', 'independent_reads', 'authority_policy'];
  console.log(JSON.stringify({ node: process.versions.node, source: fork.report.source,
    hashes: Object.fromEntries(files.map(k => [k, digest(readFileSync(new URL(`scripts/sc10_${k}.mjs`, root)))])),
    operations: digest(JSON.stringify([fixture.profile.funding, fixture.profile.bootstrap])) }));
  const funding = await fundingCampaign(fork, fixture, 'option-funding', { helperSha });
  const funded = await measure(funding, 'F', [2, 4, 6]);
  const evidence = JSON.parse(copyFundingCampaignEvidenceBytes(encode(funded.fundingEvidence)));
  const bootstrap = await campaign(fork, fixture, evidence, 'option-bootstrap', { helperSha });
  await measure(bootstrap, 'B', [5, 10, 15, 17]);
  assert.equal(fork.report.sends.length, 23); assert.equal(fork.report.remoteMutations, 0);
  console.log(JSON.stringify({ local: fork.report.sends.length, remote: fork.report.remoteMutations }));
} finally { await fork.close(); }
