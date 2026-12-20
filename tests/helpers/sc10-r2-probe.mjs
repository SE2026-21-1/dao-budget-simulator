// Node 24: node tests/helpers/sc10-r2-probe.mjs --publicnode
// After independent ceremony approval only, append --case-id <utility UUID case>
// --accounts <absolute public map path> --approve-accounts-sha256 <witnessed raw digest>.
// Two public observations. No wallet, signer, profile, alternate route or activation.
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { getCreateAddress, id, isHexString, keccak256, toBeHex, toQuantity, verifyAuthorization, ZeroAddress, ZeroHash } from 'ethers';
import { SEPOLIA, validateRoleMap } from '../../scripts/governance_sepolia.mjs';
import { freshAccountCheck } from '../../scripts/prepare_fresh_sepolia_accounts.mjs';
import { flags, readPublic } from '../../scripts/sc10_case_cli.mjs';
import { sha256, SOURCE } from '../../scripts/sc10_case_profile.mjs';
import { parsePublicJson } from '../../scripts/sepolia_public_json.mjs';
import { fundingFrame, fundingFrameR2 } from './sc10-impact.mjs';

export function approvedMap(caseId, bytes, accountsSha256) {
  assert.match(caseId, /^sc10-fresh-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.ok(sha256(bytes) === accountsSha256, 'Unapproved map bytes');
  const map = parsePublicJson(bytes);
  const accounts = validateRoleMap(map, SOURCE);
  assert.equal(map.signerOwner, 'dung0611');
  assert.deepEqual(map.accounts, accounts);
  return { accounts, creates: freshAccountCheck()(accounts), caseId, accountsSha256 };
}

async function input([route, ...args]) {
  assert.ok(route === '--publicnode', 'Explicit --publicnode required');
  if (!args.length) {
    const addresses = Array.from({ length: 14 }, (_, i) => `0x${id(`sc10-r2-synthetic-${i}`).slice(-40)}`);
    return { accounts: addresses.slice(0, 9), creates: addresses.slice(9).map(address => ({ address })) };
  }
  const options = flags(args, ['--case-id', '--accounts', '--approve-accounts-sha256']);
  return approvedMap(options['--case-id'], await readPublic(options['--accounts']), options['--approve-accounts-sha256']);
}

const operation = { gasLimit: '25200' };
const block = (tag, full = false) => ['eth_getBlockByNumber', [tag, full]];
const receipt = hash => ['eth_getTransactionReceipt', [hash]];
const methods = ['eth_getTransactionCount', 'eth_getBalance', 'eth_getCode'];
const state = (address, tag) => methods.map(method => [method, [address, tag]]);
// EIP-4788 is a nonempty control. Read NUMBER and all EXTCODEHASH words in
// one simulated execution per tag. This tests eth_call, not getCode routing.
const beaconRoots = '0x000f3df6d732807ef1319fb7b8bb8522d0beac02';
function codeFrame(addresses) {
  assert.ok(addresses.length === 14 && addresses.every(address => isHexString(address, 20)));
  let data = '0x43600052'; // mstore(0, number())
  for (const [i, address] of [beaconRoots, ...addresses].entries()) {
    data += `73${address.slice(2)}3f61${toBeHex(32 * (i + 1), 2).slice(2)}52`;
  }
  return { data: `${data}6102006000f3` }; // return(0, 16 * 32)
}

export function checkCodeFrame(result, height, control) {
  if (!isHexString(result, 512) || !isHexString(control, true) || control === '0x') return 'MISSING';
  const word = i => `0x${result.slice(2 + 64 * i, 66 + 64 * i).toLowerCase()}`;
  if (BigInt(word(0)) !== BigInt(height) || word(1) !== keccak256(control)) return 'INCONSISTENT';
  // EIP-1052 distinguishes nonexistent accounts from accounts with empty code.
  const empty = keccak256('0x');
  for (let i = 2; i < 16; i++) if (word(i) !== ZeroHash && word(i) !== empty) return 'NONEMPTY';
  return 'EMPTY';
}

async function batch(reads) {
  const response = await fetch(SEPOLIA.rpc, {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10_000),
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(reads.map(([method, params = []], id) => ({ jsonrpc: '2.0', method, params, id }))),
  });
  assert.ok(response.ok, `HTTP ${response.status}`);
  const results = new Map();
  for (const row of await response.json()) {
    assert.ok(row.jsonrpc === '2.0' && Number.isInteger(row.id) && reads[row.id] && !results.has(row.id));
    results.set(row.id, Object.hasOwn(row, 'error') ? null : row.result);
  }
  return reads.map((_, i) => results.get(i) ?? null);
}

