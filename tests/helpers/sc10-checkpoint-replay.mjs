// Only the opt-in #109 offline fixture calls this. No caller-supplied RPC, wallet or live grant.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { getAddress, id, toQuantity, Transaction } from 'ethers';
import { bind, checkCheckpoint, digest, floor, group, observe, permit, recover, spending, verifyReceipt } from './sc10-checkpoint.mjs';
import { createOfflineCase, SOURCE_ROOT, syntheticActors } from './sc10-case-fork.mjs';
import { admitDurableSigned } from './sc10-funding-continuation-fork.mjs';
import { checkCheckpointIntake } from './sc10-checkpoint-intake.mjs';
import { checkBootstrapRows, readBoundary } from './sc10-checkpoint-snapshot.mjs';
import { checkReserves } from './sc10-checkpoint-reserve.mjs';
import { verifyDelta } from '../../scripts/sc10_checkpoint_delta.mjs';

const boundaries = [2, 4, 6, 11, 16, 21, 23];
const labels = ['F0-2', 'F2-4', 'F4-6', 'B0-5', 'B5-10', 'B10-15', 'B15-17'];
const unit = 10n ** 18n;
const block = n => ['eth_getBlockByNumber', [n, false]];

// Count logical requests, not Anvil control traffic. A barrier closes when all its reads settle.
function meter(fork) {
  let pending = 0, waves = 0, requests = 0;
  const methods = {};
  async function rpc(method, params = []) {
    if (!pending++) waves++;
    requests++;
    methods[method] = (methods[method] ?? 0) + 1;
    try { return await fork.rpc(method, params); } finally { pending--; }
  }
  return { rpc, sample: () => ({ waves, requests, methods: { ...methods } }) };
}

// Deterministic trace replay. Synthetic cost allowances are scenarios, NOT upper bounds.
function model(trace, latency, variable = false, confirmation = 36) {
  const times = [0];
  for (let i = 1; i <= trace.waves; i++) {
    const factor = variable ? [0.75, 1, 1.25, 1, 2][i % 5] : 1;
    times.push(times.at(-1) + latency * factor);
  }
  let margin = Infinity;
  for (const gate of trace.gates) {
    const elapsed = times[gate.waves] + gate.completed * confirmation * 1000 + gate.overhead;
    margin = Math.min(margin, 480000 - elapsed - gate.floor);
  }
  const last = trace.gates.at(-1);
  return { seconds: (times.at(-1) + last.completed * confirmation * 1000 + last.overhead) / 1000,
    minMarginSeconds: margin / 1000 };
}

async function checkMined(rpc, op, hash, price) {
  const [tx, receipt] = await group([() => rpc('eth_getTransactionByHash', [hash]), () => rpc('eth_getTransactionReceipt', [hash])]);
  assert.ok(receipt, 'UNKNOWN_TAIL');
  const [canonical, height, again] = await group([() => rpc(...block(receipt.blockNumber)), () => rpc('eth_blockNumber'),
    () => rpc('eth_getTransactionReceipt', [hash])]);
  return { receipt, fee: verifyReceipt(op, hash, tx, receipt, canonical, height, again, price) };
}

