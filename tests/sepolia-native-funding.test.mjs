import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { chmod, link, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Transaction, Wallet, encryptKeystoreJson, getCreateAddress, keccak256, toQuantity } from 'ethers';
import { DEPLOYMENT_SOURCE, ENDPOINT, ROLES, fundSepoliaNative, reserveFundingJournal, validateFundingPacket } from '../scripts/fund_sepolia_native.mjs';
import { journal } from '../scripts/sepolia_cli.mjs';
import { SEPOLIA } from '../scripts/governance_sepolia.mjs';
import { spawn } from 'node:child_process';

// Fake chain and ephemeral keys only; secret-boundary cases create their own temporary encrypted fixtures. No human wallet or public RPC.
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const hash = number => `0x${BigInt(number).toString(16).padStart(64, '0')}`;
const order = ['A', 'B', 'C', 'D', 'funding', 'caller'];
const values = ['484175500000000', '308821000000000', '214547000000000', '484175500000000', '85199500000000', '461834500000000'];
function fixture() {
  const wallets = Object.fromEntries(ROLES.map((role, index) => [role, new Wallet(hash(index + 1))]));
  const accounts = Object.fromEntries(ROLES.map(role => [role, wallets[role].address]));
  const map = { format: 'dao-budget-sepolia-accounts-v1', chainId: '11155111', approvedSourceCommit: DEPLOYMENT_SOURCE,
    signerOwner: 'dung0611', accounts };
  const state = { now: Date.parse('2030-01-01T00:00:00.000Z'), sends: [], signed: [], snapshots: [], events: [],
    reserved: false, unlocked: false, balances: {}, nonces: {}, pendingNonces: {}, codes: {}, pendingCodes: {},
    pendingBalances: {}, receipts: new Map(), blocks: new Map(), price: 400000000n, estimate: 207391n,
    anchorHash: hash(100), genesis: SEPOLIA.genesisHash, chainId: '0xaa36a7', head: '0xc8', baseFee: 200000000n, failSend: null, corruptReceipt: null,
    beforeRpc: null, afterSign: null, persistHook: null };
  for (const role of ROLES) {
    const key = accounts[role].toLowerCase();
    state.balances[key] = role === 'deployer' ? 50000000000000000n : 0n;
    state.nonces[key] = 0n;
    state.pendingNonces[key] = 0n;
    state.codes[key] = '0x';
    state.pendingCodes[key] = '0x';
  }
  for (let nonce = 6; nonce <= 10; nonce++) {
    const key = getCreateAddress({ from: accounts.deployer, nonce }).toLowerCase();
    state.balances[key] = 0n;
    state.nonces[key] = 0n;
    state.pendingNonces[key] = 0n;
    state.codes[key] = '0x';
    state.pendingCodes[key] = '0x';
  }
  const packet = { format: 'dao-budget-sepolia-native-funding-v1', status: 'PROPOSED_UNSIGNED_NOT_AUTHORIZED',
    deploymentSource: DEPLOYMENT_SOURCE, accountsSha256: '', owner: 'dung0611', chainId: '11155111', endpoint: ENDPOINT,
    feeCapWei: '500000000', totalFundingOutflowCapWei: '2785363000000000', preserveDeployerReserveWei: '35854554500000000',
    totalCampaignReserveWei: '38639917500000000', validity: { createdAt: new Date(state.now).toISOString(),
      expiresAt: new Date(state.now + 300000).toISOString(), maxAgeSeconds: 300 }, anchor: { number: '100', hash: hash(100) },
    startingNonce: '0', initialBalancesWei: Object.fromEntries(ROLES.map(role => [role, String(state.balances[accounts[role].toLowerCase()])])),
    expectedActorNonces: Object.fromEntries(ROLES.map(role => [role, { latest: '0', pending: '0' }])),
    transactions: order.map((role, index) => ({ role, from: accounts.deployer, to: accounts[role], valueWei: values[index],
      nonce: String(index), gasLimit: '248870', gasEstimate: '207391' })) };
  async function rpc(method, params = []) {
    if (state.beforeRpc) await state.beforeRpc(method, params);
    const key = params[0]?.toLowerCase?.();
    switch (method) {
      case 'eth_chainId': return state.chainId;
      case 'eth_blockNumber': return state.head;
      case 'eth_getBlockByNumber': {
        if (params[0] === 'pending') return { gasLimit: '0x1c9c380', baseFeePerGas: toQuantity(state.baseFee) };
        if (BigInt(params[0]) === 0n) return { hash: state.genesis, number: '0x0' };
        if (BigInt(params[0]) === 100n) return { hash: state.anchorHash, number: '0x64' };
        const block = state.blocks.get(String(BigInt(params[0])));
        if (state.corruptReceipt === 'reorg') return { ...block, hash: hash(999) };
        if (state.corruptReceipt === 'membership') return { ...block, transactions: [hash(999)] };
        return block;
      }
      case 'eth_getCode': return (params[1] === 'pending' ? state.pendingCodes : state.codes)[key];
      case 'eth_getBalance': return toQuantity(params[1] === 'pending' && key in state.pendingBalances
        ? state.pendingBalances[key] : state.balances[key]);
      case 'eth_getTransactionCount': return toQuantity((params[1] === 'pending' ? state.pendingNonces : state.nonces)[key]);
      case 'eth_gasPrice': return toQuantity(state.price);
      case 'eth_estimateGas': return toQuantity(state.estimate);
      case 'eth_getTransactionReceipt': return state.receipts.get(key) ?? null;
      case 'eth_getTransactionByHash': {
        const tx = state.sends.find(candidate => candidate.hash === key);
        if (!tx) return null;
        const receipt = state.receipts.get(key);
        return { hash: tx.hash, from: tx.from, to: tx.to, nonce: toQuantity(tx.nonce),
          value: toQuantity(tx.value), gas: toQuantity(tx.gasLimit), gasPrice: toQuantity(tx.gasPrice),
          type: '0x0', chainId: toQuantity(tx.chainId), input: tx.data,
          blockNumber: receipt?.blockNumber ?? null, blockHash: receipt?.blockHash ?? null,
          transactionIndex: receipt?.transactionIndex ?? null };
      }
      case 'eth_sendRawTransaction': {
        const decoded = Transaction.from(params[0]);
        const expectedHash = keccak256(params[0]);
        const durable = state.snapshots.at(-1);
        assert.equal(durable.transactions.at(-1).transactionHash, expectedHash, 'signed identity must be durable before send');
        assert.equal(durable.transactions.at(-1).status, 'SIGNED');
        assert.equal(decoded.nonce, state.sends.length, 'no nonce is ever submitted twice');
        state.events.push(`send:${decoded.nonce}`);
        state.sends.push(decoded);
        const from = decoded.from.toLowerCase(), to = decoded.to.toLowerCase();
        state.nonces[from]++;
        state.pendingNonces[from]++;
        state.balances[from] -= decoded.value + 21000n * decoded.gasPrice;
        state.balances[to] += decoded.value;
        const number = 101n + BigInt(decoded.nonce), blockHash = hash(1000 + decoded.nonce);
        state.blocks.set(String(number), { hash: blockHash, number: toQuantity(number), transactions: [expectedHash] });
        state.receipts.set(expectedHash, { transactionHash: expectedHash, blockHash, blockNumber: toQuantity(number),
          transactionIndex: '0x0', status: '0x1', gasUsed: '0x5208', from: decoded.from,
          to: decoded.to, type: '0x0', effectiveGasPrice: toQuantity(decoded.gasPrice) });
        if (state.failSend === 'lost') throw new Error(`synthetic sensitive provider payload ${params[0]}`);
        if (state.failSend === 'mismatch') return hash(999);
        return expectedHash;
      }
      default: throw new Error(`Unexpected fake RPC method: ${method}`);
    }
  }
  function bytes() {
    const accountsBytes = Buffer.from(JSON.stringify(map));
    packet.accountsSha256 = sha(accountsBytes);
    const packetBytes = Buffer.from(JSON.stringify(packet));
    return { accountsBytes, packetBytes, approvedAccountsSha256: sha(accountsBytes), approvedPacketSha256: sha(packetBytes) };
  }
  async function reserveJournal() {
    assert.equal(state.reserved, false, 'fresh journal only');
    state.reserved = true;
    state.events.push('reserve');
    return async value => {
      const snapshot = structuredClone(value);
      state.snapshots.push(snapshot);
      state.events.push(`persist:${snapshot.transactions.at(-1)?.status ?? snapshot.status}`);
      if (state.persistHook) await state.persistHook(snapshot);
    };
  }
  async function loadSigner(expectedAddress) {
    assert.equal(expectedAddress, accounts.deployer);
    assert.equal(state.snapshots[0].status, 'RESERVED_BEFORE_UNLOCK');
    state.unlocked = true;
    state.events.push('unlock');
    return async ({ from, ...unsigned }) => {
      assert.equal(from, accounts.deployer);
      const raw = await wallets.deployer.signTransaction(unsigned);
      state.signed.push(Transaction.from(raw));
      if (state.afterSign) await state.afterSign(unsigned);
      return raw;
    };
  }
  const run = extra => fundSepoliaNative({ ...bytes(), rpc, reserveJournal, loadSigner, clock: () => state.now, ...extra });
  return { state, wallets, accounts, map, packet, bytes, rpc, reserveJournal, loadSigner, run };
}

