import assert from 'node:assert/strict';
import { sha256 } from '../../scripts/sc10_case_profile.mjs';

// Models only the lease API; real inode/fence/durability tests use the real store.
export function memoryContinuationStore(binding, saved) {
  const entries = [], state = { active: false, claims: 0, finishes: 0 };
  const format = kind => `dao-budget-sc10-${binding.stage.toLowerCase()}-${kind}-v1`;
  const encode = value => Buffer.from(JSON.stringify(value));
  const digest = () => sha256(JSON.stringify(entries.map(({ claimSha256, journalSha256 }) => ({ claimSha256, journalSha256 }))));
  const store = {
    async readHistory() { assert.equal(state.active, false, 'unsealed claim HOLD'); return structuredClone(entries); },
    async claim(request) {
      assert.equal(state.active, false); assert.equal(request.historySha256, digest()); state.active = true; state.claims++;
      await saved.onClaim?.();
      const ordinal = entries.length, directoryIdentity = `1:${100 + ordinal}`, claim = { format: format('segment-claim'), ...binding,
        ordinal, ...request, directoryIdentity, fileIdentity: `1:${200 + ordinal}` };
      const claimSha256 = sha256(JSON.stringify(claim) + '\n'); let journalBytes, attemptBytes;
      return { ordinal, claimSha256,
        async persistAttempt(value) { saved.attempts.push(structuredClone(value)); await saved.onAttempt?.(value); attemptBytes = encode(value); },
        async persistJournal(value) { saved.journals.push(structuredClone(value)); await saved.onJournal?.(value); journalBytes = encode(value); },
        async finish() {
          state.finishes++; await saved.onFinish?.(); assert.ok(journalBytes && attemptBytes);
          const journalSha256 = sha256(journalBytes), attemptSha256 = sha256(attemptBytes);
          entries.push({ claim, claimSha256, journalBytes, journalSha256, attemptBytes, attemptSha256,
            seal: { format: format('segment-seal'), ...binding, ordinal, claimSha256, journalSha256, attemptSha256,
              claimIdentity: claim.fileIdentity, journalIdentity: `1:${300 + ordinal}`, attemptIdentity: `1:${400 + ordinal}`, directoryIdentity, fileIdentity: `1:${500 + ordinal}` } });
          state.active = false;
        } };
    }
  };
  return { store, entries, state };
}