const validQuantity = x => typeof x === 'string' && /^0x(?:0|[1-9a-f][0-9a-f]*)$/.test(x);
const validState = (x, i) => i % 3 === 2 ? isHexString(x, true) : validQuantity(x);

export function checkHistory(history, start, firstHash, lastHash) {
  assert.equal(history[0].hash, firstHash, 'Anchor reorganized');
  assert.equal(history.at(-1).hash, lastHash, 'Tip reorganized');
  for (const [i, header] of history.entries()) {
    assert.ok(isHexString(header.hash, 32));
    assert.equal(header.number, toQuantity(start + i));
    if (i) assert.equal(header.parentHash, history[i - 1].hash, 'Broken canonical ancestry');
  }
}

// This is an unrelated public inclusion sample, not a case receipt or a success requirement.
export function checkReceipt(anchor, first, again) {
  assert.ok(isHexString(first?.transactionHash, 32) && ['0x0', '0x1'].includes(first.status));
  assert.equal(first.blockHash, anchor.hash);
  assert.equal(first.blockNumber, anchor.number);
  assert.equal(first.transactionIndex, '0x0');
  assert.equal(anchor.transactions[0], first.transactionHash);
  assert.deepEqual(again, first, 'Receipt changed');
}

// Sample only signed public envelopes already checked by fundingFrameR2. A 7702
// delegation changes the recovered authority, not necessarily the fee payer.
function codeTargets(txs) {
  const targets = [];
  for (const tx of txs) {
    if (tx.to === null) targets.push({ address: getCreateAddress(tx), kind: 'CREATE', hash: tx.hash });
    for (const auth of tx.authorizationList ?? []) {
      const address = verifyAuthorization(auth, { r: auth.r, s: auth.s, v: BigInt(auth.v ?? auth.yParity) });
      const expected = auth.address === ZeroAddress ? '0x' : `0xef0100${auth.address.slice(2).toLowerCase()}`;
      targets.push({ address, kind: 'EIP7702', hash: tx.hash, expected });
      if (targets.length === 4) break;
    }
    if (targets.length === 4) break;
  }
  return targets;
}

export function codeEvidence(stable, targets, values) {
  if (!stable) return 'UNSTABLE';
  if (!targets.length) return 'NO_CANDIDATE';
  let result = 'EQUAL';
  for (const [i, target] of targets.entries()) {
    const offset = i * 3;
    const bytes = [values[offset], values[offset + 1], values[offset + 2]];
    if (!bytes.every(code => isHexString(code, true))) return 'MISSING';
    const [pinned, latest, pending] = bytes.map(code => code.toLowerCase());
    if (latest !== pinned) return 'INCONSISTENT';
    if (pending === latest) continue;
    if (target.kind === 'CREATE' ? latest !== '0x' : pending !== target.expected) return 'INCONSISTENT';
    result = target.kind;
  }
  return result;
}

