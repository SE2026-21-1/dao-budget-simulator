import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { sequentialDemo } from './helpers/sc10-sequential-demo.mjs';

import { digest } from './helpers/sc10-academic-proof.mjs';

test('offline E: 23 sequential confirmations, exported bootstrap and two governance outcomes', async t => {
  const reviewed = [];
  const { metrics, demo, audits, directory, seal } = await sequentialDemo({
    reviewSegment(point) {
      reviewed.push(point);
      return { point: digest(point), claim: `synthetic-${point.start}` };
    }
  });
  assert.equal(new Set(audits.map(a => a.session)).size, 7);
  for (const [i, next] of reviewed.slice(1).entries()) {
    assert.equal(next.start, audits[i].count);
    assert.equal(next.seal, audits[i].seal);
    assert.equal(next.audit, audits[i].proof);
  }
  assert.deepEqual(audits.map(a => a.count), [6, 11, 16, 17, 18, 22, 23]);
  assert.equal(audits.at(-1).seal, seal);
  const load = async name => JSON.parse(await readFile(join(directory, name), 'utf8'));
  const { proof, ledger, contracts, records } = await load('sequential-manifest.json');
  const abis = await load('sequential-abis.json');
  assert.equal(ledger, seal);
  assert.equal(proof.canSend, false);
  assert.deepEqual(proof.sourceAudits.map(a => a.stage), ['bootstrap', 'final']);
  assert.equal(records.length, 23);
  for (const [i, role] of ['GOV', 'BUD', 'Treasury', 'Timelock', 'Governor'].entries()) {
    const deployed = records[6 + i];
    assert.equal(contracts[role].transactionHash, deployed.transactionHash);
    assert.equal(contracts[role].address.toLowerCase(), deployed.receipt.contractAddress.toLowerCase());
    assert.equal(contracts[role].runtimeKeccak256, records.at(-1).hashes[role]);
    assert.ok(abis[role].some(fragment => fragment.type === 'constructor'));
  }
  assert.deepEqual(demo.proposals.map(p => [p.state, p.paid]), [['Executed', true], ['Defeated', false]]);
  assert.equal(demo.treasuryBUD, '9000');
  assert.equal(demo.recipientBUD, '1000');
  t.diagnostic(JSON.stringify({ ...metrics, outcomes: demo.proposals.map(p => p.state), treasuryBUD: demo.treasuryBUD,
    recipientBUD: demo.recipientBUD }));
});
