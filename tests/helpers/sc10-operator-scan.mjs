// One unplanned slot, measured through the operator's actual proof, log pages
// and meter. No transport, signing, or assumptions about receipt wave counts.
import assert from 'node:assert/strict';
import { id, toBeHex, toQuantity } from 'ethers';
import { readLogPages } from '../../scripts/sc10_log_pages.mjs';
import { extend } from './sc10-academic-proof.mjs';
import { meter } from './sc10-academic-transport.mjs';

const addresses = Array.from({ length: 5 }, (_, i) => toBeHex(i + 1, 20));
const binding = { addresses, caseId: 'scan', chainId: 11155111, source: 'synthetic', policy: 'test', prefix: 0, ledger: 'empty' };
const from = { number: '0x1', hash: id('start') };

export function operatorScan(size) {
  const transactions = Array.from({ length: size }, (_, i) => toBeHex(i, 32));
  const block = { number: '0x2', hash: id('end'), parentHash: from.hash, transactions };
  const receipts = transactions.map((transactionHash, i) => ({ transactionHash, transactionIndex: toQuantity(i),
    blockNumber: block.number, blockHash: block.hash, status: '0x1', logs: [] }));
  const waves = [];
  const read = meter(async (method, [tag]) => {
    if (method === 'eth_getBlockByNumber') return tag === from.number ? from : block;
    if (method === 'eth_getLogs') return [];
    if (method === 'eth_getTransactionReceipt') return receipts[Number(tag)];
    assert.equal(method, 'eth_getBlockReceipts');
    assert.equal(tag, block.number);
    return receipts;
  }, { waves });
  const rpc = (method, params) => method === 'eth_getLogs' ? readLogPages(read, params) : read(method, params);
  return { receipts, waves, run: () => extend(rpc, binding, from, block) };
}
