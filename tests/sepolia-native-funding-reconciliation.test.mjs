import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { getCreateAddress, keccak256, Transaction, Wallet, toQuantity } from 'ethers';
import { DEPLOYMENT_SOURCE, ENDPOINT, ROLES, fundSepoliaNative, validateFundingPacket } from '../scripts/fund_sepolia_native.mjs';
import { SEPOLIA } from '../scripts/governance_sepolia.mjs';
import { PUBLIC_JOURNAL_FORMAT, READ_ONLY_METHODS, REMAINDER_FORMAT,
  reconcileSepoliaNativeFunding, validateFundingRemainder, main } from '../scripts/reconcile_sepolia_native_funding.mjs';

// Entirely deterministic fake chain and synthetic keys. No filesystem, real wallets, private journals or network.
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const hash = number => `0x${BigInt(number).toString(16).padStart(64, '0')}`;
const order = ['A', 'B', 'C', 'D', 'funding', 'caller'];
const values = ['484175500000000', '308821000000000', '214547000000000', '484175500000000', '85199500000000', '461834500000000'];
const encode = object => Buffer.from(JSON.stringify(object));
function fixture(k = 1) {
  const wallets = Object.fromEntries(ROLES.map((role, i) => [role, new Wallet(hash(i + 1))]));
  const accounts = Object.fromEntries(ROLES.map(role => [role, wallets[role].address]));
  const accountsBytes = encode({ format: 'dao-budget-sepolia-accounts-v1', chainId: '11155111',
    approvedSourceCommit: DEPLOYMENT_SOURCE, signerOwner: 'dung0611', accounts });
  const now = Date.parse('2030-01-01T00:10:00.000Z');
  const initial = Object.fromEntries(ROLES.map(role => [role, role === 'deployer' ? '50000000000000000' : '0']));
  const packet = { format: 'dao-budget-sepolia-native-funding-v1', status: 'PROPOSED_UNSIGNED_NOT_AUTHORIZED',
    deploymentSource: DEPLOYMENT_SOURCE, accountsSha256: sha(accountsBytes), owner: 'dung0611', chainId: '11155111', endpoint: ENDPOINT,
    feeCapWei: '500000000', totalFundingOutflowCapWei: '2785363000000000', preserveDeployerReserveWei: '35854554500000000',
    totalCampaignReserveWei: '38639917500000000', validity: { createdAt: new Date(now - 600000).toISOString(),
      expiresAt: new Date(now - 300000).toISOString(), maxAgeSeconds: 300 }, anchor: { number: '20', hash: hash(20) },
    startingNonce: '0', initialBalancesWei: initial,
    expectedActorNonces: Object.fromEntries(ROLES.map(role => [role, { latest: '0', pending: '0' }])),
    transactions: order.map((role, index) => ({ role, from: accounts.deployer, to: accounts[role], valueWei: values[index],
      nonce: String(index), gasLimit: '248870', gasEstimate: '207391' })) };
  const packetBytes = encode(packet);
  const state = { now, k: 0, head: 500n, txs: new Map(), receipts: new Map(), blocks: new Map(),
    balances: Object.fromEntries(ROLES.map(role => [role, BigInt(initial[role])])), nonces: {}, codes: {}, pendingBalances: {},
    calls: [], sent: [], signed: [], journals: [], unlocks: 0, reserves: 0, persistHook: null, beforeRpc: null };
  const journal = { format: PUBLIC_JOURNAL_FORMAT, status: 'FAIL_STOP', deploymentSource: DEPLOYMENT_SOURCE,
    packetSha256: sha(packetBytes), originalPacketSha256: sha(packetBytes), accountsSha256: sha(accountsBytes), chainId: '11155111',
    confirmations: '2', sender: accounts.deployer, validUntil: packet.validity.expiresAt,
    approvedFeeCapWei: '500000000', approvedOutflowCapWei: '2785363000000000', executionPacketRaw: packetBytes.toString(),
    canonicalPrefix: [], transactions: [] };
  const roleOf = address => ROLES.find(role => accounts[role].toLowerCase() === address.toLowerCase());
  function mine(index, transactionHash = hash(3000 + index), price = 400000000n, number = 100n + BigInt(index)) {
    const approved = packet.transactions[index];
    const blockHash = hash(1000 + index);
    const tx = { hash: transactionHash, from: approved.from, to: approved.to, value: toQuantity(BigInt(approved.valueWei)),
      nonce: toQuantity(BigInt(index)), type: '0x0', chainId: '0xaa36a7', gas: toQuantity(248870n), gasPrice: toQuantity(price),
      input: '0x', blockHash, blockNumber: toQuantity(number), transactionIndex: '0x0' };
    const receipt = { transactionHash, from: approved.from, to: approved.to, type: '0x0', blockHash,
      blockNumber: toQuantity(number), transactionIndex: '0x0', status: '0x1',
      gasUsed: toQuantity(21000n), effectiveGasPrice: toQuantity(price) };
    state.txs.set(transactionHash, tx); state.receipts.set(transactionHash, receipt);
    state.blocks.set(String(number), { hash: blockHash, number: toQuantity(number), transactions: [transactionHash] });
    state.balances.deployer -= BigInt(approved.valueWei) + 21000n * price;
    state.balances[approved.role] += BigInt(approved.valueWei);
    state.k++;
    return { ...approved, gasPriceWei: String(price), status: 'SIGNED', transactionHash };
  }
  for (let i = 0; i < k; i++) {
    const { from, gasEstimate, ...record } = mine(i);
    journal.transactions.push(record);
  }
  async function rpc(method, params = []) {
    state.calls.push(method);
    if (state.beforeRpc) await state.beforeRpc(method, params);
    const role = typeof params[0] === 'string' ? roleOf(params[0]) : undefined;
    switch (method) {
      case 'eth_chainId': return '0xaa36a7';
      case 'eth_blockNumber': return toQuantity(state.head);
      case 'eth_getBlockByNumber': {
        if (params[0] === 'pending') return { gasLimit: '0x1c9c380', baseFeePerGas: '0xbebc200' };
        const number = BigInt(params[0]);
        if (number === 0n) return { hash: SEPOLIA.genesisHash, number: '0x0' };
        return state.blocks.get(String(number)) ?? { hash: hash(number), number: toQuantity(number), transactions: [] };
      }
      case 'eth_getTransactionByHash': return state.txs.get(params[0]) ?? null;
      case 'eth_getTransactionReceipt': return state.receipts.get(params[0]) ?? null;
      case 'eth_getCode': return state.codes[params[0]] ?? '0x';
      case 'eth_getTransactionCount': return toQuantity(state.nonces[`${params[0]}:${params[1]}`]
        ?? (role === 'deployer' ? BigInt(state.k) : 0n));
      case 'eth_getBalance': return toQuantity((params[1] === 'pending' ? state.pendingBalances[role] : undefined)
        ?? state.balances[role] ?? 0n);
      case 'eth_gasPrice': return '0x17d78400';
      case 'eth_estimateGas': return toQuantity(207391n);
      case 'eth_sendRawTransaction': {
        const tx = Transaction.from(params[0]);
        assert.equal(tx.nonce, state.k, 'suffix uses approved absolute nonce, never local index');
        assert.equal(state.journals.at(-1).transactions.at(-1).transactionHash, keccak256(params[0]));
        assert.equal(state.journals.at(-1).transactions.at(-1).status, 'SIGNED');
        state.sent.push(tx);
        const number = state.head + 1n;
        mine(tx.nonce, keccak256(params[0]), tx.gasPrice, number);
        state.head = number + 2n;
        return keccak256(params[0]);
      }
      default: throw new Error('Unexpected synthetic method');
    }
  }
  const input = () => { const publicJournalBytes = encode(journal); return { packetBytes, accountsBytes,
    approvedPacketSha256: sha(packetBytes), approvedAccountsSha256: sha(accountsBytes), publicJournalBytes,
    approvedJournalSha256: sha(publicJournalBytes), rpc, now: state.now }; };
  const reconcile = extra => reconcileSepoliaNativeFunding({ ...input(), ...extra });
  const execution = remainder => { const bytes = encode(remainder); return { packetBytes: bytes, accountsBytes,
    approvedPacketSha256: sha(bytes), approvedAccountsSha256: sha(accountsBytes) }; };
  async function fund(remainder, extra = {}) {
    return fundSepoliaNative({ ...execution(remainder), rpc, clock: () => state.now,
      reserveJournal: async () => {
        state.reserves++;
        return async manifest => {
          state.journals.push(structuredClone(manifest));
          if (state.persistHook) await state.persistHook(manifest);
        };
      }, loadSigner: async () => {
        state.unlocks++;
        return async ({ from, ...unsigned }) => {
          state.signed.push(unsigned.nonce);
          return wallets.deployer.signTransaction(unsigned);
        };
      }, ...extra });
  }
  function exportJournal(manifest) {
    Object.assign(journal, Object.fromEntries(['status', 'deploymentSource', 'packetSha256', 'accountsSha256', 'chainId', 'confirmations',
      'sender', 'validUntil', 'approvedFeeCapWei', 'approvedOutflowCapWei', 'originalPacketSha256', 'executionPacketRaw',
      'canonicalPrefix', 'transactions'].map(key => [key, manifest[key]])));
  }
  return { state, accounts, packet, packetBytes, accountsBytes, journal, input, reconcile, execution, fund, mine, exportJournal };
}

