// Owned offline node only. No URL, key, trust-root replacement or retained wire bundle.
import assert from 'node:assert/strict';
import { SEPOLIA } from '../../scripts/governance_sepolia.mjs';
import { exportDeployment, verifyDisposableExport } from '../../scripts/sc10_option_b_export.mjs';

export async function checkExport({ directory, context, source, records, proof, seal, rpc }) {
  const input = { directory, context, source, records, proof, seal };
  await assert.rejects(exportDeployment({ ...input, rpc }), /FRESH_CASE_REQUIRED/);

  // The harness already serves the fixed public header at height zero. Give
  // BE06 the identical fixture by hash, never substituting a deployment block.
  let consuming = false;
  const receipts = new Set(), blocks = new Set();
  async function offline(method, params = []) {
    if (method === 'eth_getBlockByHash' && params[0] === SEPOLIA.genesisHash) {
      assert.deepEqual(params, [SEPOLIA.genesisHash, false]);
      consuming = true;
      return rpc('eth_getBlockByNumber', ['0x0', false]);
    }
    const result = await rpc(method, params);
    if (consuming && method === 'eth_getBlockByHash') blocks.add(result.hash);
    if (consuming && method === 'eth_getTransactionReceipt') receipts.add(result.transactionHash);
    return result;
  }
  assert.equal(await verifyDisposableExport({ ...input, rpc: offline }), undefined);
  const bootstrap = records.slice(6);
  assert.deepEqual(receipts, new Set(bootstrap.map(row => row.transactionHash)));
  for (const { receipt } of bootstrap) assert.ok(blocks.has(receipt.blockHash), 'MISSING_CREATION_OR_SETUP_BLOCK');
  for (const { blockHash, tipCheck } of proof.sourceAudits) {
    assert.ok(blocks.has(blockHash) && blocks.has(tipCheck.blockHash), 'MISSING_SOURCE_AUDIT_ANCHOR');
  }
}
