import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { rehearse } from './helpers/sc10-academic-anvil.mjs';

test('SIGNED before transport: durable restart cannot resend an unknown hash', async () => {
  const result = await rehearse({ stopAfterSign: true });
  assert.equal(result.status, 'SIGNED_UNKNOWN_HOLD');
  assert.equal(result.sends, 0);
});

test('23 actual inclusions, moving heads, durable lost-ACK recovery, grants, final seed and export', async t => {
  const report = await rehearse({ faults: true });
  t.diagnostic(report.directory);
  assert.equal(report.sends, 23);
  assert.deepEqual(report.audits.map(a => a.count), [1, 6, 11, 16, 17, 18, 22, 23]);
  assert.ok(report.rejected.includes('LOST_ACK_NO_RESEND'));
  assert.ok(report.rejected.includes('open executor B17'));
  assert.ok(report.rows.every(row => row.refreshes && row.actual.methods.eth_getLogs >= 2));
  const load = async name => JSON.parse(await readFile(join(report.directory, name), 'utf8'));
  const { proof, records, contracts, ledger } = await load('academic-manifest.json');
  assert.equal(ledger, report.seal);
  assert.ok(BigInt(proof.canonicalClose.number) > BigInt(proof.tipAnchor.number));
  assert.equal(new Set(records.map(r => r.transactionHash)).size, 23);
  assert.deepEqual(proof.sourceAudits.map(a => a.stage), ['bootstrap', 'final']);
  assert.equal(proof.confirmedPrefix, 17);
  assert.equal(proof.canSend, false);
  const abis = await load('academic-abis.json');
  for (const [i, key] of ['GOV', 'BUD', 'Treasury', 'Timelock', 'Governor'].entries()) {
    assert.ok(abis[key].some(fragment => fragment.type === 'constructor'));
    assert.equal(contracts[key].address.toLowerCase(), records[i + 6].receipt.contractAddress.toLowerCase());
    assert.equal(contracts[key].runtimeKeccak256, records.at(-1).hashes[key]);
  }
});
