// Diagnostic-only module linking: execute unchanged source bytes, retain typed
// waiter causes before the engine sanitizes them. No production override/seam.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { performance } from 'node:perf_hooks';
import { setTimeout as pause } from 'node:timers/promises';
import { SourceTextModule, SyntheticModule } from 'node:vm';
import { mock } from 'node:test';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const subjects = Object.freeze({
  model: ['tests/sc10-latency-measurement.test.mjs', 'prefix2 model retains engine-produced fake history and exact persisted identities before dispatch'],
  ordering: ['tests/sc10-funding-read-latency.test.mjs', 'successful synthetic funding retains fee, per-identity receipt and private/durable ordering around independent groups'],
  prerequisite: ['tests/sc10-bootstrap-continuation.test.mjs', 'F85 expired funding status cannot bypass partial, unknown, K2, identity or canonical receipt proof'],
});
const sourceFiles = ['scripts/sc10_case_execution.mjs', 'scripts/governance_sepolia.mjs', 'scripts/receipt.mjs',
  'scripts/sc10_measure_funding_latency.mjs', 'tests/helpers/sc10-funding-synthetic.mjs', ...Object.values(subjects).map(([path]) => path)];
const sha = value => createHash('sha256').update(value).digest('hex');
export async function adjudicateCase(subject, mode) {
  assert(Object.hasOwn(subjects, subject), 'UNKNOWN_DIAGNOSTIC_SUBJECT');
  assert(['observed', 'delayed-response'].includes(mode), 'UNKNOWN_DIAGNOSTIC_MODE');
  assert.equal(typeof SourceTextModule, 'function', 'RUN_WITH_EXPERIMENTAL_VM_MODULES');
  const [testPath, name] = subjects[subject], registered = [], hooks = [], cache = new Map();
  const waiterErrors = [], responses = new Set(); let injected = false, waiterCalls = 0;
  const instrumented = new Set(['scripts/sc10_case_execution.mjs', 'scripts/governance_sepolia.mjs',
    'scripts/sc10_measure_funding_latency.mjs', testPath].map(path => pathToFileURL(resolve(root, path)).href));
  const receiptURL = pathToFileURL(resolve(root, 'scripts/receipt.mjs')).href;
  async function synthetic(identifier, namespace) {
    const names = Object.keys(namespace);
    return new SyntheticModule(names, function () { for (const key of names) this.setExport(key, namespace[key]); }, { identifier });
  }
  async function fetchModule(identifier) {
    if (cache.has(identifier)) return cache.get(identifier);
    const pending = (async () => {
      if (identifier === 'node:test') {
        const original = await import('node:test');
        const register = (title, ...args) => registered.push({ name: title, run: args.findLast(value => typeof value === 'function') });
        return synthetic(identifier, { ...original, default: register, test: register, beforeEach: fn => hooks.push(fn) });
      }
      if (identifier === receiptURL) {
        const original = await import(identifier);
        return synthetic(identifier, { ...original, waitForReceipt: async (rpc, hash, options) => {
          waiterCalls++; const start = performance.now();
          try {
            return await original.waitForReceipt((method, params) => {
              const response = (async () => {
                // A controlled awaited fake response, not an altered deadline.
                if (mode === 'delayed-response' && !injected) { injected = true; await pause(25); }
                return rpc(method, params);
              })();
              responses.add(response); response.then(() => responses.delete(response), () => responses.delete(response));
              return response;
            }, hash, options);
          } catch (error) {
            const code = ['RECEIPT_TIMEOUT', 'RECEIPT_RPC_ERROR', 'RECEIPT_STATUS_MISMATCH'].includes(error.code) ? error.code : 'OTHER_WAITER_ERROR';
            waiterErrors.push({ code, timeoutMs: options.timeoutMs, elapsedMs: Math.round((performance.now() - start) * 1000) / 1000 });
            throw error;
          }
        } });
      }
      if (!instrumented.has(identifier)) return synthetic(identifier, await import(identifier));
      const source = await readFile(fileURLToPath(identifier), 'utf8');
      return new SourceTextModule(source, { identifier, initializeImportMeta: meta => { meta.url = identifier; },
        importModuleDynamically: async (specifier, referring) => {
          const imported = await fetchModule(specifier.startsWith('.') ? new URL(specifier, referring.identifier).href : specifier);
          if (imported.status === 'unlinked') await imported.link(linker);
          if (imported.status === 'linked') await imported.evaluate();
          return imported;
        } });
    })();
    cache.set(identifier, pending); return pending;
  }
  const linker = (specifier, referring) => fetchModule(specifier.startsWith('.') ? new URL(specifier, referring.identifier).href : specifier);
  const module = await fetchModule(pathToFileURL(resolve(root, testPath)).href);
  await module.link(linker); await module.evaluate();
  const target = registered.find(item => item.name === name); assert(target?.run, 'EXACT_CASE_NOT_REGISTERED');
  const start = performance.now(); let failure = null;
  try {
    for (const hook of hooks) await hook({ mock });
    await target.run({ mock });
  } catch (error) {
    failure = { code: ['CASE_OPERATION_FAILED', 'ERR_ASSERTION'].includes(error.code) ? error.code : 'OTHER_CASE_ERROR',
      phase: error.failureEvidence?.phase ?? null };
  } finally {
    // A waiter timeout does not cancel an already-started fake response.
    await Promise.allSettled([...responses]); mock.restoreAll();
  }
  const expectedFault = mode === 'delayed-response';
  const adjudicated = expectedFault ? injected && waiterErrors.some(error => error.code === 'RECEIPT_TIMEOUT' && error.timeoutMs === 10) && failure !== null : failure === null;
  return { subject, testPath, name, mode, outcome: expectedFault ? (adjudicated ? 'EXPECTED_CONTROLLED_TIMEOUT' : 'CONTROL_DID_NOT_MATCH')
    : failure ? 'OBSERVED_FAILURE' : 'OBSERVED_PASS', adjudicated, waiterCalls, waiterErrors, failure,
    elapsedMs: Math.round((performance.now() - start) * 1000) / 1000, startedFakeResponsesDrained: responses.size === 0,
    note: 'Typed causes captured at unchanged waiter boundary; no secret, signed bytes, hash or RPC params retained.' };
}
export async function runAdjudication() {
  const hashes = Object.fromEntries(await Promise.all(sourceFiles.map(async path => [path, sha(await readFile(resolve(root, path)))])));
  const cases = [];
  for (const subject of Object.keys(subjects)) {
    cases.push(await adjudicateCase(subject, 'observed'));
    cases.push(await adjudicateCase(subject, 'delayed-response'));
  }
  for (const [path, digest] of Object.entries(hashes)) assert.equal(sha(await readFile(resolve(root, path))), digest, 'SOURCE_CHANGED_DURING_DIAGNOSTIC');
  return { format: 'sc10-local-failure-adjudication-v1', status: 'TIMING_NO_GO', sourceHashes: hashes, cases,
    historicalDisposition: 'Original sanitized logs cannot retrospectively identify their precise cause. Controlled typed timeout reproduces the failure class; later passes do not erase originals or prove no flakiness.',
    authorityClockAndReceiptClockSeparate: true, productionSourceModified: false, timeoutOrAssertionChanged: false };
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    assert(process.argv.length === 4 && process.argv[2] === '--output', 'USAGE: node --experimental-vm-modules adjudicate.mjs --output NEW_JSON');
    const output = process.argv[3];
    const result = await runAdjudication();
    await writeFile(output, JSON.stringify(result, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
    console.log(JSON.stringify({ status: result.status, cases: result.cases.map(({ subject, mode, outcome }) => ({ subject, mode, outcome })), output }));
    if (!result.cases.every(item => item.adjudicated)) process.exitCode = 1;
  } catch { console.error('SYNTHETIC_ADJUDICATION_FAILED'); process.exitCode = 1; }
}