async function fail(f, code, extra) {
  await assert.rejects(f.run(extra), error => error.message === code && error.code === code);
  assert.equal(f.state.sends.length, 0);
}

test('six legacy transfers use exact approved identities and fixed padded gas at fresh quote, with durable K2 receipts', async () => {
  const f = fixture();
  // Lower current estimate must never lower the explicitly approved gas limit.
  f.state.estimate = 21000n;
  const result = await f.run();
  assert.equal(result.status, 'FUNDED_K2');
  assert.equal(result.receipts.length, 6);
  assert.equal(f.state.sends.length, 6);
  assert.deepEqual(f.state.events.slice(0, 3), ['reserve', 'persist:RESERVED_BEFORE_UNLOCK', 'unlock']);
  f.state.sends.forEach((tx, index) => {
    assert.equal(tx.type, 0);
    assert.equal(tx.chainId, 11155111n);
    assert.equal(tx.from, f.accounts.deployer);
    assert.equal(tx.to, f.accounts[order[index]]);
    assert.equal(tx.nonce, index);
    assert.equal(tx.value, BigInt(values[index]));
    assert.equal(tx.gasLimit, 248870n);
    assert.equal(tx.gasPrice, 400000000n);
    assert.equal(tx.data, '0x');
    assert.equal(result.transactions[index].status, 'CONFIRMED_K2');
  });
  assert.ok(f.state.balances[f.accounts.deployer.toLowerCase()] >= 35854554500000000n);
  assert.ok(!JSON.stringify(result).includes('privateKey'));
});

test('each transfer signs at its own bounded live quote rather than the cap or the initial quote', async () => {
  const f = fixture();
  f.state.persistHook = snapshot => {
    if (snapshot.transactions.at(-1)?.status === 'CONFIRMED_K2') {
      f.state.price = 400000000n + BigInt(snapshot.receipts.length) * 10000000n;
    }
  };
  await f.run();
  assert.deepEqual(f.state.sends.map(tx => tx.gasPrice),
    [400000000n, 410000000n, 420000000n, 430000000n, 440000000n, 450000000n]);
});

test('raw packet and map SHA approvals are byte bindings, not reserialized equivalence', async () => {
  for (const target of ['packetBytes', 'accountsBytes']) {
    const f = fixture(), input = f.bytes();
    input[target] = Buffer.concat([input[target], Buffer.from('\n')]);
    await fail(f, target === 'packetBytes' ? 'PACKET_SHA_MISMATCH' : 'ACCOUNTS_SHA_MISMATCH', input);
    assert.equal(f.state.unlocked, false);
  }
});

const invalidPackets = [
  ['source', f => { f.packet.deploymentSource = hash(123).slice(2, 42); }, 'PACKET_BINDING_MISMATCH'],
  ['map source', f => { f.map.approvedSourceCommit = 'f'.repeat(40); }, 'ROLE_MAP_BINDING_MISMATCH'],
  ['owner', f => { f.packet.owner = 'not-owner'; }, 'PACKET_BINDING_MISMATCH'],
  ['chain', f => { f.packet.chainId = '1'; }, 'PACKET_BINDING_MISMATCH'],
  ['endpoint', f => { f.packet.endpoint += '/'; }, 'PACKET_BINDING_MISMATCH'],
  ['role', f => { f.packet.transactions[0].role = 'outsider'; }, 'TRANSACTION_APPROVAL_MISMATCH'],
  ['recipient', f => { f.packet.transactions[0].to = f.accounts.outsider; }, 'TRANSACTION_APPROVAL_MISMATCH'],
  ['sender', f => { f.packet.transactions[0].from = f.accounts.funding; }, 'TRANSACTION_APPROVAL_MISMATCH'],
  ['value', f => { f.packet.transactions[0].valueWei = '484175500000001'; }, 'TRANSACTION_APPROVAL_MISMATCH'],
  ['order', f => { f.packet.transactions.reverse(); }, 'TRANSACTION_APPROVAL_MISMATCH'],
  ['nonce', f => { f.packet.transactions[1].nonce = '0'; }, 'TRANSACTION_APPROVAL_MISMATCH'],
  ['gas', f => { f.packet.transactions[0].gasLimit = '248869'; }, 'TRANSACTION_APPROVAL_MISMATCH'],
  ['estimate', f => { f.packet.transactions[0].gasEstimate = '207390'; }, 'TRANSACTION_APPROVAL_MISMATCH'],
  ['cap', f => { f.packet.feeCapWei = '500000001'; }, 'RESERVE_OR_CAP_MISMATCH'],
  ['outflow', f => { f.packet.totalFundingOutflowCapWei = '2785363000000001'; }, 'RESERVE_OR_CAP_MISMATCH'],
  ['preserved reserve', f => { f.packet.preserveDeployerReserveWei = '0'; }, 'RESERVE_OR_CAP_MISMATCH'],
  ['campaign arithmetic', f => { f.packet.totalCampaignReserveWei = '38639917500000001'; }, 'RESERVE_OR_CAP_MISMATCH'],
  ['noncanonical integer', f => { f.packet.initialBalancesWei.A = '00'; }, 'NONCANONICAL_INTEGER'],
  ['duplicate role address', f => { f.map.accounts.A = f.accounts.B; }, 'DUPLICATE_ROLE'],
  ['zero address', f => { f.map.accounts.A = hash(0).slice(0, 42); }, 'INVALID_ADDRESS'],
  ['extra transaction field', f => { f.packet.transactions[0].data = '0x1234'; }, 'INVALID_TRANSACTION'],
  ['long validity', f => { f.packet.validity.expiresAt = new Date(f.state.now + 300001).toISOString(); }, 'INVALID_VALIDITY'],
];
for (const [name, mutate, code] of invalidPackets) test(`rejects unapproved ${name} before journal or private load`, async () => {
  const f = fixture();
  mutate(f);
  await fail(f, code);
  assert.equal(f.state.reserved, false);
  assert.equal(f.state.unlocked, false);
});

test('packet/map hashes must agree even when each raw file was explicitly approved', async () => {
  const f = fixture(), input = f.bytes();
  const packet = JSON.parse(input.packetBytes);
  packet.accountsSha256 = 'f'.repeat(64);
  input.packetBytes = Buffer.from(JSON.stringify(packet));
  input.approvedPacketSha256 = sha(input.packetBytes);
  await fail(f, 'PACKET_BINDING_MISMATCH', input);
});

test('optional public reference evidence is permitted without changing signable fields', () => {
  const f = fixture();
  f.packet.evidence = { publicIssue: '#20', unsigned: true };
  assert.equal(validateFundingPacket(f.bytes()).packet.evidence.publicIssue, '#20');
});