export async function replay({ profile, source, abi, reference }) {
  const { accounts, wallets } = syntheticActors();
  assert.deepEqual(profile.manifestTemplate.accounts, accounts);
  const fork = await createOfflineCase();
  try {
    const manifest = structuredClone(profile.manifestTemplate);
    manifest.mode = 'DISPOSABLE_FORK_NOT_TESTNET';
    const contracts = Object.fromEntries(profile.creates.map(c => [c.role, c.address]));
    const code = Object.fromEntries(profile.creates.map((c, i) => [c.role, reference[6 + i].paddedCallSha256]));
    const binding = { caseId: profile.caseId, source: profile.deploymentSource, endpoint: profile.endpoint, accounts,
      profile: digest(profile), wrapper: digest(await readFile(import.meta.filename, 'utf8')),
      verifier: digest(await readFile(new URL('sc10-checkpoint.mjs', import.meta.url), 'utf8')) };
    const approved = digest(binding);
    bind(binding, approved);
    const journal = { binding: approved, records: [] };
    let seal, writes = 0;
    const io = { writeMs: 0, readMs: 0, hashMs: 0, reads: 0 };
    async function persist() {
      const path = join(fork.directory, `checkpoint-${++writes}.json`);
      const start = performance.now();
      await writeFile(path, JSON.stringify(journal), { mode: 0o600, flag: 'wx', flush: true });
      const hashed = performance.now();
      io.writeMs += hashed - start;
      seal = digest(journal);
      io.hashMs += performance.now() - hashed;
    }
    const load = async () => {
      const start = performance.now();
      const copy = JSON.parse(await readFile(join(fork.directory, `checkpoint-${writes}.json`), 'utf8'));
      const hashed = performance.now();
      io.readMs += hashed - start;
      io.reads++;
      assert.equal(digest(copy), seal, 'JOURNAL');
      io.hashMs += performance.now() - hashed;
      return copy;
    };
    const balances = {}, nonces = {};
    for (const role of Object.keys(accounts)) { balances[role] = 0n; nonces[role] = 0n; }
    balances.deployer = BigInt(profile.totalBudgetWei);
    await fork.rpc('anvil_setBalance', [accounts.deployer, toQuantity(balances.deployer)]);
    const ops = [...profile.funding, ...profile.bootstrap, ...profile.demo];
    const segments = [], demo = [], price = BigInt(profile.policy.feeCapWei);
    let records;
    const outside = meter(fork);
    let rpc = outside.rpc, spent = 0n;
    const call = async (key, method, args, tag = 'latest') => {
      const data = abi[key].encodeFunctionData(method, args);
      const result = await rpc('eth_call', [{ to: contracts[key], data }, tag]);
      return abi[key].decodeFunctionResult(method, result)[0];
    };
    const first = await rpc(...block('0x1'));
    let cp = { number: first.number, hash: first.hash, prefix: 0, binding: approved };
    await persist();
    // Independent boundary pass, never charged to the next authority. No digest-only acceptance.
    async function closeStage(start, end) {
      const copy = await load();
      recover(copy, seal, end);
      assert.equal(cp.prefix, end);
      for (let i = start; i < end; i++) {
        const record = copy.records[i];
        const { receipt } = await checkMined(rpc, ops[i], record.transactionHash, price);
        assert.deepEqual(receipt, record.receipt);
      }
      if ([16, 21, 23].includes(end)) {
        const audit = await source.checkSepoliaRoles(rpc, manifest, { root: SOURCE_ROOT, stage: end === 16 ? 'bootstrap' : 'final' });
        manifest[end === 16 ? 'preRenounceRoleCheck' : end === 21 ? 'preFundingRoleCheck' : 'roleCheck'] = audit;
      }
      const canonical = await rpc(...block(cp.number));
      checkCheckpoint(cp, canonical);
      await fork.save(`seal-${end}.json`, { cp, seal });
      records = await readBoundary(fork.directory, writes, { prefix: end, seal, checkpoint: digest(cp) }, canonical);
    }
    let grant, trace, measure, start, index, clock, writesAtEntry;
    const gate = phase => {
      const now = Math.ceil(Math.max(Date.now(), grant.created + performance.now() - clock));
      permit(grant, approved, index, phase, now);
      const completed = index - start;
      const overhead = 30000 + (['entry', 'claim', 'private', 'password'].includes(phase) ? 0 : 20000) + (writes - writesAtEntry) * 3000 +
        (completed + Number(phase === 'signed' || phase === 'dispatch')) * 1000;
      trace.gates.push({ phase, completed, waves: measure.sample().waves, floor: floor(start, index, phase), overhead });
    };
    fork.beginScenario('checkpoint-offline-only', async signed => {
      admitDurableSigned(await load(), signed);
      gate('dispatch'); // after ownership and durable identity checks, before child-only submission
    });
    for (index = 0; index < ops.length; index++) {
      const op = ops[index];
      // The seven demo actions have separate synthetic permissions, never part of the B grant.
      if (index >= 23) {
        const wait = ({ 24: 63, 26: 303, 27: 123, 29: 63 })[index];
        if (wait) await fork.rpc('anvil_mine', [toQuantity(wait)]);
      }
      const check = async all => {
        assert.equal(cp.prefix, index, 'DEPENDENCY');
        assert.equal(nonces[op.role], BigInt(op.nonce), 'NONCE');
        const limit = BigInt(index < 6 ? profile.fundingOutflowCapWei : profile.totalBudgetWei);
        spending(op, balances[op.role], spent, limit, price);
        checkReserves({ profile, index, balances, nonces, spent });
        await observe({ rpc, cp, index, op, accounts, contracts, code, balances, nonces, call, price, all });
      };
      if (!grant || index === grant.end) {
        start = index;
        const end = boundaries.find(n => n > start) ?? start + 1;
        const created = Date.now();
        clock = performance.now();
        grant = Object.freeze({ binding: approved, start, end, created, expires: created + 480000, seal, checkpoint: digest(cp) });
        writesAtEntry = writes;
        measure = meter(fork);
        rpc = measure.rpc;
        trace = { segment: labels[boundaries.indexOf(end)] ?? `D${index - 22}`, gates: [] };
        bind(binding, grant.binding);
        gate('entry');
        assert.equal(digest(cp), grant.checkpoint, 'CHECKPOINT_BINDING');
        recover(await load(), grant.seal, start);
        await check(true);
        gate('claim');
        await fork.save(`claim-${start}.json`, grant);
        gate('private');
        if (index < 6) gate('password');
      }
      assert.equal(journal.records.length, index);
      assert.ok(BigInt(await rpc('eth_gasPrice')) <= price, 'PRICE');
      const unsigned = { from: op.from, to: op.to, data: op.data, valueWei: op.valueWei,
        nonce: op.nonce, gasLimit: op.gasLimit, gasPriceWei: String(price) };
      const record = { operationId: op.id, unsigned, status: 'INTENT', previous: seal };
      journal.records.push(record);
      await persist();
      await check(false);
      gate('sign');
      const raw = await wallets[op.role].signTransaction({ chainId: 11155111, type: 0, to: op.to, data: op.data,
        nonce: Number(op.nonce), value: BigInt(op.valueWei), gasLimit: BigInt(op.gasLimit), gasPrice: price });
      record.status = 'SIGNED';
      record.transactionHash = Transaction.from(raw).hash;
      admitDurableSigned(journal, Transaction.from(raw));
      await persist();
      gate('signed');
      await check(false);
      const [known, mined] = await group([() => rpc('eth_getTransactionByHash', [record.transactionHash]),
        () => rpc('eth_getTransactionReceipt', [record.transactionHash])]);
      assert.ok(known === null && mined === null, 'TAIL_HOLD');
      const request = rpc('eth_sendRawTransaction', [raw]);
      const last = index + 1 === grant.end;
      const dispatch = measure.sample();
      const hash = await request;
      assert.equal(hash, record.transactionHash);
      if (last) rpc = outside.rpc;
      record.status = 'SUBMITTED';
      await persist();
      const { receipt, fee } = await checkMined(rpc, op, hash, price);
      assert.equal(receipt.contractAddress && getAddress(receipt.contractAddress), op.createdRole ? contracts[op.createdRole] : null, 'CREATE');
      assert.ok(BigInt(receipt.blockNumber) > BigInt(cp.number), 'ORDER');
      await verifyDelta({ rpc, from: cp, to: { number: receipt.blockNumber, hash: receipt.blockHash },
        addresses: Object.values(contracts), receipts: [receipt] });
      balances[op.role] -= fee + BigInt(op.valueWei);
      if (op.recipientRole) balances[op.recipientRole] += BigInt(op.valueWei);
      if (op.role === 'deployer') spent += fee + BigInt(op.valueWei);
      nonces[op.role]++;
      Object.assign(record, { receipt, status: 'CONFIRMED_K2' });
      cp = { number: receipt.blockNumber, hash: receipt.blockHash, prefix: index + 1, binding: approved, spent: String(spent) };
      await persist();
      if (op.stage === 'BOOTSTRAP') {
        if (op.createdRole) Object.assign(manifest.contracts[op.createdRole], { deploymentBlock: String(BigInt(receipt.blockNumber)), transactionHash: hash });
        manifest.scanFromBlock = manifest.contracts.GOV.deploymentBlock;
        manifest.transactions.push({ label: op.label, transactionHash: hash, status: record.status, transaction: unsigned });
        manifest.receipts.push({ ...receipt, label: op.label });
      }
      if (last) {
        Object.assign(trace, dispatch);
        await closeStage(start, index + 1);
        if (index < 23) {
          trace.latency = Object.fromEntries([20, 50, 100, 113, 150, 200, 250].map(ms => [ms, model(trace, ms)]));
          trace.jitter = model(trace, 150, true);
          trace.slow = model(trace, 150, true, 90);
          segments.push(trace);
        } else demo.push(trace);
      }
      if (index === 22) {
        assert.equal(await call('BUD', 'balanceOf', [contracts.Treasury]), 10000n * unit);
        manifest.status = 'DEPLOYED_K2';
        await fork.save('simulation-only-manifest.json', manifest);
      }
    }
    checkReserves({ profile, index, balances, nonces, spent });
    await fork.rpc('anvil_mine', ['0x130']);
    for (const [i, paid, votes] of [[0, true, 700n], [5, false, 100n]]) {
      const [targets, values, data, description] = abi.Governor.decodeFunctionData('propose', profile.demo[i].data);
      const proposal = await call('Governor', 'hashProposal', [Array.from(targets), Array.from(values), Array.from(data), id(description)]);
      assert.equal(await call('Governor', 'state', [proposal]), paid ? 7n : 3n);
      const result = await rpc('eth_call', [{ to: contracts.Governor, data: abi.Governor.encodeFunctionData('proposalVotes', [proposal]) }, 'latest']);
      assert.deepEqual(Array.from(abi.Governor.decodeFunctionResult('proposalVotes', result)), [0n, votes * unit, 0n]);
      assert.equal(await call('Treasury', 'paidRequests', [id(description + ' | requestId')]), paid);
    }
    assert.equal(await call('BUD', 'balanceOf', [contracts.Treasury]), 9000n * unit);
    assert.equal(await call('BUD', 'balanceOf', [accounts.recipient]), 1000n * unit);
    for (const role of Object.keys(accounts)) assert.equal(BigInt(await rpc('eth_getBalance', [accounts[role], 'latest'])), balances[role]);
    const audit = outside.sample();
    const saved = JSON.parse(await readFile(join(fork.directory, 'simulation-only-manifest.json'), 'utf8'));
    assert.deepEqual(saved, manifest, 'MANIFEST_DRIFT');
    checkBootstrapRows(saved, profile.bootstrap, records.slice(profile.funding.length, boundaries.at(-1)));
    const backend = await checkCheckpointIntake({ manifest: saved, receipts: records.map(r => r.receipt), rpc, profile });
    const report = { classification: 'OFFLINE_ONLY_NO_AUTHORITY', segments, demo, audit, includingBackend: outside.sample(), backend, io: { ...io, writes } };
    await fork.save('checkpoint.json', report);
    console.log(JSON.stringify({ directory: fork.directory, segments: segments.map(t => [t.segment, t.requests, t.waves, t.latency[113]]), audit, backend }));
  } finally { await fork.close(); }
}
