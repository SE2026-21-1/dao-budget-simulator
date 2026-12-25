#!/usr/bin/env node
// Sends exactly the seven Governor transactions authorized in issue 44 comment 8075083508 (TC01, then TC02).
// Stops at the first failed check. Never resends, replaces or cancels: a hash is written to disk before its only send,
// and after that the program can only look for that hash.
import { createHash, randomBytes } from 'node:crypto';
import { closeSync, existsSync, fsyncSync, openSync, readFileSync, renameSync, writeSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO = '/home/ptdung/solidity-projects/dao-be06-exporter-binding'; // clean checkout of Dev 9717165f
const { AbiCoder, Interface, Transaction, Wallet, id, keccak256, toBeHex } = createRequire(`${REPO}/package.json`)('ethers');
const { assertBeforeExpiry, gasLimit, requireSepolia, waitConfirmed } =
  await import(pathToFileURL(`${REPO}/scripts/governance_sepolia.mjs`));

const TEST = process.env.TC_DEMO_TEST === '1'; // set only by the fork rehearsal; the operator wrapper refuses it
const setting = (name, value) => (TEST && process.env[name] !== undefined ? process.env[name] : value);
const AUTHORIZATION = 'https://github.com/SE2026-21-1/dao-budget-simulator/issues/44#issuecomment-8075083508';
const OPENS = '2026-12-25T19:54:30Z';
const EXPIRES = setting('TC_DEMO_EXPIRES', '2026-12-25T21:54:30Z');
const MANIFEST = setting('TC_DEMO_MANIFEST', '/storage/ptdung/dao-budget-simulator-evidence/deployment/official-manifest-export-08652202-20261225T174124Z/manifest.json');
const MANIFEST_SHA = '32983c4b6d42c07252d3b5c6af57e2a8cb5a5c4a9a8bd7c34fb33aa82f903248';
const RPCS = setting('TC_DEMO_RPCS', 'https://ethereum-sepolia-rpc.publicnode.com,https://sepolia.drpc.org').split(',');
const POLL = Number(setting('TC_DEMO_POLL_MS', '3000'));
const RECEIPT_TIMEOUT = Number(setting('TC_DEMO_RECEIPT_MS', '300000'));
const FEE_TOTAL = 1_000_000_000_000_000n; // 0.001 ETH across all seven
const FEE_PRICE = 200_000_000n; // 0.2 gwei per gas, all-in
const TIP = 50_000_000n; // 0.05 gwei
const AMOUNT = 1000n * 10n ** 18n;
const GOV = 10n ** 18n;
const FIRST_NONCE = { A: 1, B: 1, D: 1, caller: 0 };
const ZERO32 = `0x${'0'.repeat(64)}`;
const STATE = { Active: 1n, Defeated: 3n, Succeeded: 4n, Queued: 5n, Executed: 7n };
const CASES = {
  TC01: { title: 'TC01: Chi 1.000 BUD cho người nhận demo',
    body: 'Đề xuất demo trên Sepolia. Chi 1.000 BUD từ Treasury cho ví người nhận trong manifest. Dự kiến 700 phiếu For, vượt quorum 200, sau đó xếp hàng và thực thi qua Timelock.' },
  TC02: { title: 'TC02: Chi 1.000 BUD khi không đủ quorum',
    body: 'Đề xuất demo trên Sepolia. Chỉ có 100 phiếu For, thấp hơn quorum 200, nên dự kiến bị bác. Treasury không chi thêm khoản nào.' },
};
const STEPS = [
  { n: 1, tc: 'TC01', who: 'A', kind: 'propose', power: 400n * GOV },
  { n: 2, tc: 'TC01', who: 'A', kind: 'vote', power: 400n * GOV },
  { n: 3, tc: 'TC01', who: 'B', kind: 'vote', power: 300n * GOV },
  { n: 4, tc: 'TC01', who: 'caller', kind: 'queue' },
  { n: 5, tc: 'TC01', who: 'caller', kind: 'execute' },
  { n: 6, tc: 'TC02', who: 'D', kind: 'propose', power: 100n * GOV },
  { n: 7, tc: 'TC02', who: 'D', kind: 'vote', power: 100n * GOV },
];

const sha256 = data => createHash('sha256').update(data).digest('hex');
const lower = value => String(value).toLowerCase();
const sleep = ms => new Promise(done => setTimeout(done, ms));
const say = text => console.log(`${new Date().toISOString().slice(11, 19)}Z  ${text}`);
function check(condition, message) { if (!condition) throw new Error(message); }
const plain = value => JSON.parse(JSON.stringify(value, (_, v) => (typeof v === 'bigint' ? v.toString() : v)));

/** Write, fsync and rename so a crash can never lose the identity of a signed transaction. */
function save(path, value) {
  const temporary = `${path}.tmp`;
  const fd = openSync(temporary, 'w', 0o600);
  try { writeSync(fd, `${JSON.stringify(plain(value), null, 2)}\n`); fsyncSync(fd); } finally { closeSync(fd); }
  renameSync(temporary, path);
  const directory = openSync(dirname(path), 'r');
  try { fsyncSync(directory); } finally { closeSync(directory); }
}

class Node {
  constructor(url) { this.url = url; }
  async once(method, params, timeout = 15000) {
    const response = await fetch(this.url, { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), signal: AbortSignal.timeout(timeout) });
    const body = await response.json();
    if (body.error) throw Object.assign(new Error(`${method}: ${body.error.message}`), { code: body.error.code });
    check('result' in body, `${method}: malformed RPC response`);
    return body.result;
  }
  /** Reads only. Transport failures and throttling are retried; a contract revert is an answer, not a failure. */
  async read(method, params = []) {
    check(method !== 'eth_sendRawTransaction', 'Sending is never retried');
    for (let attempt = 0; ; attempt++) {
      try { return await this.once(method, params); }
      catch (error) {
        if (error.code === 3 || /revert/i.test(error.message) || attempt === 6) throw error;
        await sleep(Math.min(500 * 2 ** attempt, 8000));
      }
    }
  }
}
const [primary, secondary] = RPCS.map(url => new Node(url));
const rpc = (method, params) => primary.read(method, params);

