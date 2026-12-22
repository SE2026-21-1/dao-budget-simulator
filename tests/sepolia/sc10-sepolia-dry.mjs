// Test-only Sepolia rehearsal. APPROVE_ONCE is a simulated human decision,
// not a signature or a transferable permit. Only complete mock rows can replay.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { parsePublicJson } from '../../scripts/sepolia_public_json.mjs';
import { remaining } from '../helpers/sc10-academic-gates.mjs';
import { digest, dryConfig, openTranscript } from './sc10-sepolia-dry-transport.mjs';

const noAuthority = Object.freeze({ canSign: false, canSend: false, canResume: false });
const now = () => Math.floor(performance.timeOrigin + performance.now());
const root = digest(dryConfig);

function point(mock, index, prefix, challenge, openedAt) {
  const intent = mock.intent(index);
  const review = { mode: dryConfig.mode, prefix, index, challenge, intent, openedAt, expiresAt: openedAt + mock.ttlMs };
  return { review, grant: digest(review) };
}

function complete(mock, { review, grant }, answer, quotedAt, simulatedAt) {
  const { index, openedAt, expiresAt, intent, challenge } = review;
  assert.equal(answer, `APPROVE_ONCE ${grant}`, 'REVIEW_REQUIRED');
  assert.match(challenge, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.ok([openedAt, expiresAt, quotedAt, simulatedAt].every(Number.isSafeInteger)
    && 0 <= openedAt && openedAt <= quotedAt && quotedAt <= simulatedAt, 'TIMELINE');
  const deadline = quotedAt + 60000;
  remaining(simulatedAt, Math.min(expiresAt, deadline), 20000);
  return { index, challenge, openedAt, expiresAt, quotedAt, deadline, simulatedAt, answer,
    intentSha256: digest(intent), outcome: mock.simulate(index, intent) };
}

// The latest prefix pin must travel separately from the JSON. Recompute every
// historical decision, deadline and receipt binding before offering the next op.
function session(mock, history = [], expectedPin = root) {
  let prefix = root, setupPin, pending;
  const records = [];
  function append(row) {
    assert.ok(!records.length || row.openedAt >= records.at(-1).simulatedAt, 'CLOCK_REGRESSION');
    prefix = digest({ prefix, row });
    records.push(row);
    if (records.length === mock.setup) setupPin = prefix;
  }
  assert.ok(Array.isArray(history) && history.length <= mock.length, 'INVALID_PREFIX');
  for (const row of history) {
    const expected = point(mock, records.length, prefix, row.challenge, row.openedAt);
    const replayed = complete(mock, expected, row.answer, row.quotedAt, row.simulatedAt);
    assert.deepEqual(row, replayed, 'CHECKPOINT_DRIFT');
    append(replayed);
  }
  assert.equal(prefix, expectedPin, 'STALE_CHECKPOINT');
  function handoff() {
    assert.ok(setupPin, 'INCOMPLETE_SETUP');
    return { ...mock.deployment(), setupPin, ...noAuthority };
  }
  return Object.freeze({
    ...noAuthority,
    review() {
      assert.equal(pending, undefined, 'REVIEW_PENDING');
      assert.ok(records.length < mock.length, 'REHEARSAL_COMPLETE');
      pending = point(mock, records.length, prefix, randomUUID(), now());
      return structuredClone(pending);
    },
    decide(display, answer) {
      const expected = pending;
      pending = undefined; // consume on refusal, drift or expiry too
      assert.ok(expected, 'NO_PENDING_REVIEW');
      assert.deepEqual(display, expected, 'REVIEW_CHANGED');
      const quotedAt = now();
      const row = complete(mock, expected, answer, quotedAt, now());
      append(row);
      return { ...row.outcome, pin: prefix };
    },
    checkpoint: () => JSON.stringify(records),
    handoff,
    validateHandoff(bytes) {
      const expected = handoff();
      assert.deepEqual(parsePublicJson(bytes), expected, 'HANDOFF_DRIFT');
      return expected;
    }
  });
}

export async function startDryRun(configBytes) {
  return session(await openTranscript(configBytes));
}

export async function replayDryRun(configBytes, checkpointBytes, expectedPin) {
  assert.match(expectedPin, /^[a-f0-9]{64}$/, 'EXTERNAL_PIN_REQUIRED');
  const history = parsePublicJson(checkpointBytes);
  return session(await openTranscript(configBytes), history, expectedPin);
}