for (const k of [0, 1, 5]) test(`canonical prefix ${k} yields exact unsigned suffix and pays no prefix twice`, async () => {
  const f = fixture(k), result = await f.reconcile();
  assert.equal(result.status, 'REMAINDER_UNSIGNED');
  const remainder = result.remainder;
  assert.equal(remainder.format, REMAINDER_FORMAT);
  assert.equal(remainder.originalPacketRaw, f.packetBytes.toString());
  assert.equal(remainder.originalPacketSha256, sha(f.packetBytes));
  assert.equal(remainder.journalSha256, f.input().approvedJournalSha256);
  assert.equal(remainder.startingNonce, String(k));
  assert.deepEqual(remainder.transactions, f.packet.transactions.slice(k));
  assert.equal(remainder.validity.maxAgeSeconds, 300);
  assert.equal(Date.parse(remainder.validity.expiresAt) - Date.parse(remainder.validity.createdAt), 300000);
  assert.equal(remainder.exclusiveUseAttestation, 'PENDING');
  assert.equal(remainder.offMachineBackupAcknowledgement, 'PENDING');
  assert.ok(f.state.calls.every(method => READ_ONLY_METHODS.includes(method)));
  const final = await f.fund(remainder);
  assert.equal(final.status, 'FUNDED_K2');
  assert.deepEqual(f.state.sent.map(tx => tx.nonce), Array.from({ length: 6 - k }, (_, i) => k + i));
  assert.equal(f.state.unlocks, 1);
  assert.equal(final.canonicalPrefix.length, k);
  assert.equal(final.originalPacketSha256, sha(f.packetBytes));
  assert.equal(final.executionPacketRaw, JSON.stringify(remainder));
  assert.equal(final.approvedOutflowCapWei, '2785363000000000');
});

