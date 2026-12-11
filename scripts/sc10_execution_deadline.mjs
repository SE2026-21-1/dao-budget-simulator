import { CaseError } from './sc10_case_profile.mjs';

export const SHARED_DEADLINE_FORMAT = 'dao-budget-sc10-shared-absolute-deadline-v1';
export const SHARED_DEADLINE_AUTHORITY_FORMAT = 'dao-budget-sc10-funding-segment-authority-v6';

// One original expiry and one executionClock for every awaited read, dispatch and
// poll. Timers are wakeups, not proof of a finite scheduling or physical I/O bound.
export function createExecutionDeadline({ expiresAt, clock, timers = globalThis }) {
  if (!Number.isFinite(expiresAt) || typeof clock !== 'function'
    || typeof timers.setTimeout !== 'function' || typeof timers.clearTimeout !== 'function')
    throw new CaseError('INVALID_EXECUTION_DEADLINE');
  const controller = new AbortController();
  let stopped;
  function stop(error) {
    stopped ??= error;
    if (!controller.signal.aborted) controller.abort(stopped);
    return stopped;
  }
  function remaining() {
    if (stopped) throw stopped;
    let now;
    try { now = clock(); } catch (error) { throw stop(error); }
    if (!Number.isFinite(now)) throw stop(new CaseError('INVALID_EXECUTION_DEADLINE'));
    if (now >= expiresAt) throw stop(new CaseError('EXECUTION_DEADLINE_EXPIRED'));
    return expiresAt - now;
  }
  function check() { remaining(); }
  async function run(operation, { mutation = false } = {}) {
    check();
    let timer, abort;
    try {
      const value = await new Promise((resolve, reject) => {
        abort = () => reject(controller.signal.reason);
        controller.signal.addEventListener('abort', abort, { once: true });
        function wake() {
          try { timer = timers.setTimeout(wake, Math.ceil(remaining())); }
          catch (error) { reject(error); }
        }
        wake();
        // No late operation starts after an expired scheduling turn.
        Promise.resolve().then(() => { check(); return operation(controller.signal); }).then(resolve, reject);
      });
      check();
      return value;
    } catch (error) {
      try { check(); } catch (expired) { error = expired; }
      if (mutation && error?.code === 'EXECUTION_DEADLINE_EXPIRED')
        throw new CaseError('EXECUTION_DEADLINE_MUTATION_UNKNOWN');
      if (mutation && !(error instanceof CaseError)) throw new CaseError('RPC_MUTATION_RESULT_UNKNOWN');
      throw error;
    } finally {
      timers.clearTimeout(timer);
      controller.signal.removeEventListener('abort', abort);
    }
  }
  async function physical(operation, retain) {
    check();
    try {
      // Never race a signer, write, fsync or seal: drain it before recovery writes
      // can start. Retain a returned lease/signature identity before checking time.
      const value = await operation();
      retain?.(value);
      check();
      return value;
    } catch (error) {
      check();
      throw error;
    }
  }
  async function pause(ms) {
    if (!Number.isSafeInteger(ms) || ms <= 0) throw new CaseError('INVALID_EXECUTION_DEADLINE_POLL');
    const delay = Math.min(ms, remaining());
    let timer;
    try {
      await run(() => new Promise(resolve => { timer = timers.setTimeout(resolve, Math.ceil(delay)); }));
    } finally { timers.clearTimeout(timer); }
  }
  return Object.freeze({ check, remaining, run, physical, pause, signal: controller.signal, expiresAt });
}