const abi = name => new Interface(JSON.parse(readFileSync(`${REPO}/shared/abi/${name}.json`, 'utf8')));
const [governorAbi, timelockAbi, treasuryAbi, budAbi] = ['BudgetGovernor', 'TimelockController', 'Treasury', 'BudgetToken'].map(abi);
const manifestBytes = readFileSync(MANIFEST);
check(TEST || sha256(manifestBytes) === MANIFEST_SHA, 'Manifest is not the published one');
const manifest = JSON.parse(manifestBytes);
const accounts = manifest.accounts;
const [GOVERNOR, TIMELOCK, TREASURY, BUD] = ['Governor', 'Timelock', 'Treasury', 'BUD'].map(name => manifest.contracts[name].address);
const RECIPIENT = accounts.recipient;
check(TEST || (GOVERNOR === '0xfFBcb065887238ba56A37b7fA09Db8baeccB9E73' && RECIPIENT === '0xB0698d43Fd72b713D61f04dc0531f50f25797e0a'),
  'Manifest addresses differ from the authorization');

async function view(to, iface, name, args = [], block = 'latest', node = primary) {
  const result = iface.decodeFunctionResult(name, await node.read('eth_call', [{ to, data: iface.encodeFunctionData(name, args) }, block]));
  return result.length === 1 ? result[0] : result;
}
const governor = (name, args, block) => view(GOVERNOR, governorAbi, name, args, block);
const timelock = (name, args, block) => view(TIMELOCK, timelockAbi, name, args, block);
const balanceOf = (address, block) => view(BUD, budAbi, 'balanceOf', [address], block);
const paid = (requestId, block) => view(TREASURY, treasuryAbi, 'paidRequests', [requestId], block);
const latestBlock = () => primary.read('eth_getBlockByNumber', ['latest', false]);

async function until(label, seconds, test) {
  const stop = Date.now() + seconds * 1000;
  for (;;) {
    const value = await test();
    if (value) return value;
    check(Date.now() < stop, `Timed out: ${label}`);
    await sleep(POLL);
  }
}