async function observe({ accounts, creates }) {
  const at = new Date().toISOString();
  const profile = { manifestTemplate: { accounts }, creates, policy: { feeCapWei: '500000000' } };
  const addresses = [...Object.values(accounts), ...creates.map(c => c.address)].map(a => a.toLowerCase());
  const [chainId, genesis, height, tip, pending] = await batch([['eth_chainId'], block('0x0'),
    ['eth_blockNumber'], block('latest'), block('pending', true)]);
  assert.equal(chainId, toQuantity(SEPOLIA.chainId));
  assert.equal(genesis.number, '0x0');
  assert.equal(genesis.hash, SEPOLIA.genesisHash);
  assert.ok(validQuantity(tip.number) && Number.isSafeInteger(Number(tip.number)) && Number(tip.number) >= 2);
  const H = Number(tip.number), anchorTag = toQuantity(H - 2), parent = toQuantity(H - 1);
  const child = pending.parentHash === tip.hash && pending.number === toQuantity(H + 1);
  const txs = pending.transactions;

  // Give both implementations precisely the same captured data. Never fall through
  // to a newer live frame or supply a made-up answer for an uncaptured request.
  const replay = async (method, params = []) => {
    if (method === 'eth_blockNumber') return height;
    if (method === 'eth_getBlockByNumber') {
      if (params[0] === 'latest' && params[1] === false) return tip;
      if (params[0] === 'pending' && params[1] === true) return pending;
    }
    throw Object.assign(new Error('Uncaptured read'), { code: 'UNCAPTURED_READ' });
  };
  async function classify(frame) {
    try {
      const { tip: _, senders: __, ...stats } = await frame(replay, profile, operation);
      return { result: 'PASS', ...stats };
    } catch (error) {
      if (!error.code) throw error;
      return { result: 'HOLD', reason: error.code };
    }
  }
  const old = await classify(fundingFrame), r2 = await classify(fundingFrameR2);
  const targets = r2.result === 'PASS' ? codeTargets(txs) : [];
  const sender = txs[0]?.from;
  const tags = [tip.number, 'latest', 'pending'];
  const [anchor, previous, ...historical] = await batch([block(anchorTag), block(parent),
    ...addresses.flatMap(address => state(address, anchorTag))]);
  checkHistory([anchor, previous, tip], H - 2, anchor.hash, tip.hash);
  const sample = anchor.transactions[0];
  assert.ok(isHexString(sample, 32), 'No public receipt sample at K2');
  const current = await batch(addresses.flatMap(address => [...state(address, 'latest'), ...state(address, 'pending')]));
  const frame = codeFrame(addresses);
  const [first, control, ...results] = await batch([
    receipt(sample), ['eth_getCode', [beaconRoots, tip.number]],
    ...[anchorTag, 'latest', 'pending'].map(tag => ['eth_call', [frame, tag]]),
    ...targets.flatMap(({ address }) => tags.map(tag => ['eth_getCode', [address, tag]])),
    ...(sender ? tags.flatMap(tag => state(sender, tag)) : []),
  ]);
  // Close only AFTER all state reads; a latest read in the same batch cannot bracket them.
  const [again, canonical, middle, end, close] = await batch([receipt(sample), block(anchorTag), block(parent),
    block(tip.number), block('latest')]);
  checkHistory([canonical, middle, end], H - 2, anchor.hash, tip.hash);
  checkReceipt(canonical, first, again);
  const stable = child && tip.number === height && close?.hash === tip.hash && close.number === height;
  const missing = methods.map(() => 0);
  let nonempty = 0;
  for (const values of [historical, current]) for (const [i, value] of values.entries()) {
    if (!validState(value, i)) missing[i % 3]++;
    else if (value !== (i % 3 === 2 ? '0x' : '0x0')) nonempty++;
  }
  const codeFrames = [H - 2, H, H + 1].map((height, i) => checkCodeFrame(results[i], height, control));
  const witnesses = results.slice(3);
  const senderState = witnesses.slice(targets.length * 3);
  const [pinnedNonce, pinnedBalance, , nonce, balance, , nextNonce, nextBalance] = senderState;
  const codeResult = codeEvidence(stable, targets, witnesses);
  const protectedAddress = value => addresses.includes(value?.toLowerCase());
  const direct = txs.filter(tx => protectedAddress(tx.from) || protectedAddress(tx.to) ||
    tx.authorizationList?.some(auth => protectedAddress(auth.address))).length;
  const credits = Number(protectedAddress(pending.miner)) +
    (pending.withdrawals?.filter(row => protectedAddress(row.address)).length ?? 0);
  return {
    at, chainId, genesisHash: genesis.hash, height, H, hash: tip.hash, pendingParent: pending.parentHash, child, stable,
    anchor: anchorTag, anchorHash: anchor.hash, receipt: sample, receiptStatus: first.status, canonicalK2: true,
    close: close?.number, miner: pending.miner, withdrawals: pending.withdrawals?.length ?? null,
    transactions: txs.length, full: txs.every(tx => isHexString(tx.hash, 32) && isHexString(tx.from, 20)),
    blobs: txs.filter(tx => tx.type === '0x3').length,
    callsOrBlobsOrCreates: txs.filter(tx => tx.type === '0x3' || tx.to === null || tx.input !== '0x').length,
    directEndpoints: direct, directCredits: credits, authorizations: txs.reduce((n, tx) => n + (tx.authorizationList?.length ?? 0), 0),
    protectedReads: historical.length + current.length, missingNonceBalanceCode: missing, nonempty,
    historical: historical.every(validState) && codeFrames[0] === 'EMPTY',
    codeFrames, numberWitness: stable && codeFrames[1] === 'EMPTY' && codeFrames[2] === 'EMPTY',
    senderNonce: [nonce, nextNonce], senderReadsComplete: senderState.every(validState),
    nonceWitness: stable && !!sender && validQuantity(nonce) && nonce === pinnedNonce && nonce === txs[0].nonce &&
      validQuantity(nextNonce) && BigInt(nextNonce) > BigInt(nonce),
    balanceWitness: stable && !!sender && validQuantity(balance) && balance === pinnedBalance && validQuantity(nextBalance) && balance !== nextBalance,
    codeCandidates: targets.map(({ kind, hash }) => ({ kind, hash })), codeResult,
    codeWitness: codeResult === 'CREATE' || codeResult === 'EIP7702', old, r2,
  };
}

