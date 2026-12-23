import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { approvedRoute } from '../scripts/sc10_m1_launcher.mjs';

const runner = fileURLToPath(new URL('../scripts/sc10_m1_provider_probe.mjs', import.meta.url));
test('no default invocation, old grant, debug environment or piped credential permits a POST', () => {
  for (const [args, env, reason] of [
    [[], {}, 'INACTIVE'], [['--approved-tv4'], {}, 'INACTIVE'],
    [['--tv4-authorized-once'], {}, 'INACTIVE'],
    [['--tv4-m1-v2-once'], { DEBUG: '1' }, 'UNSAFE_RUNTIME'],
    [['--tv4-m1-v2-once'], {}, 'TTY_REQUIRED'],
  ]) {
    const child = spawnSync(process.execPath, [runner, ...args], { encoding: 'utf8', env, input: 'discarded-marker' });
    assert.equal(child.status, 1);
    const report = JSON.parse(child.stdout);
    assert.deepEqual([report.posts, report.observed, report.unknownDebt], [0, reason, false]);
    assert.doesNotMatch(child.stdout + child.stderr, /discarded-marker/);
  }
});

test('only one exact TLS origin, route and key component; no override or URL tricks', () => {
  const url = 'https://eth-sepolia.g.alchemy.com/v2/synthetic';
  assert.equal(approvedRoute(url), true);
  for (const route of [url.replace('https:', 'http:'), url.replace('sepolia', 'mainnet'), url.replace('eth-', 'user@eth-'),
    url.replace('.com', '.com.example'), url + '?query', url + '#fragment', url + '/another', url + '\n', url + '%2F'])
    assert.equal(approvedRoute(route), false);
});

test('process death cannot reopen the same operator claim', () => {
  const cwd = mkdtempSync(join(tmpdir(), 'm1-claim-'));
  const launcher = new URL('../scripts/sc10_m1_launcher.mjs', import.meta.url);
  const run = () => spawnSync(process.execPath, ['--input-type=module', '-e',
    `import { claimRun } from '${launcher}'; claimRun();`], { cwd, env: {}, encoding: 'utf8' });
  try {
    assert.equal(run().status, 0);
    const marker = readFileSync(join(cwd, 'm1.consumed'), 'utf8');
    assert.match(run().stderr, /EEXIST/);
    assert.equal(readFileSync(join(cwd, 'm1.consumed'), 'utf8'), marker);
  } finally { rmSync(cwd, { recursive: true }); }
});