/** One FR03 proposal: fixed UTF-8 description and calldata, with every identifier derived from them. */
function derive({ title, body, requestId }) {
  check([...title].length >= 5 && [...title].length <= 120 && [...body].length >= 20 && [...body].length <= 2000, 'FR03 text limits');
  check(/^0x[0-9a-f]{64}$/.test(requestId) && requestId !== ZERO32, 'Bad request ID');
  const description = JSON.stringify({ version: 1, title, body });
  const calldata = treasuryAbi.encodeFunctionData('disburse', [requestId, RECIPIENT, AMOUNT]);
  const descriptionHash = id(description);
  const action = [[TREASURY], [0n], [calldata]];
  const coder = AbiCoder.defaultAbiCoder();
  const salt = toBeHex((BigInt(GOVERNOR) << 96n) ^ BigInt(descriptionHash), 32);
  return { title, body, requestId, description, calldata, descriptionHash, salt,
    proposalId: BigInt(keccak256(coder.encode(['address[]', 'uint256[]', 'bytes[]', 'bytes32'], [...action, descriptionHash]))).toString(),
    operationId: keccak256(coder.encode(['address[]', 'uint256[]', 'bytes[]', 'bytes32', 'bytes32'], [...action, ZERO32, salt])) };
}
const actionOf = p => [[TREASURY], [0n], [p.calldata]];
const calldataFor = (step, p) => ({
  propose: () => governorAbi.encodeFunctionData('propose(address[],uint256[],bytes[],string)', [...actionOf(p), p.description]),
  vote: () => governorAbi.encodeFunctionData('castVote', [p.proposalId, 1]),
  queue: () => governorAbi.encodeFunctionData('queue(address[],uint256[],bytes[],bytes32)', [...actionOf(p), p.descriptionHash]),
  execute: () => governorAbi.encodeFunctionData('execute(address[],uint256[],bytes[],bytes32)', [...actionOf(p), p.descriptionHash]),
}[step.kind]());

/** Same chain on both providers: chain ID, genesis and the hash of a common confirmed block. */
async function canonical() {
  for (const node of [primary, secondary]) await requireSepolia((method, params) => node.read(method, params));
  const heads = await Promise.all([primary, secondary].map(async node => BigInt(await node.read('eth_blockNumber'))));
  const gap = heads[0] > heads[1] ? heads[0] - heads[1] : heads[1] - heads[0];
  check(gap <= 10n, `Providers are ${gap} blocks apart`);
  const height = `0x${((heads[0] < heads[1] ? heads[0] : heads[1]) - 2n).toString(16)}`;
  const [a, b] = await Promise.all([primary, secondary].map(node => node.read('eth_getBlockByNumber', [height, false])));
  check(a?.hash && a.hash === b?.hash, 'Providers disagree on a confirmed block');
}

/** Latest, pending and the second provider must all show the planned nonce. Lagging replicas get a minute to catch up. */
async function requireNonce(who, expected) {
  const read = async () => Promise.all([primary.read('eth_getTransactionCount', [accounts[who], 'latest']),
    primary.read('eth_getTransactionCount', [accounts[who], 'pending']), secondary.read('eth_getTransactionCount', [accounts[who], 'latest'])]);
  await until(`${who} nonce ${expected}`, 60, async () => {
    const values = (await read()).map(Number);
    check(values.every(value => value <= expected), `${who} has a transaction outside this plan (nonce ${values})`);
    return values.every(value => value === expected);
  });
}

