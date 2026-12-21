import { id, toBeHex, toQuantity } from 'ethers';
import { fixture } from './sc10-bootstrap-synthetic.mjs';

// One existing synthetic journal row in block 10. Density counts only the
// unrelated transactions; the journal and their RPC copies never alias.
export function receiptChain(span, density) {
  const f = fixture(1), read = f.rpc, tip = 9 + span;
  const addresses = f.context.profile.creates.map(c => c.address);
  const blocks = new Map(), batches = new Map(), rows = new Map();
  for (let n = 9; n <= tip; n++) {
    const number = toQuantity(n), hash = id(`block-${n}`);
    const batch = n === 10 ? [...f.activeReceipts] : [];
    if (n > 9) for (let i = 0; i < density; i++) {
      const transactionHash = toBeHex(n * density + i, 32);
      batch.push({ transactionHash, blockHash: hash, blockNumber: number,
        transactionIndex: toQuantity(batch.length), status: '0x1', logs: [] });
    }
    for (const row of batch) rows.set(row.transactionHash, row);
    batches.set(number, batch);
    blocks.set(number, { number, hash, parentHash: id(`block-${n - 1}`), timestamp: toQuantity(1000 + n),
      transactions: batch.map(r => r.transactionHash) });
  }
  f.rpc = async (method, params = []) => {
    const [arg] = params;
    if (method === 'eth_blockNumber') return toQuantity(tip);
    if (method === 'eth_getBlockByNumber') {
      const block = blocks.get(arg === 'latest' ? toQuantity(tip) : arg);
      if (block) return structuredClone(block);
    }
    if (method === 'eth_getBlockReceipts') return structuredClone(batches.get(arg));
    if (method === 'eth_getTransactionReceipt') return structuredClone(rows.get(arg) ?? null);
    if (method === 'eth_getLogs' && Array.isArray(arg.address)) return structuredClone(f.activeReceipts.flatMap(r => r.logs)
      .filter(log => arg.address.includes(log.address) && Number(log.blockNumber) >= Number(arg.fromBlock) && Number(log.blockNumber) <= Number(arg.toBlock)));
    return read(method, params);
  };
  const binding = { caseId: f.context.profile.caseId, chainId: 11155111, source: f.context.profile.deploymentSource,
    policy: 'synthetic', prefix: 1, ledger: id('receipt-scan') };
  const delta = (spanTo = span) => ({ rpc: f.rpc, from: blocks.get('0x9'), to: blocks.get(toQuantity(9 + spanTo)),
    addresses, receipts: [f.journal.records[0].receipt], binding });
  return { f, delta };
}
