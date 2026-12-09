import assert from 'node:assert/strict';
import fs, { constants } from 'node:fs';
import { chmod, lstat, mkdtemp, open, readFile, rename, rm, statfs } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { availableParallelism, cpus, release } from 'node:os';
import { syncBuiltinESMExports } from 'node:module';
import { fileURLToPath } from 'node:url';
import { Wallet, Transaction, encryptKeystoreJson, version as ethersVersion } from 'ethers';

// These identities and this password are PUBLIC TEST DATA, never usable custody material.
const ROLES = ['deployer', 'funding', 'A', 'B', 'C', 'D'];
const PASSWORD = 'SC10_PUBLIC_FAKE_ONLY_NOT_A_CUSTODY_PASSWORD';
const SOURCE = 'e17ef61a8a51518005c38b0808cdc06fe7a68bbf';
const PROFILES = Object.freeze({
  smoke: Object.freeze({ samplesPerStage: 1, scrypt: { N: 1024, r: 8, p: 1 } }),
  calibration: Object.freeze({ samplesPerStage: 3, scrypt: { N: 16384, r: 8, p: 1 } }),
});
const SCRIPT = fileURLToPath(import.meta.url);
const clock = () => process.hrtime.bigint();
const elapsed = start => Number(clock() - start) / 1e6;
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const fakeWallet = i => new Wallet('0x' + BigInt(i + 101).toString(16).padStart(64, '0'));
const context = () => ({
  profile: { caseId: 'public-fake-overhead-only', owner: 'PUBLIC_FAKE_ONLY' },
  accountsSha256: 'a'.repeat(64),
  accounts: Object.fromEntries(ROLES.map((role, i) => [role, fakeWallet(i).address])),
});
function options(args) {
  const result = { profile: 'smoke' }, seen = new Set();
  for (let i = 0; i < args.length; i += 2) {
    const flag = args[i], value = args[i + 1];
    assert(['--profile', '--output'].includes(flag) && value && !seen.has(flag));
    seen.add(flag); result[flag.slice(2)] = value;
  }
  assert(Object.hasOwn(PROFILES, result.profile));
  // No arbitrary input/output paths, scratch roots, keys, configs, RPCs or authority arguments.
  if (result.output !== undefined) assert(/^\/tmp\/sc10-fake-overhead-[a-z0-9-]+\.json$/.test(result.output));
  return result;
}
async function createPrivate(path, bytes) {
  const handle = await open(path, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600);
  try { await handle.chmod(0o600); await handle.writeFile(bytes); } finally { await handle.close(); }
}
async function prepare(root, stage, profile) {
  const ctx = context(), signers = {}, roles = stage === 'FUNDING' ? ['deployer'] : ROLES;
  for (const role of roles) {
    const wallet = fakeWallet(ROLES.indexOf(role)), path = `${root}/${role}.json`;
    const store = await encryptKeystoreJson({ address: wallet.address, privateKey: wallet.privateKey }, PASSWORD, { scrypt: profile.scrypt });
    await createPrivate(path, store); signers[role] = { path };
  }
  const configPath = `${root}/config.json`;
  await createPrivate(configPath, JSON.stringify({
    format: 'dao-budget-sc10-case-signers-v1', caseId: ctx.profile.caseId, owner: ctx.profile.owner,
    deploymentSource: SOURCE, accountsSha256: ctx.accountsSha256, signers,
  }));
  return { ctx, configPath, roles };
}
async function denyNetwork() {
  const denied = () => { throw new Error('FAKE_ONLY_NETWORK_DENIED'); };
  globalThis.fetch = denied;
  const net = await import('node:net'), tls = await import('node:tls');
  const http = await import('node:http'), https = await import('node:https'), dgram = await import('node:dgram');
  net.default.Socket.prototype.connect = denied; tls.default.connect = denied;
  http.default.request = http.default.get = https.default.request = https.default.get = denied;
  dgram.default.createSocket = denied; syncBuiltinESMExports();
}
// Component timings exclude /proc/FD3. The separate loader wall metric includes
// import, validation and auto-fed synthetic FD3; it never models HUMAN input.
function instrumentPrivateIo(root) {
  const metrics = { metadataMs: 0, openMs: 0, statMs: 0, readMs: 0, closeMs: 0, filesRead: 0, decryptMs: 0, decryptCount: 0 };
  const restore = [];
  const replace = (object, name, wrapper) => {
    const original = object[name]; object[name] = wrapper(original);
    restore.push(() => { object[name] = original; });
  };
  const timed = async (name, action) => { const start = clock(); try { return await action(); } finally { metrics[name] += elapsed(start); } };
  const owned = path => typeof path === 'string' && (path === root || path.startsWith(root + '/'));
  for (const name of ['lstat', 'realpath', 'statfs']) replace(fs.promises, name, original => async (...args) =>
    owned(args[0]) ? timed('metadataMs', () => original(...args)) : original(...args));
  replace(fs.promises, 'open', original => async (...args) => {
    if (!owned(args[0])) return original(...args);
    const handle = await timed('openMs', () => original(...args));
    for (const [method, metric] of [['stat', 'statMs'], ['readFile', 'readMs'], ['close', 'closeMs']]) {
      const call = handle[method].bind(handle);
      handle[method] = (...values) => { if (method === 'readFile') metrics.filesRead++; return timed(metric, () => call(...values)); };
    }
    return handle;
  });
  replace(Wallet, 'fromEncryptedJson', original => async (...args) => {
    metrics.decryptCount++; return timed('decryptMs', () => original.apply(Wallet, args));
  });
  syncBuiltinESMExports();
  return { metrics, restore() { for (const undo of restore.reverse()) undo(); syncBuiltinESMExports(); } };
}
async function persistenceSurrogate(root, byteLength) {
  const metrics = { byteLength, openMs: 0, writeMs: 0, fileFsyncMs: 0, closeMs: 0, renameMs: 0, directoryFsyncMs: 0 };
  const time = async (name, action) => { const start = clock(); try { return await action(); } finally { metrics[name] += elapsed(start); } };
  const path = `${root}/surrogate-${byteLength}.json`, next = path + '.next';
  // A reservation and one atomic replacement, not a production store or journal operation.
  await createPrivate(path, '{}\n');
  const bytes = Buffer.alloc(byteLength, 0x20); bytes[0] = 0x7b; bytes[byteLength - 2] = 0x7d; bytes[byteLength - 1] = 0x0a;
  const start = clock();
  const handle = await time('openMs', () => open(next, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600));
  try {
    await time('writeMs', () => handle.writeFile(bytes));
    await time('fileFsyncMs', () => handle.sync());
  } finally { await time('closeMs', () => handle.close()); }
  await time('renameMs', () => rename(next, path));
  const directory = await open(root, constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW);
  try { await time('directoryFsyncMs', () => directory.sync()); } finally { await directory.close(); }
  metrics.totalMs = elapsed(start); return metrics;
}
async function worker(stage, profileName) {
  assert(process.platform === 'linux' && Number(process.versions.node.split('.')[0]) >= 24);
  await denyNetwork();
  const profile = PROFILES[profileName]; assert(profile && ['FUNDING', 'BOOTSTRAP'].includes(stage));
  let root, result;
  const stop = () => { void (root ? rm(root, { recursive: true, force: true }) : Promise.resolve()).finally(() => process.exit(1)); };
  const preparationStart = clock();
  try {
    root = await mkdtemp('/tmp/sc10-public-fake-overhead-'); await chmod(root, 0o700);
    process.once('SIGTERM', stop); process.once('SIGINT', stop);
    const { ctx, configPath, roles } = await prepare(root, stage, profile);
    const filesystem = await statfs(root);
    const preparationMs = elapsed(preparationStart);
    const instrumentation = instrumentPrivateIo(root);
    let sign;
    const loaderStart = clock();
    try {
      const { loadCaseSigner } = await import('./sc10_case_signers.mjs');
      sign = await loadCaseSigner({ context: ctx, stage, configPath });
    } finally { instrumentation.restore(); }
    const syntheticLoaderWallMs = elapsed(loaderStart);
    assert.equal(instrumentation.metrics.filesRead, roles.length + 1);
    assert.equal(instrumentation.metrics.decryptCount, roles.length);
    const signatures = [];
    for (const role of roles) {
      const from = ctx.accounts[role], start = clock();
      const raw = await sign({ from, to: from, type: 0, chainId: 31337n, nonce: 0, value: 0n, gasLimit: 21000n, gasPrice: 1n, data: '0x' });
      const signMs = elapsed(start), transaction = Transaction.from(raw);
      assert(transaction.isSigned() && transaction.from === from && transaction.chainId === 31337n);
      signatures.push({ role, from, chainId: '31337', signMs, verified: true });
    }
    result = {
      stage: stage === 'FUNDING' ? 'FUNDING1' : 'BOOTSTRAP6', preparationMs,
      syntheticLoaderWallMs,
      privateIoAndDecrypt: instrumentation.metrics, signatures,
      persistenceSurrogate: [await persistenceSurrogate(root, 4096), await persistenceSurrogate(root, 65536)],
      scratchFilesystem: { typeHex: '0x' + (Number(filesystem.type) >>> 0).toString(16), blockSize: filesystem.bsize, directoryMode: '0700', fileMode: '0600' },
    };
  } finally {
    process.removeListener('SIGTERM', stop); process.removeListener('SIGINT', stop);
    if (root) await rm(root, { recursive: true, force: true });
  }
  try { await lstat(root); throw new Error('FAKE_SCRATCH_NOT_REMOVED'); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  return { ...result, scratchRemoved: true };
}
async function child(stage, profile) {
  // Process substitution supplies an anonymous FIFO, as in the existing signer fixtures.
  // Its auto-fed public password is NOT a human/FD3-wait measurement.
  const code = 'exec "$@" 3< <(cat)';
  const childStart = clock();
  const child = spawn('/bin/bash', ['--noprofile', '--norc', '-c', code, 'sc10-public-fake', process.execPath, SCRIPT, '--fake-worker', stage, profile], {
    cwd: fileURLToPath(new URL('../', import.meta.url)),
    env: { PATH: '/usr/bin:/bin', LANG: 'C', LC_ALL: 'C', TZ: 'UTC' }, stdio: ['pipe', 'pipe', 'pipe'],
  });
  let stdout = '', tooLarge = false;
  const timer = setTimeout(() => child.kill('SIGTERM'), 120000);
  child.stdout.on('data', bytes => { if (stdout.length + bytes.length > 65536) { tooLarge = true; child.kill('SIGTERM'); } else stdout += bytes; });
  // Never forward raw child diagnostics, which might contain private-looking internals.
  child.stderr.resume(); child.stdin.on('error', () => {}); child.stdin.end(PASSWORD + '\n');
  try {
    const status = await new Promise((resolve, reject) => { child.once('error', reject); child.once('close', resolve); });
    assert.equal(status, 0); assert(!tooLarge);
    return { ...JSON.parse(stdout), syntheticChildWallMs: elapsed(childStart) };
  } finally { clearTimeout(timer); }
}
async function provenance() {
  const sourceHashes = {};
  for (const name of ['sc10_measure_fake_overhead.mjs', 'sc10_case_signers.mjs', 'sc10_case_profile.mjs', 'sepolia_public_json.mjs', 'governance_local.mjs', 'governance_sepolia.mjs']) {
    sourceHashes[`scripts/${name}`] = sha256(await readFile(new URL(name, import.meta.url)));
  }
  sourceHashes['package.json'] = sha256(await readFile(new URL('../package.json', import.meta.url)));
  sourceHashes['package-lock.json'] = sha256(await readFile(new URL('../package-lock.json', import.meta.url)));
  return {
    node: process.versions.node, ethers: ethersVersion, v8: process.versions.v8, openssl: process.versions.openssl, libuv: process.versions.uv,
    platform: process.platform, architecture: process.arch, kernelRelease: release(), cpuModel: cpus()[0]?.model ?? 'unavailable', availableParallelism: availableParallelism(),
    childEnvironment: { PATH: '/usr/bin:/bin', LANG: 'C', LC_ALL: 'C', TZ: 'UTC', nodeOptions: 'absent', threadpool: 'Node default' }, sourceHashes,
  };
}
async function main(args) {
  let output;
  try {
    const opt = options(args);
    assert(process.platform === 'linux' && Number(process.versions.node.split('.')[0]) >= 24);
    // Reserve before any work; an existing file or symlink is never opened or overwritten.
    if (opt.output) { output = await open(opt.output, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600); await output.chmod(0o600); }
    const samples = [];
    for (let i = 0; i < PROFILES[opt.profile].samplesPerStage; i++) for (const stage of ['FUNDING', 'BOOTSTRAP']) samples.push(await child(stage, opt.profile));
    const report = {
      format: 'dao-budget-sc10-public-fake-overhead-v1', disposition: 'TIMING_NO_GO', classification: 'FAKE_ONLY_PREPARATION_NOT_AUTHORITY_OR_ACCEPTANCE',
      targetHostEquivalence: 'UNCONFIRMED_REQUIRES_OPERATOR_RUN_AND_REVIEW', profile: opt.profile, parameters: PROFILES[opt.profile], clock: 'process.hrtime.bigint monotonic milliseconds',
      resourceBounds: {
        sequentialWorkers: 1, workerTimeoutSeconds: 120, workerStdoutLimitBytes: 65536,
        maxKeystoresPerWorker: 6, maxScryptCoreMemoryBytes: 128 * PROFILES[opt.profile].scrypt.N * PROFILES[opt.profile].scrypt.r,
        scryptCoreMemoryIsNotProcessRssBound: true, persistencePayloadBytes: [4096, 65536],
      },
      exclusions: ['human prompt/review/local selection', 'HUMAN FD3 password delivery/read/wait', 'authority time', 'RPC/inclusion/K2/polling', 'production fixed-root store'],
      loaderWallInterpretation: 'Observed actual loader import/validation/KDF/auto-fed public FD3 on generated fake inputs; not HUMAN latency, actual-wallet KDF equivalence or a bound',
      childWallInterpretation: 'Observed process launch through exit including fake input generation, loader, signatures, scratch persistence and cleanup; overlaps components and must not be added to them',
      persistenceEquivalence: 'NON_EQUIVALENT_OWNED_SCRATCH_SURROGATE_NOT_PRODUCTION_STORE',
      kdfLimits: 'Chosen public-fake scrypt profiles only; neither loader-supported maximum nor actual-wallet KDF bound or equivalence',
      provenance: await provenance(), samples,
    };
    const json = JSON.stringify(report, null, 2) + '\n';
    if (output) { await output.writeFile(json); await output.sync(); }
    process.stdout.write(json);
  } catch {
    process.stderr.write('FAKE_OVERHEAD_REJECTED_OR_FAILED\n'); process.exitCode = 1;
  } finally { if (output) await output.close(); }
}
if (process.argv[2] === '--fake-worker') {
  try {
    assert.equal(process.argv.length, 5);
    process.stdout.write(JSON.stringify(await worker(process.argv[3], process.argv[4])) + '\n');
  } catch { process.stderr.write('FAKE_OVERHEAD_WORKER_FAILED\n'); process.exitCode = 1; }
} else {
  await main(process.argv.slice(2));
}