test('all six canonical successes are complete even when local journal says FAIL_STOP and original is expired', async () => {
  const f = fixture(6), result = await f.reconcile();
  assert.equal(result.status, 'COMPLETE');
  assert.equal(result.confirmedPrefixLength, 6);
  assert.equal(result.remainder, null);
  assert.equal(f.state.unlocks, 0);
});

test('lost submit response with local SIGNED derives success from canonical chain, not local status', async () => {
  const f = fixture(1);
  assert.equal(f.journal.transactions[0].status, 'SIGNED');
  const result = await f.reconcile();
  assert.equal(result.status, 'REMAINDER_UNSIGNED');
  assert.equal(result.remainder.startingNonce, '1');
  assert.equal(result.remainder.canonicalPrefix[0].transactionHash, f.journal.transactions[0].transactionHash);
});

const blockers = [
  ['unknown network hash', f => f.state.txs.clear(), 'UNKNOWN_SIGNED_HASH'],
  ['pending', f => f.state.receipts.clear(), 'PENDING_SIGNED_HASH'],
  ['pending tx fields', f => { f.state.txs.values().next().value.blockHash = null; }, 'PENDING_SIGNED_HASH'],
  ['reverted', f => { f.state.receipts.values().next().value.status = '0x0'; }, 'REVERTED_NONCE_CONSUMED'],
  ['reorg', f => { f.state.blocks.get('100').hash = hash(9999); }, 'PREFIX_REORG'],
  ['membership', f => { f.state.blocks.get('100').transactions = [hash(9999)]; }, 'PREFIX_MEMBERSHIP_MISMATCH'],
  ['receipt index', f => { f.state.receipts.values().next().value.transactionIndex = '0x1'; }, 'RECEIPT_IDENTITY_MISMATCH'],
  ['hash mismatch', f => { f.state.txs.values().next().value.hash = hash(9999); }, 'TRANSACTION_IDENTITY_MISMATCH'],
  ['malformed signed hash', f => { f.journal.transactions[0].transactionHash = '0x12'; }, 'MALFORMED_SIGNED_IDENTITY'],
  ['missing signed hash', f => { delete f.journal.transactions[0].transactionHash; }, 'UNKNOWN_SIGNING_STATE'],
  ['noncontiguous journal', f => { f.journal.transactions[0].nonce = '1'; }, 'JOURNAL_TRANSACTION_MISMATCH'],
  ['gas used over cap', f => { f.state.receipts.values().next().value.gasUsed = toQuantity(248871n); }, 'PREFIX_COST_OUT_OF_BOUNDS'],
  ['receipt fee over cap', f => { f.state.receipts.values().next().value.effectiveGasPrice = toQuantity(500000001n); }, 'PREFIX_PRICE_MISMATCH'],
  ['deployer pending nonce', f => { f.state.nonces[`${f.accounts.deployer}:pending`] = 2n; }, 'ACTOR_NONCE_DRIFT'],
  ['deployer latest nonce', f => { f.state.nonces[`${f.accounts.deployer}:latest`] = 2n; }, 'ACTOR_NONCE_DRIFT'],
  ['other actor started', f => { f.state.nonces[`${f.accounts.caller}:latest`] = 1n; }, 'ACTOR_NONCE_DRIFT'],
  ['actor code', f => { f.state.codes[f.accounts.A] = '0x01'; }, 'ACTOR_CODE_DRIFT'],
  ['balance drift', f => { f.state.balances.A++; }, 'ACTOR_BALANCE_DRIFT'],
  ['pending balance drift', f => { f.state.pendingBalances.A = 1n; }, 'ACTOR_BALANCE_DRIFT'],
  ['deployer balance drift', f => { f.state.balances.deployer++; }, 'ACTOR_BALANCE_DRIFT'],
  ['CREATE occupied', f => { f.state.codes[getCreateAddress({ from: f.accounts.deployer, nonce: 8 })] = '0x01'; }, 'CONDITIONAL_CREATE_NOT_EMPTY'],
  ['not K2', f => { f.state.head = 101n; }, 'PREFIX_NOT_K2'],
  ['journal source', f => { f.journal.deploymentSource = '0'.repeat(40); }, 'JOURNAL_BINDING_MISMATCH'],
  ['journal packet bytes', f => { f.journal.executionPacketRaw += '\n'; }, 'JOURNAL_PACKET_MISMATCH'],
  ['private extra field', f => { f.journal.privateKey = 'never accepted'; }, 'INVALID_PUBLIC_SCHEMA'],
  ['journal signed price', f => { f.journal.transactions[0].gasPriceWei = '400000001'; }, 'JOURNAL_SIGNED_PRICE_MISMATCH'],
  ['malformed receipt status', f => { f.state.receipts.values().next().value.status = '0x2'; }, 'INVALID_RECEIPT_STATUS'],
  ['original anchor reorg', f => { f.state.blocks.set('20', { number: '0x14', hash: hash(9999) }); }, 'ORIGINAL_ANCHOR_NOT_CANONICAL'],
  ['receipt sender', f => { f.state.receipts.values().next().value.from = f.accounts.A; }, 'RECEIPT_IDENTITY_MISMATCH'],
  ['receipt recipient', f => { f.state.receipts.values().next().value.to = f.accounts.deployer; }, 'RECEIPT_IDENTITY_MISMATCH'],
  ['receipt type', f => { f.state.receipts.values().next().value.type = '0x2'; }, 'RECEIPT_IDENTITY_MISMATCH'],
];
for (const [name, mutate, error] of blockers) test(`${name} blocks with no actionable remainder`, async () => {
  const f = fixture(1); mutate(f);
  const result = await f.reconcile();
  assert.equal(result.status, error === 'REVERTED_NONCE_CONSUMED' ? 'BLOCKED_NEW_SCENARIO' : 'BLOCKED');
  assert.equal(result.error, error);
  assert.equal(result.remainder, null);
  assert.equal(f.state.unlocks, 0);
  assert.equal(f.state.sent.length, 0);
});