for (const [name, mutate, code] of [
  ['initial expiry', f => { f.state.now += 300000; }, 'PACKET_EXPIRED_OR_FUTURE'],
  ['future creation', f => { f.state.now--; }, 'PACKET_EXPIRED_OR_FUTURE'],
  ['wrong chain', f => { f.state.chainId = '0x1'; }, 'FUNDING_OPERATION_FAILED'],
  ['wrong genesis', f => { f.state.genesis = hash(99); }, 'FUNDING_OPERATION_FAILED'],
  ['anchor reorg', f => { f.state.anchorHash = hash(99); }, 'ANCHOR_NOT_CANONICAL'],
  ['insufficient anchor descendants', f => { f.state.head = '0x65'; }, 'ANCHOR_NOT_K2'],
  ['fee rise', f => { f.state.price = 500000001n; }, 'FEE_CAP_EXCEEDED'],
  ['headroom rise', f => { f.state.estimate = 207392n; }, 'GAS_HEADROOM_EXCEEDED'],
  ['code drift', f => { f.state.codes[f.accounts.A.toLowerCase()] = '0x6000'; }, 'ACTOR_CODE_DRIFT'],
  ['pending code drift', f => { f.state.pendingCodes[f.accounts.outsider.toLowerCase()] = '0x6000'; }, 'ACTOR_CODE_DRIFT'],
  ['actor nonce drift', f => { f.state.nonces[f.accounts.A.toLowerCase()] = 1n; }, 'ACTOR_NONCE_DRIFT'],
  ['pending nonce drift', f => { f.state.pendingNonces[f.accounts.deployer.toLowerCase()] = 1n; }, 'ACTOR_NONCE_DRIFT'],
  ['recipient balance drift', f => { f.state.balances[f.accounts.A.toLowerCase()] = 1n; }, 'ACTOR_BALANCE_DRIFT'],
  ['pending balance drift', f => { f.state.pendingBalances[f.accounts.A.toLowerCase()] = 1n; }, 'PENDING_BALANCE_DRIFT'],
]) test(`public preflight stops ${name} before any private material is loaded`, async () => {
  const f = fixture();
  mutate(f);
  await fail(f, code);
  assert.equal(f.state.unlocked, false);
  assert.equal(f.state.reserved, false);
});

test('deployer must cover full remaining gross cap plus preserved deployment reserve', async () => {
  const f = fixture(), key = f.accounts.deployer.toLowerCase();
  f.state.balances[key] = 38639917500000000n - 1n;
  f.packet.initialBalancesWei.deployer = String(f.state.balances[key]);
  await fail(f, 'INSUFFICIENT_PRESERVED_RESERVE');
});

test('existing durable journal is never reused and signer is not unlocked', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'synthetic-native-funding-'));
  try {
    const path = join(directory, 'journal.json'), existing = await journal(path);
    await existing({ sentinel: 'synthetic-existing-journal' });
    const f = fixture();
    await fail(f, 'FUNDING_OPERATION_FAILED', { reserveJournal: () => journal(path) });
    assert.equal(f.state.unlocked, false);
    assert.deepEqual(JSON.parse(await readFile(path, 'utf8')), { sentinel: 'synthetic-existing-journal' });
  } finally { await rm(directory, { recursive: true, force: true }); }
});

for (const [name, mutate, code] of [
  ['expiry', f => { f.state.now += 300000; }, 'PACKET_EXPIRED_OR_FUTURE'],
  ['sender latest nonce', f => { f.state.nonces[f.accounts.deployer.toLowerCase()]++; }, 'ACTOR_NONCE_DRIFT'],
  ['sender pending nonce', f => { f.state.pendingNonces[f.accounts.deployer.toLowerCase()]++; }, 'ACTOR_NONCE_DRIFT'],
  ['actor nonce', f => { f.state.pendingNonces[f.accounts.outsider.toLowerCase()]++; }, 'ACTOR_NONCE_DRIFT'],
  ['recipient balance', f => { f.state.balances[f.accounts.A.toLowerCase()]++; }, 'ACTOR_BALANCE_DRIFT'],
  ['code', f => { f.state.pendingCodes[f.accounts.A.toLowerCase()] = '0x60'; }, 'ACTOR_CODE_DRIFT'],
  ['fee', f => { f.state.price = 500000001n; }, 'FEE_CAP_EXCEEDED'],
  ['base fee', f => { f.state.baseFee = f.state.price + 1n; }, 'SIGNED_PRICE_BELOW_BASE_FEE'],
  ['estimate', f => { f.state.estimate = 207392n; }, 'GAS_HEADROOM_EXCEEDED'],
]) test(`asynchronous signing cannot bypass fresh ${name} gate`, async () => {
  const f = fixture();
  f.state.afterSign = () => mutate(f);
  await fail(f, code);
  assert.equal(f.state.signed.length, 1);
  assert.equal(f.state.snapshots.at(-1).status, 'FAIL_STOP');
});

test('expiry while persisting signed identity stops before send and retains its hash and nonce', async () => {
  const f = fixture();
  f.state.persistHook = snapshot => {
    if (snapshot.transactions.at(-1)?.status === 'SIGNED') f.state.now += 300000;
  };
  await fail(f, 'PACKET_EXPIRED_OR_FUTURE');
  const durable = f.state.snapshots.at(-1);
  assert.equal(durable.transactions[0].transactionHash, f.state.signed[0].hash);
  assert.equal(durable.transactions[0].nonce, '0');
});

for (const count of [1, 2]) test(`300-second expiry after ${count} canonical transfers retains prefix and never auto-resumes`, async () => {
  const f = fixture();
  f.state.persistHook = snapshot => {
    if (snapshot.receipts.length === count) f.state.now = Date.parse(f.packet.validity.expiresAt);
  };
  await assert.rejects(f.run(), { code: 'PACKET_EXPIRED_OR_FUTURE' });
  const retained = f.state.snapshots.at(-1);
  assert.equal(retained.status, 'FAIL_STOP');
  assert.equal(retained.receipts.length, count);
  assert.equal(retained.transactions.length, count);
  assert.ok(retained.transactions.every(record => record.status === 'CONFIRMED_K2'));
  assert.deepEqual(f.state.sends.map(transaction => transaction.nonce), Array.from({ length: count }, (_, index) => index));
  assert.ok(retained.receipts.every((receipt, index) => receipt.transactionHash === f.state.sends[index].hash));
});

for (const field of ['chainId', 'nonce', 'to', 'value', 'gasLimit', 'gasPrice', 'data', 'type', 'from']) {
  test(`decoded signed ${field} mismatch cannot reach transport`, async () => {
    const f = fixture();
    await fail(f, 'SIGNED_TRANSACTION_MISMATCH', { loadSigner: async () => async ({ from, ...unsigned }) => {
      let wallet = f.wallets.deployer;
      switch (field) {
        case 'chainId': unsigned.chainId = 1n; break;
        case 'nonce': unsigned.nonce = 1; break;
        case 'to': unsigned.to = f.accounts.outsider; break;
        case 'value': unsigned.value++; break;
        case 'gasLimit': unsigned.gasLimit--; break;
        case 'gasPrice': unsigned.gasPrice++; break;
        case 'data': unsigned.data = '0x1234'; break;
        case 'type': unsigned.type = 1; break;
        case 'from': wallet = f.wallets.funding; break;
      }
      return wallet.signTransaction(unsigned);
    } });
  });
}

for (const kind of ['lost', 'mismatch']) test(`ambiguous ${kind} submission preserves hash without duplicate send`, async () => {
  const f = fixture();
  f.state.failSend = kind;
  await assert.rejects(f.run(), error => error.code === 'FUNDING_OPERATION_FAILED'
    && !error.message.includes('synthetic sensitive'));
  assert.equal(f.state.sends.length, 1);
  const durable = f.state.snapshots.at(-1);
  assert.equal(durable.status, 'FAIL_STOP');
  assert.equal(durable.transactions[0].transactionHash, f.state.sends[0].hash);
  assert.equal(durable.transactions[0].nonce, '0');
  assert.equal(durable.receipts.length, 0);
});

for (const kind of ['reorg', 'membership']) test(`canonical K2 ${kind} failure stops without retry`, async () => {
  const f = fixture();
  f.state.corruptReceipt = kind;
  await assert.rejects(f.run(), { code: 'FUNDING_OPERATION_FAILED' });
  assert.equal(f.state.sends.length, 1);
  assert.equal(f.state.snapshots.at(-1).receipts.length, 0);
  assert.equal(f.state.snapshots.at(-1).transactions[0].transactionHash, f.state.sends[0].hash);
});