/** Everything the contracts must say before this step is allowed. Reads only. */
async function requireState(step, p) {
  const [state, treasuryBud, recipientBud, isPaid, scheduled] = await Promise.all([
    step.kind === 'propose' ? null : governor('state', [p.proposalId]), balanceOf(TREASURY), balanceOf(RECIPIENT),
    paid(p.requestId), timelock('getTimestamp', [p.operationId])]);
  const spent = step.tc === 'TC02' ? AMOUNT : 0n;
  check(treasuryBud === 10n * AMOUNT - spent && recipientBud === spent, `Unexpected BUD balances ${treasuryBud}/${recipientBud}`);
  check(!isPaid, 'Request is already paid');
  if (step.kind === 'propose') {
    check(await governor('proposalSnapshot', [p.proposalId]) === 0n, 'Proposal already exists');
    check(BigInt(await governor('hashProposal', [...actionOf(p), p.descriptionHash])) === BigInt(p.proposalId), 'Proposal ID mismatch');
    check(await timelock('hashOperationBatch', [...actionOf(p), ZERO32, p.salt]) === p.operationId, 'Operation ID mismatch');
    const now = BigInt((await latestBlock()).timestamp);
    check(await governor('getVotes', [accounts[step.who], now - 1n]) === step.power, `${step.who} voting power changed`);
    check(await governor('proposalThreshold', []) <= step.power, 'Below the proposal threshold');
  } else if (step.kind === 'vote') {
    const [snapshot, deadline, voted, now] = [await governor('proposalSnapshot', [p.proposalId]), await governor('proposalDeadline', [p.proposalId]),
      await governor('hasVoted', [p.proposalId, accounts[step.who]]), BigInt((await latestBlock()).timestamp)];
    check(state === STATE.Active && !voted, `Voting is not open for ${step.who} (state ${state})`);
    check(deadline - now >= 60n, 'Less than 60 seconds of voting left');
    check(await governor('getVotes', [accounts[step.who], snapshot]) === step.power, `${step.who} snapshot power changed`);
  } else {
    const [against, votesFor, abstain] = await governor('proposalVotes', [p.proposalId]);
    check(votesFor === 700n * GOV && against === 0n && abstain === 0n, 'Unexpected vote totals');
    if (step.kind === 'queue') {
      check(state === STATE.Succeeded && scheduled === 0n, `Cannot queue (state ${state}, schedule ${scheduled})`);
      check(await timelock('hasRole', [id('PROPOSER_ROLE'), GOVERNOR]), 'Governor lost PROPOSER_ROLE');
    } else {
      const eta = await governor('proposalEta', [p.proposalId]);
      check(state === STATE.Queued && scheduled === eta && await timelock('isOperationReady', [p.operationId]), `Cannot execute (state ${state})`);
      check(await timelock('hasRole', [id('EXECUTOR_ROLE'), GOVERNOR]), 'Governor lost EXECUTOR_ROLE');
      check(await view(TREASURY, treasuryAbi, 'hasRole', [id('SPENDER_ROLE'), TIMELOCK]), 'Timelock lost SPENDER_ROLE');
    }
  }
  return state;
}

async function waitForTurn(step, p) {
  const clock = async () => BigInt((await latestBlock()).timestamp);
  if (step.kind === 'vote') {
    const opens = await until('proposal snapshot', 60, () => governor('proposalSnapshot', [p.proposalId]));
    say(`waiting for voting to open (${opens - await clock()}s of chain time)`);
    await until('voting to open', 600, async () => await clock() > opens);
  } else if (step.kind === 'queue') {
    const closes = await governor('proposalDeadline', [p.proposalId]);
    say(`waiting for voting to close (${closes - await clock()}s of chain time)`);
    await until('voting to close', 900, async () => await clock() > closes);
  } else if (step.kind === 'execute') {
    const eta = await until('proposal ETA', 60, () => governor('proposalEta', [p.proposalId]));
    say(`waiting for the timelock (${eta - await clock()}s of chain time)`);
    await until('timelock delay', 600, async () => await clock() >= eta && timelock('isOperationReady', [p.operationId]));
  }
}

const eventsIn = (receipt, address, iface) => receipt.logs.filter(log => lower(log.address) === lower(address))
  .map(log => { const parsed = iface.parseLog(log); return parsed && { name: parsed.name, args: parsed.args }; }).filter(Boolean);