for (const [field, value] of [['from', '0x0000000000000000000000000000000000000001'], ['to', '0x0000000000000000000000000000000000000001'],
  ['value', '0x1'], ['nonce', '0x1'], ['type', '0x2'], ['chainId', '0x1'], ['gas', '0x5208'], ['gasPrice', '0x1dcd6501'], ['input', '0x00']]) {
  test(`malformed live transaction ${field} blocks reconciliation`, async () => {
    const f = fixture(1); f.state.txs.values().next().value[field] = value;
    assert.equal((await f.reconcile()).error, 'TRANSACTION_IDENTITY_MISMATCH');
  });
}

test('k0 needs a genuinely empty signing history; AWAITING_SIGNER is not proof of no signed identity', async () => {
  const f = fixture(0);
  const { from, gasEstimate, ...approved } = f.packet.transactions[0];
  f.journal.transactions.push({ ...approved, gasPriceWei: '400000000', status: 'AWAITING_SIGNER' });
  assert.equal((await f.reconcile()).error, 'UNKNOWN_SIGNING_STATE');
});

test('receipt instability is unknown rather than actionable', async () => {
  const f = fixture(1); let reads = 0;
  f.state.beforeRpc = method => {
    if (method === 'eth_getTransactionReceipt' && ++reads === 2) f.state.receipts.clear();
  };
  assert.equal((await f.reconcile()).error, 'PREFIX_RECEIPT_CHANGED');
});

test('expiry midbatch retains confirmed prefix; a fresh human remainder uses new SHA, deadline and journal', async () => {
  const f = fixture(1), first = (await f.reconcile()).remainder;
  f.state.persistHook = manifest => {
    if (manifest.receipts.length === 1) f.state.now = Date.parse(first.validity.expiresAt);
  };
  await assert.rejects(f.fund(first), { code: 'PACKET_EXPIRED_OR_FUTURE' });
  const retained = f.state.journals.at(-1);
  assert.equal(retained.status, 'FAIL_STOP');
  assert.equal(retained.receipts.length, 1);
  assert.equal(retained.canonicalPrefix.length, 1);
  assert.equal(retained.transactions[0].nonce, '1');
  assert.deepEqual(f.state.sent.map(tx => tx.nonce), [1]);
  f.exportJournal(retained);
  const second = (await f.reconcile()).remainder;
  assert.ok(second);
  assert.equal(second.startingNonce, '2');
  assert.notEqual(sha(encode(first)), sha(encode(second)));
  assert.notEqual(first.validity.expiresAt, second.validity.expiresAt);
  assert.equal(second.canonicalPrefix.length, 2);
  f.state.persistHook = null;
  await f.fund(second);
  assert.equal(f.state.reserves, 2);
  assert.equal(f.state.unlocks, 2);
  assert.deepEqual(f.state.sent.map(tx => tx.nonce), [1, 2, 3, 4, 5]);
  assert.equal(new Set(f.state.sent.map(tx => tx.nonce)).size, 5);
});