for (const kind of ['lost', 'mismatch', 'reorg', 'membership', 'nonce', 'balance', 'reserve', 'estimate']) {
  test(`partial confirmation survives subsequent ${kind} fail-stop with no duplicate nonce`, async () => {
    const f = fixture();
    f.state.persistHook = snapshot => {
      if (snapshot.receipts.length !== 1 || snapshot.transactions.length !== 1) return;
      if (kind === 'lost' || kind === 'mismatch') f.state.failSend = kind;
      else if (kind === 'reorg' || kind === 'membership') f.state.corruptReceipt = kind;
      else if (kind === 'nonce') f.state.pendingNonces[f.accounts.deployer.toLowerCase()] = 9n;
      else if (kind === 'balance') f.state.balances[f.accounts.B.toLowerCase()] = 1n;
      else if (kind === 'reserve') f.state.balances[f.accounts.deployer.toLowerCase()] = 1n;
      else f.state.estimate = 207392n;
    };
    await assert.rejects(f.run());
    const durable = f.state.snapshots.at(-1);
    assert.equal(durable.status, 'FAIL_STOP');
    assert.equal(durable.receipts.length, 1);
    assert.equal(durable.receipts[0].transactionHash, f.state.sends[0].hash);
    assert.equal(durable.transactions[0].status, 'CONFIRMED_K2');
    assert.equal(f.state.sends.length, ['lost', 'mismatch', 'reorg', 'membership'].includes(kind) ? 2 : 1);
    assert.equal(new Set(f.state.sends.map(tx => tx.nonce)).size, f.state.sends.length);
  });
}

test('durable reservation failure prevents unlock and any signing', async () => {
  const f = fixture();
  await fail(f, 'FUNDING_OPERATION_FAILED', { reserveJournal: async () => async () => { throw new Error('synthetic fsync failure'); } });
  assert.equal(f.state.unlocked, false);
  assert.equal(f.state.signed.length, 0);
});

test('signed identity fsync failure prevents submission, preserving prior receipts', async () => {
  const f = fixture();
  f.state.persistHook = snapshot => {
    if (snapshot.transactions.at(-1)?.status === 'SIGNED' && snapshot.transactions.length === 2) throw new Error('synthetic fsync failure');
  };
  await assert.rejects(f.run(), { code: 'FUNDING_OPERATION_FAILED' });
  assert.equal(f.state.sends.length, 1);
  assert.equal(f.state.snapshots.at(-1).receipts.length, 1);
});

test('human CLI leaves exclusive-use and backup approvals pending until explicitly attested', async () => {
  const { main } = await import('../scripts/fund_sepolia_native.mjs');
  const common = {
    '--packet': '/synthetic/public-packet.json', '--accounts': '/synthetic/public-accounts.json',
    '--deployer-keystore': '/synthetic/not-read/keystore', '--output': '/synthetic/not-created/journal.json',
    '--approve-chain': '11155111', '--approve-source': DEPLOYMENT_SOURCE,
    '--approve-packet-sha256': 'a'.repeat(64), '--approve-accounts-sha256': 'b'.repeat(64),
    '--approve-toolkit-head': 'c'.repeat(40), '--approve-fee-cap-wei': '500000000',
    '--approve-outflow-cap-wei': '2785363000000000', '--approve-valid-until': '2030-01-01T00:05:00.000Z',
    '--authorization-ref': 'synthetic-test-only-public-approval',
    '--attest-exclusive-use': 'PENDING', '--acknowledge-off-machine-backup': 'PENDING',
  };
  const errors = [], previous = console.error;
  console.error = value => errors.push(JSON.parse(value));
  try {
    assert.equal(await main(Object.entries(common).flat()), 1);
    assert.equal(errors.at(-1).error, 'EXCLUSIVE_USE_ATTESTATION_REQUIRED');
    common['--attest-exclusive-use'] = 'CONFIRMED_BY_OWNER';
    assert.equal(errors.at(-1).failureEvidence, null);
    assert.equal(await main(Object.entries(common).flat()), 1);
    assert.equal(errors.at(-1).error, 'OFF_MACHINE_BACKUP_ACKNOWLEDGEMENT_REQUIRED');
  } finally { console.error = previous; }
});

test('signed approval object cannot be changed by the signer', async () => {
  const f = fixture();
  await fail(f, 'FUNDING_OPERATION_FAILED', { loadSigner: async () => async unsigned => {
    unsigned.to = f.accounts.outsider;
    return f.wallets.deployer.signTransaction(unsigned);
  } });
});

test('headroom increase during signed journal persistence stops before submission', async () => {
  const f = fixture();
  f.state.persistHook = snapshot => {
    if (snapshot.transactions.at(-1)?.status === 'SIGNED') f.state.estimate = 207392n;
  };
  await fail(f, 'GAS_HEADROOM_EXCEEDED');
  assert.ok(f.state.snapshots.at(-1).transactions[0].transactionHash);
});

test('final funded state is rechecked after the last canonical receipt', async () => {
  const f = fixture();
  f.state.persistHook = snapshot => {
    if (snapshot.receipts.length === 6) f.state.pendingNonces[f.accounts.caller.toLowerCase()] = 1n;
  };
  await assert.rejects(f.run(), { code: 'ACTOR_NONCE_DRIFT' });
  assert.equal(f.state.sends.length, 6);
  assert.equal(f.state.snapshots.at(-1).receipts.length, 6);
  assert.equal(f.state.snapshots.at(-1).status, 'FAIL_STOP');
});

test('six confirmed transfers finish FUNDED_K2 when final base fee crosses 444444445 without prospective fee RPC reads', async () => {
  const f = fixture();
  let final = false, finalFeeReads = 0;
  f.state.persistHook = snapshot => {
    if (snapshot.status !== 'RESERVED_BEFORE_UNLOCK' || snapshot.receipts.length !== 6) return;
    final = true;
    f.state.baseFee = 444444445n;
    f.state.price = 500000001n;
  };
  f.state.beforeRpc = (method, params) => {
    if (final && (method === 'eth_gasPrice' || (method === 'eth_getBlockByNumber' && params[0] === 'pending'))) {
      finalFeeReads++;
    }
  };
  const result = await f.run();
  assert.equal(final, true);
  assert.equal(result.status, 'FUNDED_K2');
  assert.equal(result.receipts.length, 6);
  assert.equal(finalFeeReads, 0);
  assert.deepEqual(f.state.sends.map(tx => tx.gasPrice), Array(6).fill(400000000n));
  assert.ok(result.transactions.every(tx => tx.status === 'CONFIRMED_K2' && tx.gasPriceWei === '400000000'));
});

