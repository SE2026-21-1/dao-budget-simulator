import assert from 'node:assert/strict';
import test from 'node:test';
import { main, observationError } from '../scripts/sc10_deployment_coordinator_cli.mjs';

const digest = 'a'.repeat(64);
const common = ['--profile', '/profile', '--accounts', '/accounts', '--source-root', '/source', '--output', '/output',
  '--approve-profile-sha256', digest, '--approve-accounts-sha256', digest];
const campaign = [...common, '--approve-helper-head', 'b'.repeat(40), '--campaign-id', 'synthetic'];
const observe = [...campaign, '--plan', '/plan', '--approve-plan-sha256', digest];
const funding = ['--funding-journal', '/journal', '--approve-funding-journal-sha256', digest];

test('operator rejects stage substitution, missing prerequisites and unsafe input without echoing values', async t => {
  const errors = t.mock.method(console, 'error', () => {});
  async function rejects(argv, code) {
    assert.equal(await main(argv), 1);
    const [line] = errors.mock.calls.at(-1).arguments;
    assert.doesNotMatch(line, /never-echo/);
    const report = JSON.parse(line);
    assert.equal(report.errorCode, code);
    assert.equal(report.canSend, false);
  }
  for (const command of ['contracts', 'bootstrap', 'verify'])
    await rejects([command, ...observe], 'INVALID_OBSERVATION_STAGE_INPUT');
  await rejects(['fund', ...observe, ...funding], 'INVALID_OBSERVATION_STAGE_INPUT');
  await rejects(['fund', ...observe, '--stage', 'BOOTSTRAP'], 'INVALID_OPERATOR_ARGUMENTS');
  await rejects(['status', ...observe, '--stage', 'DEMO'], 'INVALID_OBSERVATION_STAGE_INPUT');
  await rejects(['verify', ...observe, ...funding, '--output', '/never-echo'], 'INVALID_OPERATOR_ARGUMENTS');
  await rejects(['export', ...campaign, ...funding, '--approve-history-sha256', 'never-echo'], 'INVALID_OPERATOR_DIGEST');
  await rejects(['export', ...campaign, ...funding, '--approve-history-sha256', digest, '--signer-config', 'never-echo'], 'INVALID_OPERATOR_ARGUMENTS');
  await rejects(['preflight', ...common, '--helper-source', 'a'.repeat(40), '--application-release-source', 'b'.repeat(40),
    '--operational-policy-sha256', digest, '--segment-size', '1'], 'INVALID_PLAN_STRATEGY');
});

test('contract checkpoint does not certify bootstrap and pending evidence overrides earlier K2', () => {
  const plan = { reviewBoundaries: { BOOTSTRAP: [5, 10, 15, 17] } };
  const prefix = confirmedPrefix => ({ status: 'PREFIX_K2_REVIEWABLE', confirmedPrefix });
  assert.equal(observationError('contracts', prefix(4), plan), 'CONTRACTS_K2_INCOMPLETE');
  assert.equal(observationError('contracts', prefix(5), plan), null);
  assert.equal(observationError('verify', prefix(16), plan), 'BOOTSTRAP_K2_INCOMPLETE');
  assert.equal(observationError('verify', { status: 'COMPLETE_K2', confirmedPrefix: 17 }, plan), null);
  for (const command of ['contracts', 'bootstrap', 'verify', 'fund', 'status']) {
    assert.equal(observationError(command, { status: 'PENDING_HOLD', confirmedPrefix: 5 }, plan), 'PENDING_HOLD');
    assert.equal(observationError(command, { status: 'BLOCKED', reconciliation: { errorCode: 'READ_ONLY_RPC_TIMEOUT' } }, plan), 'READ_ONLY_RPC_TIMEOUT');
  }
});