for (const mutation of ['proof', 'cost', 'raw', 'snapshot', 'cap', 'suffix', 'source', 'map', 'authority']) {
  test(`forged remainder ${mutation} cannot reach reserve, unlock or send`, async () => {
    const f = fixture(1), remainder = (await f.reconcile()).remainder;
    if (mutation === 'proof') remainder.canonicalPrefix[0].blockHash = hash(9999);
    if (mutation === 'cost') remainder.canonicalPrefix[0].spentWei = '1';
    if (mutation === 'raw') remainder.originalPacketRaw += '\n';
    if (mutation === 'snapshot') remainder.initialBalancesWei.A = '1';
    if (mutation === 'cap') remainder.totalFundingOutflowCapWei = '2785363000000001';
    if (mutation === 'suffix') remainder.transactions[0].nonce = '0';
    if (mutation === 'source') remainder.deploymentSource = '0'.repeat(40);
    if (mutation === 'map') remainder.accountsSha256 = '0'.repeat(64);
    if (mutation === 'authority') remainder.exclusiveUseAttestation = 'CONFIRMED_BY_OWNER';
    await assert.rejects(f.fund(remainder));
    assert.equal(f.state.reserves, 0);
    assert.equal(f.state.unlocks, 0);
    assert.equal(f.state.sent.length, 0);
  });
}

test('independent prefix preflight rejects valid-looking proof whose live transaction identity changed', async () => {
  const f = fixture(1), remainder = (await f.reconcile()).remainder;
  f.state.txs.values().next().value.value = '0x1';
  await assert.rejects(f.fund(remainder), { code: 'TRANSACTION_IDENTITY_MISMATCH' });
  assert.equal(f.state.reserves, 0);
  assert.equal(f.state.unlocks, 0);
});

test('fresh public SHA and exact 300s deadline are independent remainder approvals', async () => {
  const f = fixture(1), remainder = (await f.reconcile()).remainder;
  await assert.rejects(f.fund(remainder, { approvedPacketSha256: sha(f.packetBytes) }), { code: 'PACKET_SHA_MISMATCH' });
  f.state.now = Date.parse(remainder.validity.expiresAt);
  await assert.rejects(f.fund(remainder), { code: 'PACKET_EXPIRED_OR_FUTURE' });
  assert.equal(f.state.reserves, 0);
  assert.equal(f.state.unlocks, 0);
  remainder.validity.expiresAt = new Date(Date.parse(remainder.validity.createdAt) + 300001).toISOString();
  assert.throws(() => validateFundingRemainder(f.execution(remainder)), { code: 'INVALID_VALIDITY' });
});

test('aggregate actual prefix costs plus padded suffix stay within the original cumulative gross cap', async () => {
  const f = fixture(5), remainder = (await f.reconcile()).remainder;
  const prefix = remainder.canonicalPrefix.reduce((sum, proof) => sum + BigInt(proof.spentWei), 0n);
  const suffix = remainder.transactions.reduce((sum, tx) => sum + BigInt(tx.valueWei) + 248870n * 500000000n, 0n);
  assert.equal(remainder.prefixSpentWei, String(prefix));
  assert.ok(prefix + suffix <= 2785363000000000n);
  assert.equal(remainder.initialBalancesWei.deployer, String(50000000000000000n - prefix));
  assert.ok(BigInt(remainder.initialBalancesWei.deployer) - suffix >= 35854554500000000n);
  // Even self-consistent forged prefix accounting cannot lift the reviewed per-transaction budget.
  remainder.canonicalPrefix[0].gasUsed = '248871';
  remainder.canonicalPrefix[0].spentWei = String(BigInt(values[0]) + 248871n * 400000000n);
  assert.throws(() => validateFundingRemainder(f.execution(remainder)), { code: 'PREFIX_COST_OUT_OF_BOUNDS' });
});

test('public input errors do not leak RPC payloads or call mutating methods', async () => {
  const f = fixture(1);
  const result = await f.reconcile({ rpc: async () => { throw new Error('sensitive synthetic provider payload'); } });
  assert.deepEqual(result, { status: 'BLOCKED', error: 'RECONCILIATION_FAILED', remainder: null });
  const bad = f.input(); bad.approvedJournalSha256 = '0'.repeat(64);
  assert.equal((await f.reconcile(bad)).error, 'JOURNAL_SHA_MISMATCH');
  assert.equal(f.state.calls.length, 0);
});