for (const [name, mutate, code] of [
  ['expiry', f => { f.state.now = Date.parse(f.packet.validity.expiresAt); }, 'PACKET_EXPIRED_OR_FUTURE'],
  ['chain drift', f => { f.state.chainId = '0x1'; }, 'FUNDING_OPERATION_FAILED'],
  ['genesis drift', f => { f.state.genesis = hash(99); }, 'FUNDING_OPERATION_FAILED'],
  ['anchor reorg', f => { f.state.anchorHash = hash(99); }, 'ANCHOR_NOT_CANONICAL'],
  ['anchor K2 loss', f => { f.state.head = '0x65'; }, 'ANCHOR_NOT_K2'],
  ['actor code drift', f => { f.state.pendingCodes[f.accounts.outsider.toLowerCase()] = '0x60'; }, 'ACTOR_CODE_DRIFT'],
  ['recipient balance drift', f => { f.state.balances[f.accounts.A.toLowerCase()]++; }, 'ACTOR_BALANCE_DRIFT'],
  ['pending balance drift', f => { f.state.pendingBalances[f.accounts.A.toLowerCase()] = 1n; }, 'PENDING_BALANCE_DRIFT'],
  ['reserve loss', f => { f.state.balances[f.accounts.deployer.toLowerCase()] = 35854554500000000n - 1n; }, 'INSUFFICIENT_PRESERVED_RESERVE'],
  ['receipt reorg', f => { f.state.blocks.get('101').hash = hash(99); }, 'PREFIX_REORG'],
  ['receipt identity drift', f => { f.state.receipts.get(f.state.sends[0].hash).from = f.accounts.outsider; }, 'RECEIPT_IDENTITY_MISMATCH'],
  ['receipt price drift', f => { f.state.receipts.get(f.state.sends[0].hash).effectiveGasPrice = toQuantity(400000001n); }, 'PREFIX_PRICE_MISMATCH'],
  ['receipt K2 loss', f => { f.state.head = '0x6b'; }, 'PREFIX_NOT_K2'],
]) test(`fee-free final reconciliation still fail-stops ${name}`, async () => {
  const f = fixture();
  let changed = false;
  f.state.persistHook = snapshot => {
    if (changed || snapshot.receipts.length !== 6) return;
    changed = true;
    f.state.baseFee = 444444445n;
    mutate(f);
  };
  await assert.rejects(f.run(), error => {
    assert.equal(error.code, code);
    assert.equal(error.failureEvidence.phase, 'FINAL_RECONCILIATION');
    return true;
  });
  const retained = f.state.snapshots.at(-1);
  assert.equal(retained.status, 'FAIL_STOP');
  assert.equal(retained.receipts.length, 6);
  assert.ok(retained.transactions.every(tx => tx.status === 'CONFIRMED_K2'));
  assert.equal(f.state.sends.length, 6);
});

test('fee-free final reconciliation retains the frozen signed price even when transaction and receipt prices agree', async () => {
  const f = fixture();
  let final = false;
  f.state.persistHook = snapshot => { if (snapshot.receipts.length === 6) final = true; };
  const rpc = async (method, params = []) => {
    const result = await f.rpc(method, params);
    if (final && method === 'eth_getTransactionByHash') return { ...result, gasPrice: toQuantity(400000001n) };
    if (final && method === 'eth_getTransactionReceipt') return { ...result, effectiveGasPrice: toQuantity(400000001n) };
    return result;
  };
  await assert.rejects(f.run({ rpc }), { code: 'SESSION_RECEIPT_CHANGED' });
  assert.equal(f.state.sends.length, 6);
  assert.equal(f.state.snapshots.at(-1).status, 'FAIL_STOP');
  assert.equal(f.state.snapshots.at(-1).transactions[0].gasPriceWei, '400000000');
});

test('expiry during final receipt verification still prevents FUNDED_K2', async () => {
  const f = fixture();
  let final = false, receiptReads = 0;
  f.state.persistHook = snapshot => { if (snapshot.receipts.length === 6) final = true; };
  f.state.beforeRpc = method => {
    if (final && method === 'eth_getTransactionReceipt') {
      receiptReads++;
      f.state.now = Date.parse(f.packet.validity.expiresAt);
    }
  };
  await assert.rejects(f.run(), { code: 'PACKET_EXPIRED_OR_FUTURE' });
  assert.ok(receiptReads > 0);
  assert.equal(f.state.sends.length, 6);
  assert.equal(f.state.snapshots.at(-1).status, 'FAIL_STOP');
});

for (const [name, field, value, code] of [
  ['malformed quote', 'eth_gasPrice', true, 'UNKNOWN_RPC_QUANTITY'],
  ['malformed base fee', 'baseFeePerGas', true, 'UNKNOWN_RPC_QUANTITY'],
  ['excess quote', 'eth_gasPrice', toQuantity(500000001n), 'FEE_CAP_EXCEEDED'],
  ['excess base fee headroom', 'baseFeePerGas', toQuantity(444444445n), 'FEE_CAP_EXCEEDED'],
]) test(`after one confirmation ${name} still stops before the next signature or send`, async () => {
  const f = fixture();
  let next = false;
  f.state.persistHook = snapshot => { if (snapshot.receipts.length === 1) next = true; };
  const rpc = async (method, params = []) => {
    if (next && field === method) return value;
    const result = await f.rpc(method, params);
    if (next && field === 'baseFeePerGas' && method === 'eth_getBlockByNumber' && params[0] === 'pending') {
      return { ...result, baseFeePerGas: value };
    }
    return result;
  };
  await assert.rejects(f.run({ rpc }), error => {
    assert.equal(error.code, code);
    assert.equal(error.failureEvidence.phase, 'PRE_SIGN_GATE');
    return true;
  });
  assert.equal(f.state.signed.length, 1);
  assert.equal(f.state.sends.length, 1);
  assert.equal(f.state.snapshots.at(-1).receipts.length, 1);
  assert.equal(f.state.snapshots.at(-1).status, 'FAIL_STOP');
});

for (const changedPrefix of [false, true]) test(`complete approved suffix ${changedPrefix ? 'still rejects changed prefix membership' : 'finishes without final prospective fee reads'}`, async () => {
  const f = fixture();
  const original = f.bytes();
  f.state.persistHook = snapshot => {
    if (snapshot.receipts.length === 4) f.state.now = Date.parse(f.packet.validity.expiresAt);
  };
  await assert.rejects(f.run(), { code: 'PACKET_EXPIRED_OR_FUTURE' });
  const previousJournal = f.state.snapshots.at(-1);
  const canonicalPrefix = f.state.sends.map(tx => {
    const receipt = f.state.receipts.get(tx.hash);
    return { nonce: String(tx.nonce), transactionHash: tx.hash, blockNumber: String(BigInt(receipt.blockNumber)),
      blockHash: receipt.blockHash, transactionIndex: '0', gasUsed: String(BigInt(receipt.gasUsed)),
      effectiveGasPrice: String(tx.gasPrice), spentWei: String(tx.value + BigInt(receipt.gasUsed) * tx.gasPrice) };
  });
  const remainder = { ...f.packet, format: 'dao-budget-sepolia-native-funding-remainder-v1',
    originalPacketRaw: original.packetBytes.toString('utf8'), originalPacketSha256: original.approvedPacketSha256,
    journalSha256: sha(JSON.stringify(previousJournal)),
    validity: { createdAt: new Date(f.state.now).toISOString(), expiresAt: new Date(f.state.now + 300000).toISOString(), maxAgeSeconds: 300 },
    anchor: { number: '104', hash: f.state.blocks.get('104').hash }, startingNonce: '4', canonicalPrefix,
    prefixSpentWei: String(canonicalPrefix.reduce((sum, proof) => sum + BigInt(proof.spentWei), 0n)),
    initialBalancesWei: Object.fromEntries(ROLES.map(role => [role, String(f.state.balances[f.accounts[role].toLowerCase()])])),
    expectedActorNonces: Object.fromEntries(ROLES.map(role => [role, { latest: role === 'deployer' ? '4' : '0', pending: role === 'deployer' ? '4' : '0' }])),
    transactions: f.packet.transactions.slice(4), exclusiveUseAttestation: 'PENDING', offMachineBackupAcknowledgement: 'PENDING' };
  const packetBytes = Buffer.from(JSON.stringify(remainder));
  let final = false, finalFeeReads = 0, reservations = 0;
  f.state.persistHook = null;
  f.state.beforeRpc = (method, params) => {
    if (final && (method === 'eth_gasPrice' || (method === 'eth_getBlockByNumber' && params[0] === 'pending'))) finalFeeReads++;
  };
  const run = () => f.run({ packetBytes, approvedPacketSha256: sha(packetBytes), reserveJournal: async () => {
    assert.equal(++reservations, 1, 'new suffix journal is reserved only once');
    return async manifest => {
      f.state.snapshots.push(structuredClone(manifest));
      if (manifest.receipts.length !== 2) return;
      final = true;
      f.state.baseFee = 444444445n;
      if (changedPrefix) f.state.blocks.get('101').transactions = [hash(9000)];
    };
  } });
  if (changedPrefix) await assert.rejects(run(), { code: 'PREFIX_MEMBERSHIP_MISMATCH' });
  else {
    const result = await run();
    assert.equal(result.status, 'FUNDED_K2');
    assert.deepEqual(result.transactions.map(tx => tx.nonce), ['4', '5']);
    assert.equal(result.receipts.length, 2);
  }
  assert.equal(final, true);
  assert.equal(finalFeeReads, 0);
  assert.equal(f.state.sends.length, 6);
  assert.equal(f.state.snapshots.at(-1).status, changedPrefix ? 'FAIL_STOP' : 'FUNDED_K2');
});