/** The receipt's own events and the contract state in that exact block must both show the intended effect and nothing else. */
async function verifyOutcome(step, p, receipt) {
  const at = receipt.blockNumber, me = lower(accounts[step.who]);
  const g = eventsIn(receipt, GOVERNOR, governorAbi), t = eventsIn(receipt, TIMELOCK, timelockAbi);
  const y = eventsIn(receipt, TREASURY, treasuryAbi), b = eventsIn(receipt, BUD, budAbi);
  const names = [...g, ...t, ...y, ...b].map(event => event.name).sort().join(' ');
  const expected = { propose: 'ProposalCreated', vote: 'VoteCast', queue: 'CallSalt CallScheduled ProposalQueued',
    execute: 'BudgetDisbursed CallExecuted ProposalExecuted Transfer' }[step.kind];
  check(names === expected && receipt.logs.length === expected.split(' ').length, `Unexpected events: ${names}`);
  const one = (list, name) => list.find(event => event.name === name).args;
  const state = await governor('state', [p.proposalId], at);
  const facts = { state: Number(state) };
  if (step.kind === 'propose') {
    const e = one(g, 'ProposalCreated');
    check(e.proposalId === BigInt(p.proposalId) && lower(e.proposer) === me && e.description === p.description
      && lower(e.targets[0]) === lower(TREASURY) && e[3][0] === 0n && e.calldatas[0] === p.calldata, 'ProposalCreated differs from the packet');
    check(state === 0n && e.voteEnd - e.voteStart === 300n, 'Unexpected proposal schedule');
    Object.assign(facts, { snapshot: e.voteStart, deadline: e.voteEnd });
  } else if (step.kind === 'vote') {
    const e = one(g, 'VoteCast');
    check(e.proposalId === BigInt(p.proposalId) && lower(e.voter) === me && e.support === 1n && e.weight === step.power, 'VoteCast mismatch');
    check(state === STATE.Active && await governor('hasVoted', [p.proposalId, accounts[step.who]], at), 'Vote not recorded');
    const [against, votesFor, abstain] = await governor('proposalVotes', [p.proposalId], at);
    Object.assign(facts, { weight: e.weight, votes: { against, for: votesFor, abstain }, quorum: await governor('quorum', [await governor('proposalSnapshot', [p.proposalId], at)], at) });
  } else if (step.kind === 'queue') {
    const eta = one(g, 'ProposalQueued').etaSeconds, call = one(t, 'CallScheduled');
    check(one(g, 'ProposalQueued').proposalId === BigInt(p.proposalId) && call.id === p.operationId && call.index === 0n && lower(call.target) === lower(TREASURY)
      && call[3] === 0n && call.data === p.calldata && call.predecessor === ZERO32 && call.delay === 120n && one(t, 'CallSalt').salt === p.salt, 'Queue events mismatch');
    check(state === STATE.Queued && await timelock('getTimestamp', [p.operationId], at) === eta, 'Operation not scheduled');
    Object.assign(facts, { operationId: p.operationId, eta });
  } else {
    const call = one(t, 'CallExecuted'), out = one(y, 'BudgetDisbursed'), move = one(b, 'Transfer');
    check(one(g, 'ProposalExecuted').proposalId === BigInt(p.proposalId) && call.id === p.operationId && lower(call.target) === lower(TREASURY) && call.data === p.calldata, 'Execute events mismatch');
    check(out.requestId === p.requestId && lower(out.recipient) === lower(RECIPIENT) && out.amount === AMOUNT, 'BudgetDisbursed mismatch');
    check(lower(move[0]) === lower(TREASURY) && lower(move[1]) === lower(RECIPIENT) && move[2] === AMOUNT, 'Transfer mismatch');
    const [treasuryBud, recipientBud, isPaid, done] = await Promise.all([balanceOf(TREASURY, at), balanceOf(RECIPIENT, at), paid(p.requestId, at), timelock('isOperationDone', [p.operationId], at)]);
    check(state === STATE.Executed && isPaid && done && treasuryBud === 9n * AMOUNT && recipientBud === AMOUNT, 'Payout state mismatch');
    Object.assign(facts, { paid: isPaid, treasuryBud, recipientBud });
  }
  return { events: expected.split(' '), ...facts };
}

function loadPacket(directory) {
  const packet = JSON.parse(readFileSync(join(directory, 'packet.json'), 'utf8'));
  check(packet.governor === GOVERNOR && packet.recipient === RECIPIENT && packet.amount === AMOUNT.toString(), 'Packet scope differs');
  for (const name of ['TC01', 'TC02']) check(JSON.stringify(plain(derive({ ...CASES[name], requestId: packet.cases[name].requestId }))) === JSON.stringify(packet.cases[name]), `${name} packet was altered`);
  check(packet.cases.TC01.requestId !== packet.cases.TC02.requestId, 'Request IDs must differ');
  return packet.cases;
}

function prepare(directory) {
  const path = join(directory, 'packet.json');
  check(!existsSync(path), 'Packet already exists');
  const cases = Object.fromEntries(Object.entries(CASES).map(([name, text]) => [name, derive({ ...text, requestId: `0x${randomBytes(32).toString('hex')}` })]));
  save(path, { authorization: AUTHORIZATION, chainId: '11155111', governor: GOVERNOR, treasury: TREASURY, timelock: TIMELOCK, recipient: RECIPIENT, amount: AMOUNT, cases });
  say(`packet written, sha256 ${sha256(readFileSync(path))}`);
  for (const [name, p] of Object.entries(cases)) say(`${name} request ${p.requestId} proposal ${p.proposalId}`);
}