test('read-only help describes the public boundary and no execution capability', async () => {
  const messages = [], previous = console.log;
  console.log = value => messages.push(value);
  try { assert.equal(await main(['--help']), 0); } finally { console.log = previous; }
  assert.match(messages[0], /sanitized PUBLIC journal/);
  assert.match(messages[0], /No sign\/send\/resume\/retry/);
});

test('expiry during NEW journal reservation rechecks all public gates before unlock', async () => {
  const f = fixture(1), remainder = (await f.reconcile()).remainder;
  f.state.persistHook = manifest => {
    if (manifest.status === 'RESERVED_BEFORE_UNLOCK') f.state.now = Date.parse(remainder.validity.expiresAt);
  };
  await assert.rejects(f.fund(remainder), { code: 'PACKET_EXPIRED_OR_FUTURE' });
  assert.equal(f.state.reserves, 1);
  assert.equal(f.state.unlocks, 0);
  assert.equal(f.state.sent.length, 0);
  assert.equal(f.state.journals.at(-1).canonicalPrefix.length, 1);
});

test('late expiry after suffix signed-hash fsync retains identity and inherited prefix without sending', async () => {
  const f = fixture(1), remainder = (await f.reconcile()).remainder;
  f.state.persistHook = manifest => {
    if (manifest.transactions.at(-1)?.status === 'SIGNED') f.state.now = Date.parse(remainder.validity.expiresAt);
  };
  await assert.rejects(f.fund(remainder), { code: 'PACKET_EXPIRED_OR_FUTURE' });
  const retained = f.state.journals.at(-1);
  assert.equal(retained.status, 'FAIL_STOP');
  assert.equal(retained.canonicalPrefix.length, 1);
  assert.equal(retained.transactions[0].nonce, '1');
  assert.match(retained.transactions[0].transactionHash, /^0x[0-9a-f]{64}$/);
  assert.equal(retained.transactions[0].status, 'SIGNED');
  assert.equal(f.state.sent.length, 0);
  f.exportJournal(retained);
  assert.equal((await f.reconcile()).error, 'UNKNOWN_SIGNED_HASH');
});

test('remainder requires an independently NEW durable journal before unlock', async () => {
  const f = fixture(1), remainder = (await f.reconcile()).remainder;
  await assert.rejects(f.fund(remainder, { reserveJournal: async () => { throw new Error('synthetic existing output'); } }),
    { code: 'FUNDING_OPERATION_FAILED' });
  assert.equal(f.state.unlocks, 0);
  assert.equal(f.state.sent.length, 0);
});

for (const field of ['valueWei', 'gasLimit']) test(`embedded original ${field} still passes through unchanged six-transfer validator`, async () => {
  const f = fixture(1), remainder = (await f.reconcile()).remainder;
  const original = JSON.parse(remainder.originalPacketRaw);
  original.transactions[0][field] = '1';
  remainder.originalPacketRaw = JSON.stringify(original);
  remainder.originalPacketSha256 = sha(Buffer.from(remainder.originalPacketRaw));
  await assert.rejects(f.fund(remainder), { code: 'TRANSACTION_APPROVAL_MISMATCH' });
  assert.equal(f.state.unlocks, 0);
  assert.equal(f.state.reserves, 0);
});

for (const nonce of [6, 7, 8, 9, 10]) test(`conditional CREATE nonce ${nonce} is independently required empty`, async () => {
  const f = fixture(1), destination = getCreateAddress({ from: f.accounts.deployer, nonce });
  f.state.nonces[`${destination}:pending`] = 1n;
  assert.equal((await f.reconcile()).error, 'CONDITIONAL_CREATE_NOT_EMPTY');
});

test('wrong chain or genesis cannot produce a public remainder', async () => {
  for (const wrong of ['eth_chainId', 'genesis']) {
    const f = fixture(1);
    const rpc = (method, params = []) => {
      if (wrong === 'eth_chainId' && method === wrong) return '0x1';
      if (wrong === 'genesis' && method === 'eth_getBlockByNumber' && params[0] === '0x0') return { hash: hash(0) };
      return f.input().rpc(method, params);
    };
    const result = await f.reconcile({ rpc });
    assert.equal(result.status, 'BLOCKED');
    assert.equal(result.remainder, null);
    assert.equal(f.state.unlocks, 0);
  }
});

test('new remainder validity starts after public observations, not before slow RPC', async () => {
  const f = fixture(1), started = f.state.now;
  f.state.beforeRpc = () => { f.state.now += 100; };
  const result = await f.reconcile({ now: () => f.state.now });
  assert.equal(result.status, 'REMAINDER_UNSIGNED');
  assert.ok(f.state.now > started);
  assert.equal(Date.parse(result.remainder.validity.createdAt), f.state.now);
  assert.equal(Date.parse(result.remainder.validity.expiresAt), f.state.now + 300000);
});

