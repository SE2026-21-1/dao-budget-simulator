import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import test from 'node:test';
import { Wallet, encryptKeystoreJson } from 'ethers';
import { detachedReject, preparePipeLoad, routeDelay } from './helpers/sc10-route-sample.mjs';

test('reject invalid delays and never truncate milliseconds', () => {
  for (const value of ['0', '-1', '1.2', '10000', '2e2', '']) assert.throws(() => routeDelay(value));
  assert.equal(routeDelay('235'), 235);
});

test('synthetic detached round trip refuses substituted replies and a spent load window', async () => {
  async function sample(change, remaining) {
    const input = new PassThrough(), output = new PassThrough();
    output.on('data', chunk => {
      const token = chunk.toString().match(/REJECT-[0-9a-f]{6}|[0-9a-f]{128}/)?.[0];
      if (token && /type |Paste:/.test(chunk)) setImmediate(() => input.write(change(token) + '\n'));
    });
    return detachedReject('fixture', remaining, input, output);
  }
  assert.ok(await sample(x => x, () => 2000) > 0);
  await assert.rejects(sample(x => x.length === 128 ? '0'.repeat(128) : x, () => 2000), /INVALID_TEST_RESPONSE/);
  let left = 2001;
  await assert.rejects(sample(x => x, () => (left -= 1000)), /INSUFFICIENT_OPERATOR_MARGIN/);
});

for (const [stage, role] of [['FUNDING', 'deployer'], ['BOOTSTRAP', 'funding']])
  test(`${stage}: synthetic FD4 loader accepts target and rejects wrong store`, async t => {
    const directory = await mkdtemp('/tmp/sc10-route-test-');
    t.after(() => rm(directory, { recursive: true }));
    const wallet = Wallet.createRandom(), path = join(directory, 'test.json');
    const store = await encryptKeystoreJson({ address: wallet.address, privateKey: wallet.privateKey },
      'SC10_PUBLIC_SYNTHETIC_ONLY', { scrypt: { N: 8192, r: 8, p: 1 } });
    await writeFile(path, store, { mode: 0o600 });
    const load = await preparePipeLoad(directory, stage, role, wallet.address, path);
    load();
    await writeFile(path, '{}');
    assert.throws(load);
  });
