// Offline policy candidate only. Symbolic reads, not a verifier or RPC adapter.
// One POST per method, stable head, no missed slots, retries, signing or send.
// Scope: q to dispatch. A canonical prefix and milestone audits are prerequisites.
import assert from 'node:assert/strict';

const voters = ['A', 'B', 'C', 'D'];
const creations = ['GOV', 'BUD', 'Treasury', 'Timelock', 'Governor'];
const grants = [
  'Treasury.SPENDER.Timelock', 'Treasury.ADMIN.Timelock',
  'Timelock.PROPOSER.Governor', 'Timelock.EXECUTOR.Governor', 'Timelock.CANCELLER.Governor',
];
const handover = [...grants, 'Treasury.ADMIN.deployer', 'Timelock.ADMIN.deployer',
  'Timelock.ADMIN.Timelock', 'Timelock.EXECUTOR.zero', 'Timelock.getMinDelay', 'Governor.timelock'];

// Symbolic role triples denote hasRole. Before renounce and seed, require a
// separate complete history audit plus these live predicates (not enumeration).
export function inventory() {
  const rows = [];
  const count = { F: 0, B: 0 };
  function add(stage, signer, target, effect, getters = [], dependencies = []) {
    const id = stage + (++count[stage]);
    rows.push({ id, signer, target, effect, getters, dependencies });
  }
  for (const payee of [...voters, 'funding', 'caller']) add('F', 'deployer', payee, 'prefund');
  for (const target of creations) {
    const dependencies = target === 'Treasury' ? ['BUD'] : target === 'Governor' ? ['GOV', 'Treasury', 'Timelock'] : [];
    add('B', 'deployer', target, 'CREATE', target === 'Governor' ? ['Timelock.getMinDelay', 'GOV.CLOCK_MODE'] : [], dependencies);
  }
  for (const grant of grants) {
    const [target, role, grantee] = grant.split('.');
    add('B', 'deployer', target, `grant ${grant}`, [`${target}.ADMIN.deployer`, `${target}.getRoleAdmin.${role}`, grant], [grantee]);
  }
  for (const target of ['Treasury', 'Timelock'])
    add('B', 'deployer', target, 'renounce admin', handover, creations.filter(c => c !== target));
  for (const voter of voters) add('B', voter, 'GOV', 'delegate self',
    ['balanceOf', 'delegates', 'getVotes'].map(method => `GOV.${method}.${voter}`));
  add('B', 'funding', 'BUD', 'seed Treasury', [...handover, 'BUD.balanceOf.funding', 'BUD.balanceOf.Treasury'],
    creations.filter(c => c !== 'BUD'));
  return rows;
}

// #132 throughput tariffs, not billing. A wave starts only once the previous
// wave has returned AND its throughput cost has been paid at 240 tCU/s.
const tariff = { chainId: 5, getBlockByNumber: 20, getBalance: 20, getCode: 20,
  getTransactionCount: 20, call: 26, gasPrice: 20, estimateGas: 20,
  getTransactionByHash: 20, getTransactionReceipt: 20 };
export function schedule(row, rttMs = 113) {
  assert.ok(Number.isFinite(rttMs) && rttMs > 0);
  const waves = [];
  function group(gate, requests) {
    for (let i = 0; i < requests.length; i += 4) {
      const reads = requests.slice(i, i + 4);
      const cu = reads.reduce((sum, [method]) => sum + tariff[method], 0);
      const start = waves.at(-1)?.end ?? 0;
      waves.push({ gate, reads, cu, start, end: start + Math.max(rttMs, Math.ceil(cu * 1000 / 240)) });
    }
  }
  const frame = [['getBlockByNumber', 'latest'], ['getBlockByNumber', 'pending/full']];
  const state = [];
  for (const tag of ['H', 'pending']) {
    for (const account of [row.signer, row.target]) {
      state.push(['getCode', account, tag]);
      if (account === row.signer || ['prefund', 'CREATE'].includes(row.effect))
        state.push(['getTransactionCount', account, tag], ['getBalance', account, tag]);
    }
    for (const contract of row.dependencies) state.push(['getCode', contract, tag]);
    for (const getter of row.getters) state.push(['call', getter, tag]);
  }
  for (const gate of ['quote', 'load', 'sign', 'signed', 'dispatch']) {
    if (gate !== 'quote') {
      // The prefix anchor is the tip of an independently verified K2 chain.
      group(gate, [['chainId'], ['getBlockByNumber', 'genesis'], ['getBlockByNumber', 'prefixTip']]);
      group(gate, frame);
      group(gate, state);
    }
    group(gate, [['gasPrice'], ['getBlockByNumber', 'latest']]);
    group(gate, [['estimateGas', row.id]]);
    if (gate === 'signed' || gate === 'dispatch')
      group(gate, [['getTransactionByHash', 'signedHash'], ['getTransactionReceipt', 'signedHash']]);
    group(gate, frame);
  }
  return waves;
}

export function measure(row, rttMs) {
  const waves = schedule(row, rttMs);
  let rpc = 0, cu = 0, peak10s = 0, window = 0, left = 0;
  for (const wave of waves) {
    rpc += wave.reads.length;
    cu += wave.cu;
    window += wave.cu;
    while (wave.start - waves[left].start >= 10000) window -= waves[left++].cu;
    peak10s = Math.max(peak10s, window);
  }
  return { id: row.id, rpc, posts: rpc, cu, waves: waves.length, peak10s, pacedMs: waves.at(-1).end };
}

if (import.meta.main) {
  const rttMs = Number(process.argv[2] ?? 113);
  console.log(JSON.stringify({ model: 'OFFLINE_ONLY_NOT_AUTHORIZED', rttMs, rows: inventory().map(row => measure(row, rttMs)) }, null, 2));
}
