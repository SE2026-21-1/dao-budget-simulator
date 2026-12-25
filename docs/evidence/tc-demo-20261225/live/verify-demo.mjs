#!/usr/bin/env node
// Independent read-only check after the demo: rebuilds the result from chain logs, two RPC providers and the public API,
// using the journal only for the list of hashes to look at.
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const D = import.meta.dirname, REPO = '/home/ptdung/solidity-projects/dao-be06-exporter-binding';
const { Interface } = createRequire(`${REPO}/package.json`)('ethers');
const manifest = JSON.parse(readFileSync('/storage/ptdung/dao-budget-simulator-evidence/deployment/official-manifest-export-08652202-20261225T174124Z/manifest.json'));
const packet = JSON.parse(readFileSync(join(D, 'packet.json'))).cases, journal = JSON.parse(readFileSync(join(D, 'journal.json')));
const NODES = { publicnode: 'https://ethereum-sepolia-rpc.publicnode.com', drpc: 'https://sepolia.drpc.org' };
const API = 'https://api.dao-budget-simulator.xyz/api/', scope = { chainId: '11155111', deploymentId: 'be06-11010f2f6806b85d4f761513' };
const FROM = Date.parse('2026-12-25T19:54:30Z') / 1000, TO = Date.parse('2026-12-25T21:54:30Z') / 1000, E18 = 10n ** 18n;
const lower = value => String(value).toLowerCase(), hex = n => `0x${BigInt(n).toString(16)}`, results = [];
const check = (label, ok, note = '') => { results.push({ label, ok: Boolean(ok), note: String(note) }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${label} ${note}`); };
async function rpc(node, method, params) {
  for (let attempt = 0; ; attempt++) {
    try {
      const body = await (await fetch(NODES[node], { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), signal: AbortSignal.timeout(20000) })).json();
      if (body.error) throw new Error(body.error.message); return body.result;
    } catch (error) { if (attempt === 6) throw error; await new Promise(done => setTimeout(done, 700 * 2 ** attempt)); }
  }
}
const abi = name => new Interface(JSON.parse(readFileSync(`${REPO}/shared/abi/${name}.json`)));
const [G, T, Y, B] = ['BudgetGovernor', 'TimelockController', 'Treasury', 'BudgetToken'].map(abi);
const at = name => manifest.contracts[name].address;
const view = async (node, to, iface, fn, args, block) => { const r = iface.decodeFunctionResult(fn, await rpc(node, 'eth_call', [{ to, data: iface.encodeFunctionData(fn, args) }, block])); return r.length === 1 ? r[0] : r; };
const api = async (path, extra = {}) => { const r = await fetch(`${API}${path}?${new URLSearchParams({ ...scope, ...extra })}`, { signal: AbortSignal.timeout(20000) }); return { status: r.status, ...(await r.json()) }; };

const H = BigInt(journal.final.block), tag = hex(H), records = journal.records, a = manifest.accounts;
console.log(`final block ${H} ${journal.final.blockHash}`);
check('journal complete with seven records in the authorized order', journal.status === 'COMPLETE' && records.map(r => `${r.case}/${r.action}/${r.who}`).join(' ') === 'TC01/propose/A TC01/vote/A TC01/vote/B TC01/queue/caller TC01/execute/caller TC02/propose/D TC02/vote/D');
let fees = 0n, previous = 0n; const times = [];
for (const r of records) {
  const seen = {};
  for (const node of Object.keys(NODES)) {
    const [tx, receipt] = [await rpc(node, 'eth_getTransactionByHash', [r.hash]), await rpc(node, 'eth_getTransactionReceipt', [r.hash])];
    const block = await rpc(node, 'eth_getBlockByNumber', [receipt.blockNumber, false]);
    seen[node] = { ok: receipt.status === '0x1' && block.hash === receipt.blockHash && block.transactions[Number(receipt.transactionIndex)] === r.hash && lower(tx.to) === lower(at('Governor')) && lower(tx.from) === lower(a[r.who])
      && BigInt(tx.value) === 0n && Number(tx.nonce) === r.nonce && BigInt(tx.maxFeePerGas) <= 200000000n && BigInt(receipt.effectiveGasPrice) <= 200000000n && BigInt(block.timestamp) >= BigInt(FROM) && BigInt(block.timestamp) <= BigInt(TO), block: BigInt(receipt.blockNumber), time: Number(block.timestamp),
      fee: BigInt(receipt.gasUsed) * BigInt(receipt.effectiveGasPrice), hash: receipt.blockHash };
  }
  const { publicnode: p, drpc: d } = seen; fees += p.fee; times.push(p.time);
  check(`tx ${r.n} ${r.case} ${r.action} by ${r.who}`, p.ok && d.ok && p.hash === d.hash && p.fee === d.fee && p.block > previous && H >= p.block + 2n, `block ${p.block} ${new Date(p.time * 1000).toISOString().slice(11, 19)}Z`); previous = p.block;
}
check('total fee within 0.001 ETH and equal to the journal', fees <= 10n ** 15n && fees === BigInt(journal.totalFeeWei), `${fees} wei`);
for (const node of Object.keys(NODES)) {
  const nonces = {}; for (const who of ['A', 'B', 'C', 'D', 'caller', 'deployer', 'funding']) nonces[who] = Number(await rpc(node, 'eth_getTransactionCount', [a[who], tag]));
  check(`${node}: nonces show exactly seven new transactions`, nonces.A === 3 && nonces.B === 2 && nonces.D === 3 && nonces.caller === 2, JSON.stringify(nonces));
  const s1 = await view(node, at('Governor'), G, 'state', [packet.TC01.proposalId], tag), s2 = await view(node, at('Governor'), G, 'state', [packet.TC02.proposalId], tag);
  const v1 = await view(node, at('Governor'), G, 'proposalVotes', [packet.TC01.proposalId], tag), v2 = await view(node, at('Governor'), G, 'proposalVotes', [packet.TC02.proposalId], tag);
  const money = [await view(node, at('BUD'), B, 'balanceOf', [at('Treasury')], tag), await view(node, at('BUD'), B, 'balanceOf', [a.recipient], tag)];
  const paid = [await view(node, at('Treasury'), Y, 'paidRequests', [packet.TC01.requestId], tag), await view(node, at('Treasury'), Y, 'paidRequests', [packet.TC02.requestId], tag)];
  const ops = [await view(node, at('Timelock'), T, 'isOperationDone', [packet.TC01.operationId], tag), await view(node, at('Timelock'), T, 'getTimestamp', [packet.TC02.operationId], tag)];
  check(`${node}: TC01 Executed with 700 For, TC02 Defeated with 100 For`, s1 === 7n && s2 === 3n && v1.join() === `0,${700n * E18},0` && v2.join() === `0,${100n * E18},0`);
  check(`${node}: paid once, Treasury 9000, recipient 1000, no TC02 operation`, paid[0] && !paid[1] && ops[0] && ops[1] === 0n && money[0] === 9000n * E18 && money[1] === 1000n * E18, money.join(' / '));
}
const logs = []; for (let from = 12407157n; from <= H; from += 500n) logs.push(...await rpc('publicnode', 'eth_getLogs', [{ address: ['Governor', 'Timelock', 'Treasury', 'BUD'].map(at), fromBlock: hex(from), toBlock: hex(from + 499n < H ? from + 499n : H) }]));
const named = logs.map(log => { const iface = { [lower(at('Governor'))]: G, [lower(at('Timelock'))]: T, [lower(at('Treasury'))]: Y, [lower(at('BUD'))]: B }[lower(log.address)]; const e = iface.parseLog(log); return { name: e.name, args: e.args, block: BigInt(log.blockNumber), address: lower(log.address), hash: log.transactionHash }; });
const count = name => named.filter(e => e.name === name).length;
check('whole-history logs: 2 created, 3 votes, 1 queued, 1 executed, 0 canceled', count('ProposalCreated') === 2 && count('VoteCast') === 3 && count('ProposalQueued') === 1 && count('ProposalExecuted') === 1 && count('ProposalCanceled') === 0 && count('Cancelled') === 0);
check('exactly one disbursement, for the TC01 request', count('BudgetDisbursed') === 1 && named.find(e => e.name === 'BudgetDisbursed').args.requestId === packet.TC01.requestId && count('CallExecuted') === 1 && count('CallScheduled') === 1);
const moves = named.filter(e => e.name === 'Transfer' && e.address === lower(at('BUD')) && [e.args[0], e.args[1]].map(lower).includes(lower(at('Treasury'))));
check('Treasury BUD ledger: 10000 in, 1000 out, nothing else', moves.length === 2 && moves[0].args[2] === 10000n * E18 && moves[1].args[2] === 1000n * E18 && lower(moves[1].args[1]) === lower(a.recipient));
check('no role or delay change since the K2 audit at 12411117', !named.some(e => e.block > 12411117n && /Role|MinDelay|Timelock.*Change|QuorumNumerator|Voting.*Set|Threshold/.test(e.name)));

let context; for (let i = 0; i < 40; i++) { context = (await api('summary')).context; if (BigInt(context.asOfBlock) >= H) break; await new Promise(done => setTimeout(done, 3000)); }
const pin = { asOfBlock: context.asOfBlock, asOfBlockHash: context.asOfBlockHash }, summary = await api('summary', pin), list = await api('proposals', pin), moved = await api('treasury/transfers', pin);
const [one, two] = [await api(`proposals/${packet.TC01.proposalId}`, pin), await api(`proposals/${packet.TC02.proposalId}`, pin)], [voted1, voted2] = [await api(`proposals/${packet.TC01.proposalId}/votes`, pin), await api(`proposals/${packet.TC02.proposalId}/votes`, pin)];
const same = [summary, list, moved, one, two, voted1, voted2].every(r => r.status === 200 && r.context.asOfBlock === context.asOfBlock && r.context.asOfBlockHash === context.asOfBlockHash && r.context.snapshotRevision === summary.context.snapshotRevision);
check('API: seven reads share one block, hash and revision', same, `H ${context.asOfBlock} ${context.snapshotRevision}`);
check('API block hash is canonical', (await rpc('drpc', 'eth_getBlockByNumber', [hex(context.asOfBlock), false])).hash === context.asOfBlockHash);
const t = summary.data.treasury, c = summary.data.proposalCounts;
check('API totals: 1 Executed, 1 Defeated, 10000 in, 1000 out, 9000 left', c.total === 2 && c.byState.Executed === 1 && c.byState.Defeated === 1 && BigInt(t.totalIn) === 10000n * E18 && BigInt(t.totalOut) === 1000n * E18 && BigInt(t.balance) === 9000n * E18);
const tx = n => records[n - 1].hash;
check('API TC01 matches the chain', one.data.state === 'Executed' && one.data.description === packet.TC01.description && one.data.calldatas[0] === packet.TC01.calldata && one.data.operation.operationId === packet.TC01.operationId && one.data.transactions.created === tx(1) && one.data.transactions.queued === tx(4) && one.data.transactions.executed === tx(5) && BigInt(one.data.votes.for) === 700n * E18, `operation ${one.data.operation.status}`);
check('API TC02 matches the chain', two.data.state === 'Defeated' && two.data.description === packet.TC02.description && two.data.transactions.created === tx(6) && !two.data.transactions.queued && !two.data.transactions.executed && !two.data.operation && BigInt(two.data.votes.for) === 100n * E18 && BigInt(two.data.votes.quorum) === 200n * E18);
const who = votes => votes.data.map(v => `${v.transactionHash}:${v.support}:${BigInt(v.weight) / E18}`).sort().join();
check('API votes match the three vote transactions', who(voted1) === [`${tx(2)}:1:400`, `${tx(3)}:1:300`].sort().join() && who(voted2) === `${tx(7)}:1:100`);
check('API transfer history has the payout linked to its transaction', moved.data.length === 2 && moved.data.some(m => m.transactionHash === tx(5) && BigInt(m.amount) === 1000n * E18));
const bad = results.filter(r => !r.ok).length;
writeFileSync(join(D, 'verification.json'), `${JSON.stringify({ checkedAt: new Date().toISOString(), result: bad ? 'FAIL' : 'PASS', finalBlock: String(H), finalBlockHash: journal.final.blockHash, apiBlock: context.asOfBlock, apiBlockHash: context.asOfBlockHash, snapshotRevision: summary.context.snapshotRevision, totalFeeWei: String(fees), firstTx: new Date(times[0] * 1000).toISOString(), lastTx: new Date(times.at(-1) * 1000).toISOString(), checks: results }, null, 1)}\n`);
console.log(`VERIFICATION ${bad ? `FAIL (${bad})` : 'PASS'}`); process.exit(bad ? 1 : 0);