test('journal uses new owned0700 parent; refuses unsafe/symlink parents and existing output', async () => {
  const temporary = await mkdtemp(join(tmpdir(), 'synthetic-funding-journal-'));
  try {
    const output = join(temporary, 'journal.json');
    const persist = await reserveFundingJournal(output);
    await persist({ status: 'SYNTHETIC_ONLY' });
    const original = await readFile(output);
    await assert.rejects(reserveFundingJournal(output), { code: 'EEXIST' });
    assert.deepEqual(await readFile(output), original);
    const unsafe = join(temporary, 'unsafe');
    await mkdir(unsafe, { mode: 0o755 });
    await assert.rejects(reserveFundingJournal(join(unsafe, 'never-created.json')), { code: 'PRIVATE_DIRECTORY_REQUIRED' });
    await chmod(unsafe, 0o700);
    const alias = join(temporary, 'alias');
    await symlink(unsafe, alias);
    await assert.rejects(reserveFundingJournal(join(alias, 'never-created.json')), { code: 'UNSAFE_PRIVATE_PATH' });
  } finally { await rm(temporary, { recursive: true, force: true }); }
});

for (const kind of ['happy', 'password', 'address', 'permissions', 'symlink', 'hardlink', 'KDF', 'missing-address', 'regular-FD', 'ambiguous-crypto', 'ambiguous-kdf', 'ambiguous-cipher']) {
  test(`synthetic encrypted key and anonymous FD3: ${kind}`, async () => {
    const temporary = await mkdtemp(join(tmpdir(), 'synthetic-funding-key-'));
    const wallet = new Wallet(hash(42)), password = 'synthetic-test-fixture-only';
    try {
      const store = JSON.parse(await encryptKeystoreJson({ address: wallet.address, privateKey: wallet.privateKey },
        password, { scrypt: { N: 1024, r: 8, p: 1 } }));
      const crypto = store.crypto ?? store.Crypto;
      if (kind === 'KDF') crypto.kdfparams.n = 2 ** 30;
      if (kind === 'ambiguous-crypto') {
        store.crypto = structuredClone(store.Crypto);
        store.Crypto.kdfparams.n = 3; // Invalid, not expensive if the guard regresses.
      }
      if (kind === 'ambiguous-kdf') crypto.kdfparams = { N: 3, ...crypto.kdfparams };
      if (kind === 'ambiguous-cipher') crypto.cipherparams = { IV: '00', ...crypto.cipherparams };
      if (kind === 'missing-address') delete store.address;
      const file = join(temporary, 'synthetic.json');
      await writeFile(file, JSON.stringify(store), { mode: kind === 'permissions' ? 0o644 : 0o600 });
      let input = file;
      if (kind === 'symlink') { input = join(temporary, 'alias.json'); await symlink(file, input); }
      if (kind === 'hardlink') await link(file, join(temporary, 'second-link.json'));
      const expected = kind === 'address' ? new Wallet(hash(43)).address : wallet.address;
      const code = `
        import { loadFundingSigner } from ${JSON.stringify(new URL('../scripts/fund_sepolia_native.mjs', import.meta.url).href)};
        import { Transaction } from 'ethers';
        try {
          const sign = await loadFundingSigner(process.argv[1], process.argv[2]);
          const raw = await sign({from:process.argv[2],type:0,chainId:11155111n,nonce:0,
            to:process.argv[2],value:1n,gasLimit:248870n,gasPrice:53n,data:'0x'});
          const tx=Transaction.from(raw);
          console.log(JSON.stringify({status:'SYNTHETIC_ONLY_NO_RPC',from:tx.from,value:String(tx.value),gas:String(tx.gasLimit)}));
        } catch(error) { console.log(JSON.stringify({status:'REFUSED',code:error.code})); }
      `;
      // Bash process substitution produces a true anonymous FIFO; Node's stdio:'pipe'
      // is a socketpair on Linux and deliberately does not satisfy the production guard.
      const shell = kind === 'regular-FD' ? 'exec 3< "$1"; shift; exec "$@"' : 'exec 3< <(cat); exec "$@"';
      const args = kind === 'regular-FD' ? [file] : [];
      const child = spawn('bash', ['-c', shell, 'synthetic-funding-test', ...args,
        process.execPath, '--input-type=module', '-e', code, input, expected], { cwd: new URL('../', import.meta.url), stdio: ['pipe', 'pipe', 'pipe'] });
      let stdout = '', stderr = '';
      child.stdout.on('data', bytes => { stdout += bytes; });
      child.stderr.on('data', bytes => { stderr += bytes; });
      child.stdin.on('error', error => { if (error.code !== 'EPIPE') throw error; });
      child.stdin.end(kind === 'password' ? 'synthetic-wrong-password' : password);
      const exit = await new Promise((resolve, reject) => { child.on('error', reject); child.on('close', resolve); });
      assert.equal(exit, 0, stderr);
      const result = JSON.parse(stdout);
      if (kind === 'happy') assert.deepEqual(result, { status: 'SYNTHETIC_ONLY_NO_RPC', from: wallet.address, value: '1', gas: '248870' });
      else {
        const codes = { password: 'FUNDING_OPERATION_FAILED', address: 'KEYSTORE_ADDRESS_MISMATCH',
          permissions: 'PRIVATE_FILE_REQUIRED', symlink: 'UNSAFE_KEYSTORE_PATH', hardlink: 'PRIVATE_FILE_REQUIRED',
          KDF: 'UNSUPPORTED_KDF', 'missing-address': 'KEYSTORE_ADDRESS_MISMATCH', 'regular-FD': 'ANONYMOUS_PASSWORD_PIPE_REQUIRED',
          'ambiguous-crypto': 'AMBIGUOUS_KEYSTORE_FIELDS', 'ambiguous-kdf': 'AMBIGUOUS_KEYSTORE_FIELDS', 'ambiguous-cipher': 'AMBIGUOUS_KEYSTORE_FIELDS' };
        assert.deepEqual(result, { status: 'REFUSED', code: codes[kind] });
      }
      assert.equal(stderr, '');
      assert.ok(!stdout.includes(password) && !stdout.includes(wallet.privateKey) && !stdout.includes(crypto.ciphertext));
    } finally { await rm(temporary, { recursive: true, force: true }); }
  });
}

test('original packet expires during durable reservation before any private load', async () => {
  const f = fixture();
  f.state.persistHook = snapshot => {
    if (snapshot.status === 'RESERVED_BEFORE_UNLOCK') f.state.now += 300000;
  };
  await fail(f, 'PACKET_EXPIRED_OR_FUTURE');
  assert.equal(f.state.unlocked, false);
  assert.equal(f.state.signed.length, 0);
});

test('expiry while persisting unsigned intent prevents starting a signature', async () => {
  const f = fixture();
  f.state.persistHook = snapshot => {
    if (snapshot.transactions.at(-1)?.status === 'AWAITING_SIGNER') f.state.now += 300000;
  };
  await fail(f, 'PACKET_EXPIRED_OR_FUTURE');
  assert.equal(f.state.signed.length, 0);
  assert.equal(f.state.sends.length, 0);
});

for (const role of ROLES) test(`original ${role} nonce must be zero even when approved packet and chain agree`, async () => {
  const f = fixture(), address = f.accounts[role].toLowerCase();
  f.packet.expectedActorNonces[role] = { latest: '1', pending: '1' };
  f.state.nonces[address] = 1n;
  f.state.pendingNonces[address] = 1n;
  await fail(f, 'INITIAL_ACTOR_NONCE_NOT_ZERO');
  assert.equal(f.state.reserved, false);
  assert.equal(f.state.unlocked, false);
  assert.equal(f.state.sends.length, 0);
});