/** No keys: prove the plan is currently sendable and within every limit. */
async function preflight(directory) {
  const packet = loadPacket(directory);
  await canonical();
  assertBeforeExpiry(EXPIRES);
  const path = join(directory, 'journal.json'), sent = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')).records : [];
  if (sent.length) { // a started plan is judged by its journal, not by the opening nonces
    for (const record of sent) say(`recorded ${record.n}/7 ${record.status} ${record.hash}`);
    say(`RESUME: ${sent.length} of 7 already recorded; those are only looked up, never signed again`);
    return;
  }
  for (const who of Object.keys(FIRST_NONCE)) {
    await requireNonce(who, FIRST_NONCE[who]);
    say(`${who} ${accounts[who]} nonce ${FIRST_NONCE[who]} balance ${await primary.read('eth_getBalance', [accounts[who], 'latest']).then(BigInt)} wei`);
  }
  await requireState(STEPS[0], packet.TC01);
  for (const step of [STEPS[0], STEPS[5]]) {
    const request = { from: accounts[step.who], to: GOVERNOR, value: '0x0', data: calldataFor(step, packet[step.tc]) };
    const gas = BigInt(await primary.read('eth_estimateGas', [request, 'latest']));
    say(`${step.tc} propose from ${step.who}: estimate ${gas} gas, at most ${gasLimit(gas) * FEE_PRICE} wei`);
  }
  const base = BigInt((await latestBlock()).baseFeePerGas);
  say(`base fee ${base} wei, tip ${TIP} wei, ceiling ${FEE_PRICE} wei per gas`);
  check(base + TIP <= FEE_PRICE, 'Fee market is above the authorized price');
  say(`authorization ends ${EXPIRES}, ${Math.floor((Date.parse(EXPIRES) - Date.now()) / 60000)} minutes left`);
  say('PREFLIGHT PASS');
}

