// Throwaway owned synthetic HTTP review harness. No RPC, wallet, SQL or transaction access.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const root = '/tmp/dao-tv4-69';
const require = createRequire(root + '/frontend/package.json');
const { createServer } = await import(require.resolve('vite'));
const { decodeEventLog, parseAbi, toEventSelector } = require('viem');
const record = JSON.parse(readFileSync('/tmp/dao-tv4-70/docs/evidence/tv4-followup-20261129/qa-zero-reverse-apiui/final-measured/report.json', 'utf8'));
const run = record.pipeline;
const details = Object.fromEntries(Object.values(run.reconciliation).map(value => [value.detail.body.data.proposalId, value.detail.body]));
const context = run.summary.body.context;
const voteAbi = parseAbi(['event VoteCast(address indexed voter,uint256 proposalId,uint8 support,uint256 weight,string reason)']);
const votes = record.receipts.flatMap(receipt => receipt.logs.filter(log => log.topics[0] === toEventSelector(voteAbi[0])).map(log => {
  const { args } = decodeEventLog({ abi: voteAbi, data: log.data, topics: log.topics });
  return { proposalId: String(args.proposalId), voter: args.voter, support: Number(args.support), weight: String(args.weight), reason: args.reason,
    transactionHash: log.transactionHash, transactionIndex: String(BigInt(log.transactionIndex)), logIndex: String(BigInt(log.logIndex)), blockNumber: String(BigInt(log.blockNumber)), blockHash: log.blockHash };
}));
const port = 4201;
Object.assign(process.env, { VITE_DATA_SOURCE: '', VITE_API_BASE_URL: `http://127.0.0.1:${port}`, VITE_CHAIN_ID: '31337', VITE_DEPLOYMENT_ID: run.deployment.name, VITE_RPC_URL: '', VITE_GOVERNOR_ADDRESS: '', VITE_TREASURY_ADDRESS: '', VITE_TIMELOCK_ADDRESS: '', VITE_GOV_TOKEN_ADDRESS: '', VITE_BUD_TOKEN_ADDRESS: '', VITE_CONTAINER_RUNTIME: '' });
const server = await createServer({ root: root + '/frontend', envDir: false, cacheDir: '/tmp/pr69-review-vite-cache', server: { host: '127.0.0.1', port, strictPort: true, fs: { allow: [root, '/home/ptdung/solidity-projects/dao-budget-simulator/frontend/node_modules'] } }, plugins: [{ name: 'pr70-review-synthetic', configureServer(vite) {
  vite.middlewares.use((req, res, next) => {
    const url = new URL(req.url, `http://127.0.0.1:${port}`);
    if (!url.pathname.startsWith('/api/')) return next();
    let mode = 'valid';
    try { mode = readFileSync('/tmp/pr69-review-browser-mode', 'utf8').trim(); } catch {}
    const patch = mode.endsWith('proposer') ? { proposer: null } : mode.endsWith('deadline') ? { deadline: 'bad' } : {};
    const path = url.pathname.slice(4);
    let body;
    if (path === '/summary') body = run.summary.body;
    else if (path === '/health') body = run.health.body;
    else if (path === '/proposals') body = { context, data: Object.values(details).map(value => ({ ...value.data, ...(mode.startsWith('list-') ? patch : {}) })), pagination: { totalCount: 2, nextCursor: null } };
    else {
      const item = /^\/proposals\/(\d+)(\/votes)?$/.exec(path);
      const entry = Object.values(run.reconciliation).find(value => value.detail.body.data.proposalId === item?.[1]);
      if (entry) {
        const rows = votes.filter(vote => vote.proposalId === item[1]);
        body = item[2] ? { context, data: rows, pagination: { totalCount: rows.length, nextCursor: null } } : { ...entry.detail.body, data: { ...entry.detail.body.data, ...(mode.startsWith('detail-') ? patch : {}) } };
      } else if (path === '/treasury/transfers') {
        const value = Object.values(run.reconciliation).find(entry => entry.detail.body.data.proposalId === url.searchParams.get('proposalId'));
        body = value ? value.transfers.body : run.treasuryTransfers.body;
      }
    }
    res.statusCode = body ? 200 : 404;
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('X-PR70-Review-Scope', 'synthetic-replay-no-wallet');
    res.end(JSON.stringify(body ?? { error: { code: 'NOT_REPLAYED', message: path } }));
  });
} }] });
await server.listen();
console.log('PR69_REVIEW_READY http://127.0.0.1:4201');
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, async () => { await server.close(); process.exit(0); });
