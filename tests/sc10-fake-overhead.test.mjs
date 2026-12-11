import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chmod, lstat, mkdtemp, readdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { Wallet } from 'ethers';

const script = new URL('../scripts/sc10_measure_fake_overhead.mjs', import.meta.url);
const roles = ['deployer', 'funding', 'A', 'B', 'C', 'D'];
const password = 'SC10_PUBLIC_FAKE_ONLY_NOT_A_CUSTODY_PASSWORD';
const scratch = async () => (await readdir('/tmp')).filter(name => name.startsWith('sc10-public-fake-overhead-')).sort();
async function run(args) {
  const child = spawn(process.execPath, [script.pathname, ...args], {
    cwd: new URL('../', import.meta.url),
    env: { PATH: '/usr/bin:/bin', LANG: 'C', LC_ALL: 'C', TZ: 'UTC' }, stdio: ['ignore', 'pipe', 'pipe'],
  });
  let out = '', err = '';
  child.stdout.on('data', bytes => out += bytes); child.stderr.on('data', bytes => err += bytes);
  const exit = await new Promise((resolve, reject) => { child.once('error', reject); child.once('close', resolve); });
  return { exit, out, err };
}
function noLeak(result) {
  for (const text of [result.out, result.err]) {
    assert(!text.includes(password)); assert(!text.includes('/tmp/sc10-public-fake-overhead-'));
    for (let i = 0; i < roles.length; i++) assert(!text.includes(new Wallet('0x' + BigInt(i + 101).toString(16).padStart(64, '0')).privateKey.slice(2)));
    assert(!/"(?:privateKey|mnemonic|ciphertext|mac|serialized|raw|rawTransaction|password)"\s*:/.test(text));
    // No serialized signed transaction or other long hex blob is public output.
    assert(!/0x[0-9a-fA-F]{130,}/.test(text));
  }
}
test('fake overhead rejects external inputs and unbounded or malformed profiles before creating scratch', async () => {
  const before = await scratch();
  for (const args of [
    ['--keystore', '/unopened/real-wallet.json'], ['--config', '/unopened/config.json'],
    ['--key', 'do-not-read'], ['--password', 'do-not-read'], ['--authority', '/unopened/authority.json'],
    ['--rpc', 'https://must-not-connect.invalid'], ['--scratch', '/unopened'],
    ['--profile', 'production'], ['--profile', '../../wallet'], ['--profile'],
    ['--profile', 'smoke', '--profile', 'calibration'], ['--output', '/unopened/report.json'],
    ['--fake-worker', '/unopened/real-wallet.json', 'smoke'],
    ['--fake-worker', 'FUNDING', 'smoke', '/unopened/config.json'],
  ]) {
    const result = await run(args); assert.equal(result.exit, 1);
    assert.equal(result.out, ''); assert.match(result.err, /^FAKE_OVERHEAD_(?:REJECTED_OR_FAILED|WORKER_FAILED)\n$/); noLeak(result);
  }
  assert.deepEqual(await scratch(), before);
});
test('fake overhead refuses existing outputs and symlinks without modifying their targets', async t => {
  const root = await mkdtemp('/tmp/sc10-fake-overhead-safety-'); await chmod(root, 0o700);
  const token = root.split('/').at(-1).toLowerCase();
  const existing = `/tmp/sc10-fake-overhead-${token}-existing.json`, link = `/tmp/sc10-fake-overhead-${token}-link.json`;
  t.after(async () => { await rm(existing, { force: true }); await rm(link, { force: true }); await rm(root, { recursive: true, force: true }); });
  await writeFile(existing, 'unchanged\n', { mode: 0o600 });
  const target = root + '/private.json'; await writeFile(target, 'private-target-unchanged\n', { mode: 0o600 }); await symlink(target, link);
  const before = await scratch();
  for (const output of [existing, link]) { const result = await run(['--output', output]); assert.equal(result.exit, 1); assert.equal(result.out, ''); noLeak(result); }
  assert.equal(await readFile(existing, 'utf8'), 'unchanged\n'); assert.equal(await readFile(target, 'utf8'), 'private-target-unchanged\n');
  assert((await lstat(link)).isSymbolicLink()); assert.deepEqual(await scratch(), before);
});
test('public fake smoke uses actual FD3 loader with one/six identities, emits no secrets and cleans scratch', async t => {
  const root = await mkdtemp('/tmp/sc10-fake-overhead-report-');
  const output = `/tmp/sc10-fake-overhead-${root.split('/').at(-1).toLowerCase()}.json`;
  t.after(async () => { await rm(output, { force: true }); await rm(root, { recursive: true, force: true }); });
  const before = await scratch(), result = await run(['--profile', 'smoke', '--output', output]);
  assert.equal(result.exit, 0, result.err); assert.equal(result.err, ''); noLeak(result);
  assert.equal(await readFile(output, 'utf8'), result.out); assert.equal((await lstat(output)).mode & 0o7777, 0o600);
  const report = JSON.parse(result.out);
  assert.equal(report.disposition, 'TIMING_NO_GO'); assert.equal(report.profile, 'smoke');
  assert.equal(report.targetHostEquivalence, 'UNCONFIRMED_REQUIRES_OPERATOR_RUN_AND_REVIEW');
  assert.equal(report.persistenceEquivalence, 'NON_EQUIVALENT_OWNED_SCRATCH_SURROGATE_NOT_PRODUCTION_STORE');
  assert.deepEqual(report.samples.map(sample => sample.stage), ['FUNDING1', 'BOOTSTRAP6']);
  for (const sample of report.samples) {
    const expectedRoles = sample.stage === 'FUNDING1' ? ['deployer'] : roles;
    assert.equal(sample.privateIoAndDecrypt.filesRead, expectedRoles.length + 1);
    assert.equal(sample.privateIoAndDecrypt.decryptCount, expectedRoles.length);
    assert.deepEqual(sample.signatures.map(signature => signature.role), expectedRoles);
    for (const signature of sample.signatures) {
      const expected = new Wallet('0x' + BigInt(roles.indexOf(signature.role) + 101).toString(16).padStart(64, '0')).address;
      assert.equal(signature.from, expected); assert.equal(signature.chainId, '31337'); assert.equal(signature.verified, true);
      assert(Number.isFinite(signature.signMs) && signature.signMs >= 0);
    }
    assert(sample.preparationMs >= 0); assert(sample.privateIoAndDecrypt.decryptMs >= 0);
    assert(Number.isFinite(sample.syntheticLoaderWallMs) && sample.syntheticLoaderWallMs >= sample.privateIoAndDecrypt.decryptMs);
    assert(Number.isFinite(sample.syntheticChildWallMs) && sample.syntheticChildWallMs >= sample.syntheticLoaderWallMs);
    assert.equal(sample.scratchRemoved, true); assert.equal(sample.scratchFilesystem.directoryMode, '0700'); assert.equal(sample.scratchFilesystem.fileMode, '0600');
    assert.deepEqual(sample.persistenceSurrogate.map(item => item.byteLength), [4096, 65536]);
    for (const item of sample.persistenceSurrogate) for (const key of ['openMs', 'writeMs', 'fileFsyncMs', 'closeMs', 'renameMs', 'directoryFsyncMs', 'totalMs']) assert(Number.isFinite(item[key]) && item[key] >= 0);
  }
  assert(report.exclusions.includes('HUMAN FD3 password delivery/read/wait'));
  assert.match(report.provenance.sourceHashes['scripts/sc10_case_signers.mjs'], /^[0-9a-f]{64}$/);
  assert.deepEqual(await scratch(), before);
});