test('independent pre-unlock remainder check rejects an original-anchor reorg', async () => {
  const f = fixture(1), remainder = (await f.reconcile()).remainder;
  f.state.blocks.set('20', { number: '0x14', hash: hash(9999) });
  await assert.rejects(f.fund(remainder), { code: 'ORIGINAL_ANCHOR_NOT_CANONICAL' });
  assert.equal(f.state.unlocks, 0);
  assert.equal(f.state.sent.length, 0);
});

for (const mature of [false, true]) test(`final remainder handoff reobserves new suffix after reinclusion (K2=${mature})`, async () => {
  const f = fixture(5), remainder = (await f.reconcile()).remainder;
  let changed = false;
  f.state.persistHook = manifest => {
    if (changed || manifest.receipts.length !== 1) return;
    changed = true;
    const txHash = manifest.receipts[0].transactionHash, number = f.state.head - 1n;
    f.state.blocks.set(String(number), { number: toQuantity(number), hash: hash(9000), transactions: [txHash] });
    Object.assign(f.state.txs.get(txHash), { blockNumber: toQuantity(number), blockHash: hash(9000), transactionIndex: '0x0' });
    Object.assign(f.state.receipts.get(txHash), { blockNumber: toQuantity(number), blockHash: hash(9000), transactionIndex: '0x0' });
    if (mature) f.state.head += 2n;
  };
  await assert.rejects(f.fund(remainder), { code: mature ? 'SESSION_RECEIPT_CHANGED' : 'PREFIX_NOT_K2' });
  assert.deepEqual(f.state.sent.map(tx => tx.nonce), [5]);
  assert.equal(f.state.journals.at(-1).status, 'FAIL_STOP');
  assert.equal(f.state.journals.at(-1).receipts.length, 1);
});

for (const [name, needle, replacement] of [
  ['status', '"status":"FAIL_STOP"', '"status":"FUNDED_K2","status":"FAIL_STOP"'],
  ['nested gas limit', '"gasLimit":"248870"', '"gasLimit":"21000","gasLimit":"248870"'],
]) test(`duplicate public journal ${name} rejects matching raw hash before RPC`, async () => {
  const f = fixture(1), input = f.input(), text = input.publicJournalBytes.toString();
  assert.ok(text.includes(needle));
  input.publicJournalBytes = Buffer.from(text.replace(needle, replacement));
  input.approvedJournalSha256 = sha(input.publicJournalBytes);
  assert.deepEqual(await f.reconcile(input), { status: 'BLOCKED', error: 'DUPLICATE_PUBLIC_JSON_KEY', remainder: null });
  assert.deepEqual(f.state.calls, []);
  assert.equal(f.state.reserves, 0); assert.equal(f.state.unlocks, 0); assert.deepEqual(f.state.sent, []);
});

for (const embedded of [false, true]) test(`duplicate ${embedded ? 'embedded original' : 'remainder'} JSON rejects before execution capabilities`, async () => {
  const f = fixture(1), result = await f.reconcile(), remainder = result.remainder;
  assert.equal(result.status, 'REMAINDER_UNSIGNED');
  let bytes;
  if (embedded) {
    remainder.originalPacketRaw = remainder.originalPacketRaw.replace('"owner":"dung0611"', '"owner":"other","owner":"dung0611"');
    remainder.originalPacketSha256 = sha(Buffer.from(remainder.originalPacketRaw));
    bytes = encode(remainder);
  } else {
    const text = JSON.stringify(remainder);
    bytes = Buffer.from(text.replace('"startingNonce":"1"', '"startingNonce":"0","startingNonce":"1"'));
    assert.notEqual(bytes.toString(), text);
  }
  const before = f.state.calls.length;
  assert.throws(() => validateFundingRemainder({ packetBytes: bytes, accountsBytes: f.accountsBytes,
    approvedPacketSha256: sha(bytes), approvedAccountsSha256: sha(f.accountsBytes) }),
  error => error.code === 'DUPLICATE_PUBLIC_JSON_KEY');
  assert.equal(f.state.calls.length, before);
  assert.equal(f.state.reserves, 0); assert.equal(f.state.unlocks, 0); assert.deepEqual(f.state.sent, []);
});

function byteInput(bytes, kind) {
  if (kind === 'string') return bytes.toString('utf8');
  if (kind === 'Buffer') return Buffer.from(bytes);
  if (kind === 'Uint8Array') return Uint8Array.from(bytes);
  const storage = new Uint8Array(bytes.length + 11).fill(0xff);
  storage.set(bytes, 5);
  const view = storage.subarray(5, 5 + bytes.length);
  assert.equal(view.byteOffset, 5);
  return view;
}

