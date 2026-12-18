import assert from 'node:assert/strict';
import test from 'node:test';
import { assertSameHeightReplay } from '../../scripts/qa05_zero_reverse_pipeline.mjs';

const hash = `0x${'ab'.repeat(32)}`;
const requestId = `0x${'00'.repeat(32)}`;
const payment = { direction: 'out', requestId, proposalId: '2', amount: '2000' };
const original = {
  publication: { asOfBlock: '29', asOfBlockHash: hash },
  sql: {
    checkpoint: { h: '29', hash }, treasury: { balance: '8000', total_out: '2000' },
    transfers: [{ direction: 'in', amount: '10000' }, { direction: 'out', amount: '2000' }],
    disbursements: [{ proposal_id: '2', request_id: requestId, amount: '2000' }],
  },
  api: {
    winner: { proposalId: '2', requestId, state: 'Executed' }, loser: { proposalId: '1', requestId, state: 'Queued' },
    treasuryTransfers: [payment, { direction: 'in', amount: '10000' }], winnerTransfers: [payment], loserTransfers: [],
  },
};

for (const [label, change] of [
  ['same height on a different fork', ({ publication, sql }) => { publication.asOfBlockHash = sql.checkpoint.hash = `0x${'cd'.repeat(32)}`; }],
  ['SQL treasury drift', ({ sql }) => { sql.treasury.balance = '7000'; }],
  ['disbursement reassigned to loser', ({ sql }) => { sql.disbursements[0].proposal_id = '1'; }],
  ['winner detail drift', ({ api }) => { api.winner.requestId = hash; }],
  ['loser detail drift', ({ api }) => { api.loser.state = 'Executed'; }],
]) {
  test(`replay rejects ${label}`, () => {
    const rebuilt = structuredClone(original);
    change(rebuilt);
    assert.throws(() => assertSameHeightReplay(original, rebuilt), { code: 'ERR_ASSERTION' });
  });
}

for (const [label, duplicate] of [
  ['SQL payout', ({ sql }) => sql.transfers.push(sql.transfers[1])],
  ['disbursement', ({ sql }) => sql.disbursements.push(sql.disbursements[0])],
  ['unfiltered API payout', ({ api }) => api.treasuryTransfers.push(payment)],
  ['loser payout', ({ api }) => api.loserTransfers.push(payment)],
]) {
  test(`identical databases cannot mask a duplicate ${label}`, () => {
    const corrupt = structuredClone(original);
    duplicate(corrupt);
    assert.throws(() => assertSameHeightReplay(corrupt, structuredClone(corrupt)), { code: 'ERR_ASSERTION' });
  });
}