export function summarize(samples) {
  const clean = samples.every(s => s.stable && s.historical && s.full && s.r2.result === 'PASS' &&
    s.numberWitness && s.senderReadsComplete && !s.nonempty && !s.missingNonceBalanceCode.some(Boolean) &&
    !['MISSING', 'INCONSISTENT'].includes(s.codeResult));
  const distinct = ['nonceWitness', 'balanceWitness', 'codeWitness'].every(key => samples.some(s => s[key]));
  return clean && distinct ? 'OBSERVED_NOT_AUTHORIZED' : 'HOLD';
}

if (import.meta.main) {
  const subject = await input(process.argv.slice(2)).catch(() => { throw new Error('Invalid probe arguments or unapproved public map'); });
  const { caseId, accountsSha256 } = subject;
  console.log(JSON.stringify({ endpoint: SEPOLIA.rpc, source: SOURCE, mode: caseId ? 'PUBLIC_MAP' : 'SYNTHETIC', caseId, accountsSha256 }));
  const first = await observe(subject);
  console.log(JSON.stringify(first));
  await delay(13_000);
  const second = await observe(subject);
  console.log(JSON.stringify(second));
  const advanced = second.H - first.H;
  assert.ok(advanced > 0 && advanced <= 5, 'No bounded extension observed');
  const history = await batch(Array.from({ length: advanced + 1 }, (_, i) => block(toQuantity(first.H + i))));
  checkHistory(history, first.H, first.hash, second.hash);
  const status = summarize([first, second]);
  console.log(JSON.stringify({ advanced, canonicalExtension: true, transactions: first.transactions + second.transactions, status }));
  if (caseId && status === 'HOLD') process.exitCode = 1;
}