for (const kind of ['Buffer', 'string', 'Uint8Array', 'offset Uint8Array']) {
  test(`${kind} preserves approved original and remainder bytes through validation, journal and reconciliation`, async () => {
    const f = fixture(1), original = Buffer.concat([Buffer.from(' \n'), f.packetBytes, Buffer.from('\n\t')]);
    const originalHash = sha(original), mapHash = sha(f.accountsBytes);
    const seed = { ...f.journal, packetSha256: originalHash, originalPacketSha256: originalHash,
      executionPacketRaw: original.toString('utf8') };
    const firstJournal = Buffer.concat([Buffer.from('\n'), encode(seed), Buffer.from(' ')]);
    const validated = validateFundingPacket({ packetBytes: byteInput(original, kind), accountsBytes: byteInput(f.accountsBytes, kind),
      approvedPacketSha256: originalHash, approvedAccountsSha256: mapHash });
    assert.equal(validated.packetSha256, originalHash);
    const first = await f.reconcile({ packetBytes: byteInput(original, kind), accountsBytes: byteInput(f.accountsBytes, kind),
      approvedPacketSha256: originalHash, approvedAccountsSha256: mapHash,
      publicJournalBytes: byteInput(firstJournal, kind), approvedJournalSha256: sha(firstJournal) });
    assert.equal(first.status, 'REMAINDER_UNSIGNED');
    assert.equal(first.remainder.originalPacketRaw, original.toString('utf8'));
    const raw = Buffer.concat([Buffer.from(' \n'), encode(first.remainder), Buffer.from('\n\t')]);
    const packetBytes = byteInput(raw, kind), accountsBytes = byteInput(f.accountsBytes, kind);
    const input = { packetBytes, accountsBytes, approvedPacketSha256: sha(raw), approvedAccountsSha256: mapHash };
    const remainder = validateFundingRemainder(input);
    assert.deepEqual(remainder.originalPacketBytes, original);
    let mutationReached = false;
    f.state.beforeRpc = () => {
      if (mutationReached) return;
      mutationReached = true;
      for (const value of [packetBytes, accountsBytes]) if (value instanceof Uint8Array) value.fill(0);
    };
    const funded = await f.fund(first.remainder, input);
    assert.equal(mutationReached, true);
    assert.equal(funded.status, 'FUNDED_K2');
    assert.equal(funded.executionPacketRaw, raw.toString('utf8'));
    assert.equal(sha(Buffer.from(funded.executionPacketRaw, 'utf8')), sha(raw));
    assert.equal(funded.packetSha256, sha(raw));
    assert.equal(funded.originalPacketSha256, originalHash);
    assert.deepEqual(f.state.sent.map(tx => tx.nonce), [1, 2, 3, 4, 5]);
    f.state.beforeRpc = null;
    f.exportJournal(funded);
    const exported = Buffer.concat([Buffer.from(' \n'), encode(f.journal), Buffer.from('\t')]);
    const final = await f.reconcile({ packetBytes: byteInput(original, kind), accountsBytes: byteInput(f.accountsBytes, kind),
      approvedPacketSha256: originalHash, approvedAccountsSha256: mapHash,
      publicJournalBytes: byteInput(exported, kind), approvedJournalSha256: sha(exported) });
    assert.equal(final.status, 'COMPLETE');
    assert.equal(final.confirmedPrefixLength, 6);
    assert.equal(final.originalPacketSha256, originalHash);
    assert.equal(final.journalSha256, sha(exported));
  });

  test(`${kind} original funding session retains exact approval and reconciles as complete`, async () => {
    const f = fixture(0), fresh = structuredClone(f.packet);
    fresh.validity.createdAt = new Date(f.state.now).toISOString();
    fresh.validity.expiresAt = new Date(f.state.now + 300000).toISOString();
    const raw = Buffer.concat([Buffer.from(' \n'), encode(fresh), Buffer.from('\t\n')]), packetHash = sha(raw);
    const mapHash = sha(f.accountsBytes);
    const funded = await f.fund(fresh, { packetBytes: byteInput(raw, kind), accountsBytes: byteInput(f.accountsBytes, kind),
      approvedPacketSha256: packetHash, approvedAccountsSha256: mapHash });
    assert.equal(funded.status, 'FUNDED_K2'); assert.equal(funded.packetSha256, packetHash);
    const journal = { ...f.journal, status: funded.status, packetSha256: packetHash, originalPacketSha256: packetHash,
      validUntil: fresh.validity.expiresAt, executionPacketRaw: raw.toString('utf8'), transactions: funded.transactions };
    const bytes = encode(journal);
    const result = await f.reconcile({ packetBytes: byteInput(raw, kind), accountsBytes: byteInput(f.accountsBytes, kind),
      approvedPacketSha256: packetHash, approvedAccountsSha256: mapHash,
      publicJournalBytes: byteInput(bytes, kind), approvedJournalSha256: sha(bytes) });
    assert.equal(result.status, 'COMPLETE'); assert.equal(result.confirmedPrefixLength, 6);
    assert.deepEqual(f.state.sent.map(tx => tx.nonce), [0, 1, 2, 3, 4, 5]);
  });
}