async function run(directory, keystores, packetSha) {
  check(sha256(readFileSync(join(directory, 'packet.json'))) === packetSha, 'Packet is not the reviewed one');
  check(Date.now() >= Date.parse(OPENS), 'Authorization has not started');
  assertBeforeExpiry(EXPIRES);
  const packet = loadPacket(directory), path = join(directory, 'journal.json');
  const wallets = {};
  for (const who of Object.keys(FIRST_NONCE)) {
    const { path: file, passwordFd } = keystores[who];
    const wallet = await Wallet.fromEncryptedJson(readFileSync(file, 'utf8'), readFileSync(passwordFd, 'utf8').replace(/\r?\n$/, ''));
    check(lower(wallet.address) === lower(accounts[who]), `${who}: this keystore belongs to another address`);
    wallets[who] = wallet;
    say(`${who} unlocked ${accounts[who]}`);
  }
  const journal = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : { authorization: AUTHORIZATION, expires: EXPIRES, packetSha256: packetSha,
    runnerSha256: sha256(readFileSync(fileURLToPath(import.meta.url))), manifestSha256: sha256(manifestBytes), startedAt: new Date().toISOString(), status: 'RUNNING', records: [] };
  check(journal.packetSha256 === packetSha && journal.expires === EXPIRES, 'Journal belongs to another run');
  const persist = () => save(path, journal);
  const confirm = async (step, record) => {
    const p = packet[step.tc];
    const receipt = await waitConfirmed(rpc, record.hash, { timeoutMs: RECEIPT_TIMEOUT, pollMs: POLL });
    const twin = await until('second provider to confirm the receipt', 180, async () => {
      const [other, head] = await Promise.all([secondary.read('eth_getTransactionReceipt', [record.hash]), secondary.read('eth_blockNumber')]);
      return other && BigInt(head) >= BigInt(receipt.blockNumber) + 2n && other;
    });
    check(twin.blockHash === receipt.blockHash && twin.status === '0x1', 'Providers disagree on the receipt');
    check(lower(receipt.to) === lower(GOVERNOR) && lower(receipt.from) === lower(accounts[step.who]), 'Receipt parties mismatch');
    const price = BigInt(receipt.effectiveGasPrice), fee = price * BigInt(receipt.gasUsed);
    check(price <= FEE_PRICE, 'Paid more than the authorized gas price');
    const block = await primary.read('eth_getBlockByNumber', [receipt.blockNumber, false]);
    Object.assign(record, { status: 'CONFIRMED_K2', block: BigInt(receipt.blockNumber), blockHash: receipt.blockHash, blockTime: BigInt(block.timestamp),
      gasUsed: BigInt(receipt.gasUsed), effectiveGasPrice: price, feeWei: fee, outcome: await verifyOutcome(step, p, receipt), confirmedAt: new Date().toISOString() });
    delete record.sendError;
    persist();
    say(`${step.n}/7 CONFIRMED K2 block ${BigInt(receipt.blockNumber)} fee ${fee} wei ${record.hash}`);
  };
  const spent = () => journal.records.reduce((sum, record) => sum + BigInt(record.feeWei ?? 0), 0n);
  persist();
  for (const step of STEPS) {
    const p = packet[step.tc], label = `${step.n}/7 ${step.tc} ${step.kind} by ${step.who}`;
    const known = journal.records.find(record => record.n === step.n);
    if (known) { // after a restart: only look for the recorded hash, never sign this step again
      if (known.status !== 'CONFIRMED_K2') { say(`${label}: looking for the recorded hash`); await confirm(step, known); }
      continue;
    }
    if (step.n === 1) check(Date.parse(EXPIRES) - Date.now() >= Number(setting('TC_DEMO_MIN_START_MS', String(15 * 60000))), 'Not enough time left to start');
    if (step.n === 6) check(Date.parse(EXPIRES) - Date.now() >= Number(setting('TC_DEMO_MIN_TC02_MS', String(5 * 60000))), 'Not enough time left for TC02');
    await waitForTurn(step, p);
    const nonce = FIRST_NONCE[step.who] + STEPS.filter(other => other.n < step.n && other.who === step.who).length;
    const from = accounts[step.who], data = calldataFor(step, p), request = { from, to: GOVERNOR, value: '0x0', data };
    const guard = async () => { await canonical(); await requireNonce(step.who, nonce); await requireState(step, p); };
    await guard();
    const [answer] = governorAbi.decodeFunctionResult({ propose: 'propose(address[],uint256[],bytes[],string)', vote: 'castVote',
      queue: 'queue(address[],uint256[],bytes[],bytes32)', execute: 'execute(address[],uint256[],bytes[],bytes32)' }[step.kind], await primary.read('eth_call', [request, 'latest']));
    check(answer === (step.kind === 'vote' ? step.power : BigInt(p.proposalId)), 'Simulation returned an unexpected value');
    const gas = gasLimit(await primary.read('eth_estimateGas', [request, 'latest']));
    const [base, balance] = [BigInt((await latestBlock()).baseFeePerGas), BigInt(await primary.read('eth_getBalance', [from, 'latest']))];
    check(base + TIP <= FEE_PRICE, `Base fee ${base} is above the authorized price`);
    check(balance >= gas * FEE_PRICE, `${step.who} cannot cover the maximum fee`);
    check(spent() + gas * FEE_PRICE <= FEE_TOTAL, 'Total fee ceiling would be exceeded');
    const wanted = { type: 2, chainId: 11155111n, to: GOVERNOR, value: 0n, data, nonce, gasLimit: gas, maxFeePerGas: FEE_PRICE, maxPriorityFeePerGas: TIP };
    assertBeforeExpiry(EXPIRES);
    const raw = await wallets[step.who].signTransaction(wanted), signed = Transaction.from(raw);
    check(lower(signed.from) === lower(from) && Object.keys(wanted).every(key => (key === 'to' ? lower(signed.to) === lower(GOVERNOR) : signed[key] === wanted[key]))
      && signed.accessList.length === 0, 'Signed transaction differs from the plan');
    const record = { n: step.n, case: step.tc, action: step.kind, who: step.who, from, to: GOVERNOR, valueWei: 0n, nonce, dataSha256: sha256(Buffer.from(data.slice(2), 'hex')), requestId: p.requestId,
      proposalId: p.proposalId, gasLimit: gas, maxFeePerGas: FEE_PRICE, maxPriorityFeePerGas: TIP, hash: signed.hash, status: 'SIGNED', signedAt: new Date().toISOString() };
    journal.records.push(record); persist();
    if (TEST && process.env.TC_DEMO_FAULT === `expire-after-sign-${step.n}`) await sleep(Math.max(0, Date.parse(EXPIRES) - Date.now()) + 50);
    await guard(); // everything that could have changed while signing and writing is read again before the only send
    assertBeforeExpiry(EXPIRES);
    record.status = 'SENDING'; record.sentAt = new Date().toISOString(); persist();
    assertBeforeExpiry(EXPIRES);
    say(`${label}: sending ${signed.hash}`);
    try { check(lower(await primary.once('eth_sendRawTransaction', [raw], 20000)) === signed.hash, 'Provider returned another hash'); }
    catch (error) { record.sendError = error.message; persist(); say(`${label}: send answer unclear, looking for this hash only`); }
    await confirm(step, record);
  }
  const p = packet.TC02, closes = await governor('proposalDeadline', [p.proposalId]);
  say('all seven sent and confirmed; waiting for TC02 voting to close');
  await until('TC02 to close at K2', 900, async () => {
    const height = `0x${(BigInt(await primary.read('eth_blockNumber')) - 2n).toString(16)}`;
    return BigInt((await primary.read('eth_getBlockByNumber', [height, false])).timestamp) > closes;
  });
  await canonical();
  const block = await primary.read('eth_getBlockByNumber', [`0x${(BigInt(await primary.read('eth_blockNumber')) - 2n).toString(16)}`, false]), at = block.number;
  const [state, votes, quorum, isPaid, schedule, treasuryBud, recipientBud, first] = await Promise.all([governor('state', [p.proposalId], at), governor('proposalVotes', [p.proposalId], at),
    governor('quorum', [await governor('proposalSnapshot', [p.proposalId])], at), paid(p.requestId, at), timelock('getTimestamp', [p.operationId], at), balanceOf(TREASURY, at), balanceOf(RECIPIENT, at),
    governor('state', [packet.TC01.proposalId], at)]);
  check(state === STATE.Defeated && first === STATE.Executed && votes[0] === 0n && votes[1] === 100n * GOV && votes[2] === 0n && quorum === 200n * GOV, `TC02 is not Defeated as planned (state ${state})`);
  check(!isPaid && schedule === 0n && treasuryBud === 9n * AMOUNT && recipientBud === AMOUNT, 'TC02 changed money or the timelock');
  for (const who of Object.keys(FIRST_NONCE)) await requireNonce(who, FIRST_NONCE[who] + STEPS.filter(step => step.who === who).length);
  Object.assign(journal, { status: 'COMPLETE', finishedAt: new Date().toISOString(), totalFeeWei: spent(), final: { block: BigInt(at), blockHash: block.hash, blockTime: BigInt(block.timestamp),
    TC01: 'Executed', TC02: 'Defeated', TC02Votes: { for: votes[1] }, quorum, TC02Paid: isPaid, treasuryBud, recipientBud } });
  persist();
  say(`COMPLETE. TC01 Executed, TC02 Defeated at block ${BigInt(at)}. Treasury 9000 BUD, recipient 1000 BUD, total fees ${spent()} wei`);
}

const [command, target, ...rest] = process.argv.slice(2), directory = resolve(target ?? '.');
try {
  if (command === 'prepare') prepare(directory);
  else if (command === 'preflight') await preflight(directory);
  else if (command === 'run') await run(directory, JSON.parse(readFileSync(rest[0], 'utf8')), rest[1]);
  else throw new Error('usage: tc-demo.mjs prepare|preflight DIR | run DIR KEYSTORES.json PACKET_SHA256');
} catch (error) {
  say(`FAIL-STOP: ${error.message}`);
  const path = join(directory, 'journal.json');
  if (command === 'run' && existsSync(path)) {
    const journal = JSON.parse(readFileSync(path, 'utf8'));
    if (journal.status !== 'COMPLETE') save(path, { ...journal, status: 'STOPPED', stoppedAt: new Date().toISOString(), reason: error.message });
    say(`Nothing will be resent. State: ${path}`);
  }
  process.exitCode = 1;
}
