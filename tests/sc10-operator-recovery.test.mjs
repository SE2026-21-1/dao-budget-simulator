// Local files, synthetic public actors and an in-memory RPC only.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { generateKeyPairSync, randomUUID, sign } from 'node:crypto';
import { appendFile, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { promisify } from 'node:util';
import { id, toBeHex, toQuantity, Transaction } from 'ethers';
import { sha256, validateCaseProfile } from '../scripts/sc10_case_profile.mjs';
import { openLedger } from './helpers/sc10-academic-ledger.mjs';
import { anchor, audit, checkpointAudit, digest, header, reconcile, rowHistory, transaction } from './helpers/sc10-academic-proof.mjs';
import { createWitness, recover, resumeWitness } from './helpers/sc10-e-recovery.mjs';
import { fundingFixture } from './helpers/sc10-funding-synthetic.mjs';
import { inventory } from './helpers/sc10-sequential-guard.mjs';

const fixture = fundingFixture();
const context = validateCaseProfile(fixture.options);
const { profile, profileSha256, accountsSha256 } = context;
const plan = [...profile.funding, ...profile.bootstrap];
const operatorInventory = inventory();
const wrong = digest('not the reviewed evidence');

async function start(t, { legacy, child, invalidAudit, incremental } = {}) {
  const root = await mkdtemp(join(tmpdir(), 'sc10-operator-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const directory = join(root, 'witness'), path = join(root, 'sequential-ledger');
  const { rpc } = fixture.options;
  const binding = { chainId: profile.chainId, genesis: profile.manifestTemplate.network.genesisHash,
    caseId: profile.caseId, source: profile.deploymentSource, profileSha256, accountsSha256,
    policy: 'OFFLINE_SEQUENTIAL_E_ONLY', config: digest(profile.manifestTemplate),
    addresses: profile.creates.map(c => c.address), start: anchor(await header(rpc, 'latest')),
    ...(!legacy && { mode: 'ONE_TX', operatorInventory }), ...(incremental && { auditMode: 'INCREMENTAL_V1' }) };
  const ledger = await openLedger(path, binding, null);
  const proof = invalidAudit ?? digest(await audit({ context, binding, rpc, plan }, ledger));
  let expectedPin, witness;
  if (child) {
    // Only the public START pin survives termination of its writer.
    const module = name => new URL(`./helpers/sc10-${name}.mjs`, import.meta.url).href;
    const code = `import { createWitness } from ${JSON.stringify(module('e-recovery'))};
      import { openLedger } from ${JSON.stringify(module('academic-ledger'))};
      const [directory, path, binding, seal, proof] = JSON.parse(process.argv[1]);
      const witness = await createWitness(directory, binding);
      const ledger = await openLedger(path, binding, seal);
      process.stdout.write(await witness.record(ledger, 'START', undefined, proof));`;
    ({ stdout: expectedPin } = await promisify(execFile)(process.execPath, ['--input-type=module', '-e', code,
      JSON.stringify([directory, path, binding, ledger.seal, proof])]));
  } else {
    witness = await createWitness(directory, binding);
    expectedPin = await witness.record(ledger, 'START', undefined, legacy ? undefined : proof);
  }
  return { directory, path, binding, context, rpc, plan, ledger, witness, expectedPin, proof };
}

// Sign each malformed grant *after* changing it. Failure of a signature or
// checkpoint checksum alone would not exercise the replay policy.
async function approve(f, change, challenge = randomUUID()) {
  const { binding, ledger } = f;
  const index = ledger.entries.length / 3, op = plan[index];
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const ttl = profile.policy.ttlSeconds * 1000;
  const session = { id: randomUUID(), inventory: operatorInventory, deployment: digest(binding),
    operator: publicKey.export({ type: 'spki', format: 'der' }).toString('base64'), opened: 0, expires: ttl };
  const price = String(fixture.saved.quote);
  const terms = { scope: { ...binding, ledger: ledger.seal, prefix: index }, op, chain: profile.chainId,
    price, tip: 1, maximumWei: String(BigInt(op.valueWei) + BigInt(op.gasLimit) * BigInt(price)), create: null };
  const intent = { ...terms, q: 1, deadline: 60001, session };
  if (binding.operatorInventory) {
    intent.claimedAt = fixture.saved.now;
    intent.approvedAt = { wall: fixture.saved.now, mono: 2 };
    intent.review = { ...terms, effect: op.id, issuedAt: fixture.saved.now, expiresAt: fixture.saved.now + ttl, challenge };
    const point = { start: index, end: index + 1, seal: ledger.seal, deployment: digest(binding),
      plan: digest(plan), audit: f.proof, inventory: operatorInventory, review: digest(intent.review) };
    session.segment = { ...point, claim: challenge, grant: digest(point) };
  }
  change?.(session, session.segment, intent);
  const intentSha256 = digest(intent);
  const signature = sign(null, Buffer.from(intentSha256, 'hex'), privateKey).toString('base64');
  await ledger.append({ index, phase: 'APPROVED', intent, intentSha256, signature });
  f.expectedPin = await f.witness.record(ledger, 'APPROVED');
  return challenge;
}

async function rejects(f) {
  const result = await recover(f.directory, f);
  assert.equal(result.reason, 'INTEGRITY');
  assert.equal(result.status, 'HOLD');
  await assert.rejects(resumeWitness(f.directory, f), /WITNESS_RESUME/);
}

test('one transaction: a restarted writer authenticates its next key and cannot resume an approval', async t => {
  const f = await start(t, { child: true });
  const original = f.expectedPin;
  f.witness = await resumeWitness(f.directory, f);
  assert.equal(f.witness.seal, f.ledger.seal);
  assert.equal(f.witness.audit, f.proof);
  await approve(f);
  const review = await recover(f.directory, f);
  assert.equal(review.reason, 'APPROVED_ONLY');
  assert.equal(review.evidence, 'ONE_TX');
  await assert.rejects(resumeWitness(f.directory, f), /WITNESS_RESUME/);
  await rejects({ ...f, expectedPin: original });
  const checkpoint = join(f.directory, '01.json');
  const forged = JSON.parse(await readFile(checkpoint));
  const stolen = await readFile(join(`${f.directory}.pins`, 'reviewer.der'));
  forged.statement.rotation = stolen.toString('base64');
  forged.statement.fingerprint = sha256(stolen);
  const bytes = JSON.stringify(forged) + '\n';
  await writeFile(checkpoint, bytes);
  await writeFile(join(`${f.directory}.pins`, '01.json'), sha256(bytes));
  await rejects({ ...f, expectedPin: sha256(bytes) });
});

test('one transaction: missing inventory, prior audit, external seal or complete checkpoint cannot resume', async t => {
  const f = await start(t);
  const { operatorInventory: omitted, ...missing } = f.binding;
  for (const binding of [missing, { ...f.binding, operatorInventory: wrong }]) {
    await rejects({ ...f, binding });
    await assert.rejects(createWitness(join(f.directory, 'invalid'), binding), /WITNESS_INVENTORY/);
  }
  await rejects({ ...f, expectedPin: undefined });
  await rejects({ ...f, expectedPin: wrong });
  await rejects(await start(t, { invalidAudit: wrong }));
  await appendFile(join(f.directory, '00.json'), '\n');
  await rejects(f);
  const g = await start(t);
  await rm(join(g.path, '00.json'));
  await rejects(g);
});

test('legacy witness is factual-only; malformed old segments cannot opt out of replay', async t => {
  const f = await start(t, { legacy: true });
  await assert.rejects(resumeWitness(f.directory, f), /WITNESS_RESUME/);
  await approve(f);
  const review = await recover(f.directory, f);
  assert.equal(review.reason, 'APPROVED_ONLY');
  assert.equal(review.evidence, 'LEGACY_FACTUAL_ONLY');
  const g = await start(t, { legacy: true });
  await approve(g, s => { s.segment = { start: 0, end: 23, claim: '', plan: wrong, audit: wrong }; });
  await rejects(g);
});

test('a valid operator signature cannot authenticate the wrong one-transaction review', async t => {
  const changes = {
    missingInventory: s => { delete s.inventory; },
    inventory: s => { s.inventory = wrong; },
    noSegment: s => { delete s.segment; },
    claim: (_, p) => { p.claim = randomUUID(); },
    grant: (_, p) => { p.grant = wrong; },
    prefix: (_, p) => { p.start++; },
    range: (_, p) => { p.end = 23; },
    noSeal: (_, p) => { delete p.seal; },
    priorAudit: (_, p) => { p.audit = wrong; },
    plan: (_, p) => { p.plan = wrong; },
    reviewedInventory: (_, p) => { p.inventory = wrong; },
    effect: (_, p, i) => { i.review.effect = plan[1].id; },
    price: (_, p, i) => { i.review.price = '1'; },
    expiry: (_, p, i) => { i.review.expiresAt += 0.5; },
    shortened: (_, p, i) => { i.review.expiresAt--; },
    renewed: (_, p, i) => { i.review.expiresAt++; },
    sessionExtension: s => { s.expires++; },
    sessionBeforeQuote: s => { s.opened = 2; s.expires += 2; },
    claimBeforeReview: (_, p, i) => { i.claimedAt--; },
    claimFloor: (_, p, i) => { i.claimedAt = i.approvedAt.wall = i.review.expiresAt - 20000; },
    approvalFloor: (_, p, i) => { i.approvedAt.mono = i.deadline - 20000; },
    sessionFloor: (s, p, i) => {
      i.q = s.expires - 20000; i.deadline = i.q + 60000; i.approvedAt.mono = i.q;
    },
    negativeQuote: (_, p, i) => { i.q = -1; i.deadline = 59999; },
  };
  for (const [name, change] of Object.entries(changes)) await t.test(name, async t => {
    const f = await start(t);
    await approve(f, (session, segment, intent) => {
      change(session, segment, intent);
      if (name !== 'grant') {
        segment.review = digest(intent.review);
        const { claim, grant, ...point } = segment;
        segment.grant = digest(point);
      }
    });
    await rejects(f);
  });
});

// Supply the in-memory funding fixture's first receipt with Amsterdam's native
// transfer log and its two canonical descendants, plus an optional empty head.
async function include(f) {
  const chain = fundingFixture(), op = plan[0];
  const raw = await chain.wallets.deployer.signTransaction(transaction(op, chain.saved.quote));
  const transactionHash = Transaction.from(raw).hash;
  const row = { index: 0, phase: 'SIGNED', transactionHash };
  await f.ledger.append(row);
  const at = mono => ({ wall: fixture.saved.now, mono });
  const times = { signed: { observation: 3, signing: at(4), returned: 5 }, fence: at(6), send: at(7) };
  f.changeTime?.(times);
  f.send = times.send;
  await f.witness.record(f.ledger, 'SIGNED', undefined, undefined, times.signed);
  f.expectedPin = await f.witness.record(f.ledger, 'DISPATCHING', undefined, undefined, times.fence);
  chain.saved.mode = 'INCLUDED';
  chain.saved.journals.push({ records: [{ ...row, status: row.phase }] });
  await chain.options.rpc('eth_sendRawTransaction', [raw]);
  const r = chain.receipts.get(transactionHash);
  const { blockNumber, blockHash, transactionIndex } = r;
  r.logs.push({ transactionHash, blockNumber, blockHash, transactionIndex, logIndex: '0x0', removed: false,
    address: '0xfffffffffffffffffffffffffffffffffffffffe', data: toBeHex(BigInt(op.valueWei), 32),
    topics: [id('Transfer(address,address,uint256)'), toBeHex(op.from, 32), toBeHex(op.to, 32)] });
  const hashes = [f.binding.start.hash, id('before inclusion'), blockHash, id('K1'), id('K2'), id('next')];
  let tip = Number(blockNumber) + 2;
  f.rpc = async (method, params = []) => {
    if (method === 'eth_getLogs') return [];
    if (method === 'eth_getBlockByNumber' && params[0] !== '0x0') {
      const n = params[0] === 'latest' ? tip : Number(params[0]);
      return { number: toQuantity(n), hash: hashes[n - 12], parentHash: hashes[n - 13],
        transactions: n === Number(blockNumber) ? [transactionHash] : [] };
    }
    if (params[1] === '0xc') return fixture.options.rpc(method, params);
    return chain.options.rpc(method, params);
  };
  return () => { tip++; };
}

test('K2 observation cannot resume; a confirmed checkpoint survives a later head but not a reused claim', async t => {
  const f = await start(t);
  const challenge = await approve(f);
  const advance = await include(f);
  assert.equal((await recover(f.directory, f)).reason, 'OBSERVED_K2');
  await assert.rejects(resumeWitness(f.directory, f), /WITNESS_RESUME/);
  await reconcile(f, f.ledger);
  f.proof = digest(await audit(f, f.ledger));
  f.expectedPin = await f.witness.record(f.ledger, 'CONFIRMED', undefined, f.proof, f.send);
  advance();
  f.binding = structuredClone(f.binding);
  f.witness = await resumeWitness(f.directory, f);
  assert.equal(f.witness.audit, f.proof);
  assert.deepEqual(rowHistory(f.binding, [f.ledger.entries[2]]).end, f.ledger.entries[2].anchor);
  await approve(f, undefined, challenge);
  await rejects(f);
});

async function incrementalRow(t, invalidAudit, changeTime) {
  const f = await start(t, { incremental: true, invalidAudit });
  f.changeTime = changeTime;
  await approve(f);
  const advance = await include(f);
  await reconcile(f, f.ledger);
  f.ledger = await openLedger(f.path, f.binding, f.ledger.seal);
  return { f, advance };
}

test('incremental checkpoint uses only the reconciled seal, K2 anchor and fresh mutable state', async t => {
  const { f } = await incrementalRow(t);
  const { entries, seal } = f.ledger;
  await assert.rejects(checkpointAudit({ ...f, binding: structuredClone(f.binding) }, f.ledger), /COLD_REPLAY_REQUIRED/);
  await assert.rejects(checkpointAudit(f, { entries, seal: wrong }), /CHECKPOINT_SEAL/);
  const changed = structuredClone(entries);
  changed[2].anchor.hash = id('wrong K2');
  await assert.rejects(checkpointAudit(f, { entries: changed, seal }), /COLD_REPLAY_REQUIRED/);
  const { rpc } = f;
  const check = override => checkpointAudit({ ...f, rpc: async (method, params = []) =>
    override(method, params) ?? rpc(method, params) }, f.ledger);
  await assert.rejects(check((m, [address, tag]) =>
    m === 'eth_getBalance' && address === context.accounts.D && tag === 'pending' ? '0x1' : null), /BALANCE:D/);
  await assert.rejects(check((m, [address, tag]) =>
    m === 'eth_getCode' && address === f.binding.addresses[4] && tag === 'pending' ? '0x01' : null), /EARLY_CREATE/);
  await assert.rejects(check((m, [tag]) => m === 'eth_getBlockByNumber' && tag === entries[2].anchor.number
    ? changed[2].anchor : null), /PREFIX_REORG/);
  let latest = 0;
  await assert.rejects(check((m, [tag]) => m === 'eth_getBlockByNumber' && tag === 'latest' && ++latest === 2
    ? changed[2].anchor : null), /AUDIT_HEAD_DRIFT/);
});

test('incremental checkpoint scans new slots only; restart audits live and reproduces the original pin', async t => {
  const { f, advance } = await incrementalRow(t);
  const { rpc, ledger } = f;
  const record = ledger.entries.at(-1);
  const proof = await checkpointAudit(f, ledger);
  assert.equal(proof.ledger, ledger.seal);
  assert.deepEqual(proof.anchor, record.anchor);
  assert.equal(proof.recordsSha256, digest([record]));
  assert.equal(proof.canSend, false);
  advance();
  const ranges = [];
  f.rpc = async (method, params) => {
    if (method === 'eth_getLogs') ranges.push([params[0].fromBlock, params[0].toBlock]);
    if (method === 'eth_getTransactionByHash' || method === 'eth_getTransactionReceipt') assert.fail(method);
    return rpc(method, params);
  };
  assert.deepEqual(await checkpointAudit(f, ledger), proof);
  assert.deepEqual(ranges, [['0x11', '0x11']]);
  f.proof = digest(proof);
  f.expectedPin = await f.witness.record(ledger, 'CONFIRMED', undefined, f.proof, f.send);
  f.binding = structuredClone(f.binding);
  // Historical receipt drift is fatal despite the authenticated digest.
  const drift = async (m, p) => m === 'eth_getTransactionReceipt' ? { ...record.receipt, gasUsed: '0x1' } : rpc(m, p);
  assert.equal((await recover(f.directory, { ...f, rpc: drift })).reason, 'REORG');
  const replay = [];
  f.rpc = async (m, p) => {
    if (m === 'eth_getLogs') replay.push([p[0].fromBlock, p[0].toBlock]);
    return rpc(m, p);
  };
  f.witness = await resumeWitness(f.directory, f);
  assert.equal(f.witness.audit, f.proof);
  assert.deepEqual(replay, [['0xd', '0x11'], ['0xd', '0x10']]);
  assert.deepEqual(rowHistory(f.binding, [record]).end, record.anchor);
});

test('incremental recovery rejects a validly signed but substituted full audit digest', async t => {
  const { f } = await incrementalRow(t);
  const other = digest(await audit(f, f.ledger));
  f.expectedPin = await f.witness.record(f.ledger, 'CONFIRMED', undefined, other, f.send);
  await rejects(f);
});

async function finish(f) {
  const proof = digest(await checkpointAudit(f, f.ledger));
  f.expectedPin = await f.witness.record(f.ledger, 'CONFIRMED', undefined, proof, f.send);
  return proof;
}

test('valid final checkpoint never masks a signed substitution at an earlier prefix', async t => {
  const { f } = await incrementalRow(t);
  const otherRow = await finish(f);
  assert.equal((await recover(f.directory, f)).reason, 'PREFIX_VERIFIED');
  const { seal } = await resumeWitness(f.directory, f);
  assert.equal(seal, f.ledger.seal);
  const otherCase = await start(t, { incremental: true });
  const foreign = await openLedger(join(otherCase.directory, 'foreign'),
    { ...otherCase.binding, caseId: 'another-case' }, null);
  const startProof = ledger => digest({ stage: 'FUNDING', confirmedPrefix: 0, tip: f.binding.start, ledger });
  for (const [name, audit] of Object.entries({ altered: wrong, prefix: startProof(seal),
    transaction: otherRow, case: startProof(foreign.seal) })) {
    await t.test(name, async t => {
      const { f } = await incrementalRow(t, audit);
      await finish(f);
      await rejects(f);
    });
  }
});

test('signed timeline is evaluated at use, never at cold restart', async t => {
  const expiry = fixture.saved.now + profile.policy.ttlSeconds * 1000;
  for (const [name, change] of Object.entries({
    preApproval: x => { x.signed.observation = 1; },
    signFloor: x => { x.signed.signing.wall = expiry - 20000; x.fence.wall = x.send.wall = expiry - 19000; },
    dynamicFloor: x => {
      x.signed.signing.mono = 20003; x.signed.returned = 20004; x.fence.mono = 20005; x.send.mono = 20006;
    },
    fenceRollback: x => { x.fence.mono = 4; },
    sendRollback: x => { x.send.mono = 5; },
    guardLimit: x => { x.send.mono = 10005; },
    dispatchFloor: x => { x.send.wall = expiry - 3000; },
  })) await t.test(name, async t => {
    const { f } = await incrementalRow(t, undefined, change);
    await finish(f);
    await rejects(f);
  });
  const { f } = await incrementalRow(t, undefined, x => {
    x.signed.signing.wall = expiry - 20001;
    x.fence.wall = x.send.wall = expiry - 3001;
    x.send.mono = 10004;
  });
  await finish(f);
  assert.equal((await recover(f.directory, f)).reason, 'PREFIX_VERIFIED');
  const unused = await start(t);
  await approve(unused);
  assert.equal((await recover(unused.directory, unused)).reason, 'APPROVED_ONLY');
  await assert.rejects(resumeWitness(unused.directory, unused), /WITNESS_RESUME/);
});