for (const kind of ['one-descendant-reinclusion', 'K2-reinclusion', 'membership', 'reverted', 'missing']) {
  test(`final handoff refuses changed current-session ${kind} without resending`, async () => {
    const f = fixture();
    let changed = false;
    f.state.persistHook = snapshot => {
      if (changed || snapshot.receipts.length !== 6) return;
      changed = true;
      const hashes = f.state.sends.map(tx => tx.hash);
      if (kind === 'one-descendant-reinclusion' || kind === 'K2-reinclusion') {
        const number = kind === 'one-descendant-reinclusion' ? 199n : 190n;
        f.state.blocks.set(String(number), { number: toQuantity(number), hash: hash(5000), transactions: hashes });
        hashes.forEach((txHash, index) => Object.assign(f.state.receipts.get(txHash),
          { blockNumber: toQuantity(number), blockHash: hash(5000), transactionIndex: toQuantity(index) }));
      } else if (kind === 'membership') {
        f.state.blocks.get('101').transactions = [hash(9000)];
      } else if (kind === 'reverted') {
        f.state.receipts.get(hashes[0]).status = '0x0';
      } else {
        f.state.receipts.delete(hashes[0]);
      }
    };
    await assert.rejects(f.run(), { code: {
      'one-descendant-reinclusion': 'PREFIX_NOT_K2', 'K2-reinclusion': 'SESSION_RECEIPT_CHANGED',
      membership: 'PREFIX_MEMBERSHIP_MISMATCH', reverted: 'REVERTED_NONCE_CONSUMED', missing: 'PENDING_SIGNED_HASH',
    }[kind] });
    const retained = f.state.snapshots.at(-1);
    assert.equal(f.state.sends.length, 6);
    assert.equal(retained.status, 'FAIL_STOP');
    assert.equal(retained.receipts.length, 6);
    assert.equal(retained.receipts[0].blockNumber, '0x65');
  });
}

for (const [name, quote, baseFee, expected] of [
  ['pending base dominates low quote', 100000000n, 300000000n, 337500000n],
  ['12.5 percent rounds upward', 1n, 9n, 11n],
  ['exact eighth boundary', 1n, 8n, 9n],
  ['quote dominates', 400000000n, 300000000n, 400000000n],
  ['cap boundary', 1n, 444444444n, 500000000n],
]) test(`pre-sign BigInt fee selection: ${name}`, async () => {
  const f = fixture();
  f.state.price = quote;
  f.state.baseFee = baseFee;
  const result = await f.run();
  assert.deepEqual(f.state.sends.map(tx => tx.gasPrice), Array(6).fill(expected));
  assert.ok(result.transactions.every(tx => tx.gasPriceWei === String(expected)));
});

for (const [quote, baseFee] of [[0n, 1n], [500000001n, 1n], [1n, 444444445n]]) {
  test(`fee cap is fail-stop without clipping: quote ${quote}, base ${baseFee}`, async () => {
    const f = fixture();
    f.state.price = quote;
    f.state.baseFee = baseFee;
    await assert.rejects(f.run(), error => {
      assert.equal(error.code, 'FEE_CAP_EXCEEDED');
      assert.equal(error.failureEvidence.phase, 'INITIAL_GATE');
      assert.equal(error.failureEvidence.journalReservationAttempted, false);
      return true;
    });
    assert.equal(f.state.reserved, false);
    assert.equal(f.state.signed.length, 0);
    assert.equal(f.state.sends.length, 0);
  });
}

function assertEvidence(error, f, phase, flags, helper = null) {
  const bytes = f.bytes();
  assert.deepEqual(error.failureEvidence, {
    format: 'dao-budget-sepolia-native-funding-failure-v1', executionHelperSha: helper,
    deploymentSource: DEPLOYMENT_SOURCE, packetSha256: sha(bytes.packetBytes), accountsSha256: sha(bytes.accountsBytes),
    phase, errorCode: error.code, journalReservationAttempted: flags[0], signerLoadAttempted: flags[1],
    signAttempted: flags[2], submitAttempted: flags[3],
  });
  assert.ok(Object.isFrozen(error.failureEvidence));
  assert.ok(!JSON.stringify(error.failureEvidence).includes('synthetic sensitive'));
  return true;
}

test('initial gate failure provides sanitized evidence without claiming an omitted helper SHA', async () => {
  const f = fixture();
  f.state.chainId = '0x1';
  await assert.rejects(f.run(), error => assertEvidence(error, f, 'INITIAL_GATE', [false, false, false, false]));
});

for (const position of [1, 6]) test(`initial estimate ${position} failure remains before all capabilities`, async () => {
  const f = fixture();
  let estimates = 0;
  f.state.beforeRpc = method => {
    if (method === 'eth_estimateGas' && ++estimates === position) throw new Error('synthetic sensitive payload');
  };
  const helper = 'a'.repeat(40);
  await assert.rejects(f.run({ executionHelperSha: helper }),
    error => assertEvidence(error, f, 'INITIAL_ESTIMATE', [false, false, false, false], helper));
  assert.equal(f.state.reserved, false);
});

test('failed reservation records attempted capability even when no file was created', async () => {
  const f = fixture();
  await assert.rejects(f.run({ reserveJournal: async () => { throw new Error('synthetic sensitive path'); } }),
    error => assertEvidence(error, f, 'RESERVING_JOURNAL', [true, false, false, false]));
  assert.equal(f.state.reserved, false);
});

for (const stage of ['gate', 'estimate']) test(`post-reservation ${stage} cannot claim pre-journal evidence`, async () => {
  const f = fixture();
  f.state.persistHook = snapshot => {
    if (snapshot.status === 'RESERVED_BEFORE_UNLOCK') {
      if (stage === 'gate') f.state.chainId = '0x1';
      else f.state.estimate = 207392n;
    }
  };
  await assert.rejects(f.run(), error => assertEvidence(error, f,
    stage === 'gate' ? 'RESERVED_GATE' : 'RESERVED_ESTIMATE', [true, false, false, false]));
  assert.equal(f.state.unlocked, false);
});

for (const stage of ['load', 'sign', 'submit']) test(`${stage} errors retain monotonic capability evidence`, async () => {
  const f = fixture();
  let extra = {};
  if (stage === 'load') extra.loadSigner = async () => { throw new Error('synthetic sensitive load'); };
  if (stage === 'sign') extra = { loadSigner: undefined, sign: async () => { throw new Error('synthetic sensitive signature'); } };
  if (stage === 'submit') f.state.beforeRpc = method => {
    if (method === 'eth_sendRawTransaction') throw new Error('synthetic sensitive transport');
  };
  await assert.rejects(f.run(extra), error => assertEvidence(error, f,
    { load: 'LOADING_SIGNER', sign: 'SIGNING', submit: 'SUBMISSION_ESTIMATE' }[stage],
    [true, true, stage !== 'load', stage === 'submit']));
  assert.equal(f.state.sends.length, 0);
});

test('base fee rise after signing never reprices the frozen signature or sends it', async () => {
  const f = fixture();
  f.state.price = 1n;
  f.state.baseFee = 300000000n;
  f.state.afterSign = unsigned => {
    assert.equal(unsigned.gasPrice, 337500000n);
    f.state.baseFee = 337500001n;
  };
  await assert.rejects(f.run({ loadSigner: async address => {
    const sign = await f.loadSigner(address);
    return unsigned => {
      assert.ok(Object.isFrozen(unsigned));
      return sign(unsigned);
    };
  } }), error => {
    assert.equal(error.code, 'SIGNED_PRICE_BELOW_BASE_FEE');
    return assertEvidence(error, f, 'SIGNED_ESTIMATE', [true, true, true, false]);
  });
  assert.deepEqual(f.state.signed.map(tx => tx.gasPrice), [337500000n]);
  assert.equal(f.state.sends.length, 0);
});

const malformedFeeQuantities = [
  ['boolean true', true], ['boolean false', false], ['number', 400000000], ['decimal string', '400000000'],
  ['leading zero', '0x01'], ['zero padding', '0x00'], ['empty string', ''], ['null', null], ['missing', undefined],
  ['negative number', -1], ['negative decimal', '-1'], ['negative hex', '-0x1'], ['uppercase prefix', '0X1'],
  ['empty hex', '0x'], ['whitespace', ' 0x1'], ['fraction', 1.5], ['bigint', 1n], ['object', {}], ['array', []],
];
for (const [stage, targetGate, precedingEstimates, flags] of [
  ['INITIAL', 1, 0, [false, false, false, false]],
  ['RESERVED', 2, 6, [true, false, false, false]],
  ['PRE_SIGN', 3, 12, [true, true, false, false]],
  ['SIGNED', 4, 13, [true, true, true, false]],
  ['SUBMISSION', 5, 14, [true, true, true, true]],
]) for (const field of ['eth_gasPrice', 'gate baseFeePerGas', 'estimate baseFeePerGas']) {
  for (const [name, malformed] of stage === 'INITIAL' ? malformedFeeQuantities : [['boolean true', true]]) {
    const inEstimate = field === 'estimate baseFeePerGas';
    const phase = `${stage}_${inEstimate ? 'ESTIMATE' : 'GATE'}`;
    test(`rejects noncanonical ${field} ${name} at ${phase}`, async () => {
      const f = fixture();
      let gateReads = 0, estimateReads = 0, pendingReads = 0, malformedReads = 0;
      let reservations = 0, loads = 0, previousMethod;
      const rpc = async (method, params = []) => {
        const previous = previousMethod;
        previousMethod = method;
        if (method === 'eth_gasPrice') {
          gateReads++;
          if (field === method && gateReads === targetGate) {
            malformedReads++;
            return malformed;
          }
        }
        if (method === 'eth_estimateGas') estimateReads++;
        const result = await f.rpc(method, params);
        if (method === 'eth_getBlockByNumber' && params[0] === 'pending') {
          pendingReads++;
          if (gateReads === targetGate && field !== 'eth_gasPrice'
            && previous === (inEstimate ? 'eth_estimateGas' : 'eth_gasPrice')) {
            malformedReads++;
            const block = { ...result, baseFeePerGas: malformed };
            if (malformed === undefined) delete block.baseFeePerGas;
            return block;
          }
        }
        return result;
      };
      await assert.rejects(f.run({
        rpc,
        reserveJournal: async () => { reservations++; return f.reserveJournal(); },
        loadSigner: async address => { loads++; return f.loadSigner(address); },
      }), error => {
        assert.equal(error.code, 'UNKNOWN_RPC_QUANTITY');
        assert.equal(error.message, 'UNKNOWN_RPC_QUANTITY');
        return assertEvidence(error, f, phase, flags);
      });
      assert.equal(malformedReads, 1);
      assert.equal(gateReads, targetGate);
      assert.equal(estimateReads, precedingEstimates + Number(inEstimate));
      assert.equal(pendingReads, gateReads + estimateReads - Number(field === 'eth_gasPrice'));
      assert.equal(reservations, Number(flags[0]));
      assert.equal(loads, Number(flags[1]));
      assert.equal(f.state.reserved, flags[0]);
      assert.equal(f.state.unlocked, flags[1]);
      assert.equal(f.state.signed.length, Number(flags[2]));
      assert.equal(f.state.sends.length, 0);
      if (flags[2]) assert.equal(f.state.signed[0].gasPrice, 400000000n);
    });
  }
}

test('canonical RPC quantities accept uppercase hex digits with lowercase prefix and zero base fee', async () => {
  const f = fixture();
  let pendingReads = 0;
  const rpc = async (method, params = []) => {
    if (method === 'eth_gasPrice') return '0x17D78400';
    const result = await f.rpc(method, params);
    if (method === 'eth_getBlockByNumber' && params[0] === 'pending') {
      return { ...result, baseFeePerGas: ++pendingReads % 2 ? '0xBEBC200' : '0x0' };
    }
    return result;
  };
  const result = await f.run({ rpc });
  assert.equal(result.status, 'FUNDED_K2');
  assert.deepEqual(f.state.sends.map(tx => tx.gasPrice), Array(6).fill(400000000n));
});

for (const [name, target, key, escapedKey = key] of [
  ['packet format', 'packet', 'format'],
  ['packet nested validity', 'packet', 'maxAgeSeconds'],
  ['packet nested transaction', 'packet', 'nonce'],
  ['packet nested escaped nonce', 'packet', 'latest', '\\u006catest'],
  ['accounts format', 'accounts', 'format'],
  ['accounts nested escaped role', 'accounts', 'A', '\\u0041'],
  ['packet ignored nested evidence', 'packet', null],
]) test(`duplicate public ${name} rejects matching raw hashes before all capabilities`, async () => {
  const f = fixture();
  const input = f.bytes();
  const field = target === 'packet' ? 'packetBytes' : 'accountsBytes';
  const raw = input[field].toString('utf8');
  input[field] = Buffer.from(key === null
    ? raw.replace('{', '{"referenceEvidence":[{"label":"discarded","label":"retained"}],')
    : raw.replace(`"${key}":`, `"${escapedKey}":"discarded","${key}":`));
  if (target === 'accounts') {
    const packet = JSON.parse(input.packetBytes.toString('utf8'));
    packet.accountsSha256 = sha(input.accountsBytes);
    input.packetBytes = Buffer.from(JSON.stringify(packet));
  }
  input.approvedPacketSha256 = sha(input.packetBytes);
  input.approvedAccountsSha256 = sha(input.accountsBytes);
  assert.throws(() => validateFundingPacket(input), error =>
    error.code === 'DUPLICATE_PUBLIC_JSON_KEY' && error.message === 'DUPLICATE_PUBLIC_JSON_KEY');
  let rpcCalls = 0, reservations = 0, loads = 0;
  await assert.rejects(f.run({
    ...input,
    rpc: async (...args) => { rpcCalls++; return f.rpc(...args); },
    reserveJournal: async () => { reservations++; return f.reserveJournal(); },
    loadSigner: async address => { loads++; return f.loadSigner(address); },
  }), error => {
    assert.equal(error.code, 'DUPLICATE_PUBLIC_JSON_KEY');
    assert.equal(error.message, 'DUPLICATE_PUBLIC_JSON_KEY');
    assert.deepEqual(error.failureEvidence, {
      format: 'dao-budget-sepolia-native-funding-failure-v1', executionHelperSha: null,
      deploymentSource: DEPLOYMENT_SOURCE, packetSha256: input.approvedPacketSha256,
      accountsSha256: input.approvedAccountsSha256, phase: 'VALIDATING', errorCode: error.code,
      journalReservationAttempted: false, signerLoadAttempted: false, signAttempted: false, submitAttempted: false,
    });
    assert.ok(!JSON.stringify(error).includes('discarded'));
    return true;
  });
  assert.equal(rpcCalls, 0);
  assert.equal(reservations, 0);
  assert.equal(loads, 0);
  assert.equal(f.state.signed.length, 0);
  assert.equal(f.state.sends.length, 0);
  assert.equal(f.state.reserved, false);
  assert.equal(f.state.unlocked, false);
});

for (const field of ['packetBytes', 'accountsBytes']) test(`invalid public ${field} errors are sanitized before all capabilities`, async () => {
  const f = fixture();
  const input = f.bytes();
  input[field] = Buffer.from('{"synthetic sensitive public payload":');
  input.approvedPacketSha256 = sha(input.packetBytes);
  input.approvedAccountsSha256 = sha(input.accountsBytes);
  let rpcCalls = 0;
  await assert.rejects(f.run({ ...input, rpc: async (...args) => { rpcCalls++; return f.rpc(...args); } }), error => {
    assert.equal(error.code, 'INVALID_PUBLIC_JSON');
    assert.equal(error.message, 'INVALID_PUBLIC_JSON');
    assert.equal(error.failureEvidence.phase, 'VALIDATING');
    assert.equal(error.failureEvidence.journalReservationAttempted, false);
    assert.equal(error.failureEvidence.signerLoadAttempted, false);
    assert.equal(error.failureEvidence.signAttempted, false);
    assert.equal(error.failureEvidence.submitAttempted, false);
    assert.ok(!JSON.stringify(error).includes('synthetic sensitive'));
    return true;
  });
  assert.equal(rpcCalls, 0);
  assert.equal(f.state.reserved, false);
  assert.equal(f.state.unlocked, false);
  assert.equal(f.state.signed.length, 0);
  assert.equal(f.state.sends.length, 0);
});
