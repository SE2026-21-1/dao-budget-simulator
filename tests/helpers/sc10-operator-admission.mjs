// Inactive, exclusive-account rehearsal. This is a quota gate, not authority.
// Use one handle through all reviews, audits and reconciliations. A new process
// must own the same scratch directory and the previous dispatcher must be gone.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { outputNew } from '../../scripts/sc10_case_cli.mjs';
import { meter, startWave } from './sc10-academic-transport.mjs';
import { accountPacer } from './sc10-e-admission.mjs';

// Same read-only vocabulary and throughput charges as academic-transport.
// The meter pays for the whole first wave; only an extra attempt pays here.
const costs = { eth_chainId: 5, eth_blockNumber: 10, eth_getBlockByNumber: 20, eth_getBalance: 20,
  eth_getTransactionCount: 20, eth_getCode: 20, eth_getTransactionByHash: 20,
  eth_getBlockReceipts: 500, eth_getTransactionReceipt: 20, eth_call: 26, eth_gasPrice: 20, eth_estimateGas: 20, eth_getLogs: 60 };
const capacity = 3000, rate = 0.24, sendCU = 50;
export { costs, sendCU };
// If debit-to-arrival delays span <=500 ms, every half-open provider
// 10 s interval maps into one client 10.5 s interval, even across waves.
// Conditional model only: no bound on late timeouts or other account users.
export const operatorLimit = 2400, operatorWindowMs = 10500;

export function operatorReads(read, admission, trace) {
  return meter((method, params) => {
    trace?.request(method, params);
    return admission.read(read, method, params, trace);
  }, Object.assign(trace ?? { waves: [] }, { admission }));
}

export async function operatorAdmission({ now = () => performance.now(), sleep = delay, directory,
  limit = operatorLimit, windowMs = operatorWindowMs }) {
  const pace = accountPacer(limit, windowMs);
  // No persisted wall time or monotonic epoch. Arm the crash fence durably
  // BEFORE returning a dispatcher, never in a shutdown hook. On any reopen
  // assume a completely spent bucket and an entire rolling window of debt.
  let reopen = false;
  if (directory !== undefined) {
    try { await outputNew(join(directory, 'operator-account.used'), 'exclusive offline account\n'); }
    catch (error) {
      if (error.code !== 'EEXIST') throw error;
      reopen = true;
    }
  }
  const origin = now();
  const elapsed = () => now() - origin;
  if (reopen) {
    const until = Math.max(windowMs, capacity / rate);
    for (let t = elapsed(); t < until; t = elapsed()) await sleep(Math.ceil(until - t));
  }

  let phase = 'idle', last = -Infinity, pending = 0;
  let head, until;
  function runway(tip, reserve) {
    if (!head) return;
    assert.ok(tip.number === head.number && tip.hash === head.hash, 'ADMISSION_HEAD_CHANGED');
    assert.ok(elapsed() + reserve < until, 'ADMISSION_RUNWAY');
  }
  function debit(at, cost) {
    assert.equal(pace(at, cost), at);
    last = at;
  }
  async function wave(cost) {
    assert.notEqual(phase, 'opening', 'QUOTE_OPENING');
    pending++;
    try {
      // Concurrent timeouts in one meter batch can wake together. Recompute
      // after each sleep and commit synchronously, never book future credit.
      for (;;) {
        const at = elapsed(), due = pace.earliest(at, cost);
        if (phase === 'signed') assert.ok(pace.available(at) >= cost + sendCU, 'SIGNED_QUOTA');
        if (due <= at) return debit(at, cost);
        assert.ok(phase === 'idle' || phase === 'sync', 'FRESH_QUOTA');
        await sleep(Math.ceil(due - at));
      }
    } finally { pending--; }
  }
  return {
    wave,
    async read(read, method, params, trace) {
      assert.ok(Object.hasOwn(costs, method), 'READ_ONLY');
      assert.notEqual(phase, 'opening', 'QUOTE_OPENING');
      pending++;
      let retryWave, started;
      try {
        for (let attempt = 0; ; attempt++) {
          try { return await read(method, params); }
          catch (error) {
            if (error?.status === 429 || error?.code === 429 || error?.message === 'HTTP_429')
              throw new Error('RPC_QUOTA');
            if (error?.name !== 'TimeoutError' && error?.code !== 'ETIMEDOUT' && error?.message !== 'RPC_TIMEOUT') throw error;
            // Only a settled read timeout. Never race a still-running request,
            // retry an application error or sleep inside a fresh quote.
            if (phase !== 'idle' || attempt) throw new Error('RPC_SLOW');
            await wave(costs[method]);
            if (trace) {
              started = performance.now();
              retryWave = startWave(trace, [{ method, params }], costs[method], started);
              retryWave.retry = true;
            }
          }
        }
      } finally {
        pending--;
        if (retryWave) retryWave.elapsed = performance.now() - started;
      }
    },
    async beforeQuote() {
      assert.equal(phase, 'idle', 'ACTIVE_QUOTE');
      assert.equal(pending, 0, 'ADMISSION_BUSY');
      phase = 'opening';
      // The last rolling debit must expire AND sustained credit must recover.
      // No slot, RTT, future review length or future RPC results enter here.
      const clear = Math.max(elapsed(), last + windowMs);
      const full = clear + (limit - pace.available(clear)) / rate;
      for (let at = elapsed(); pace.available(at) < limit; at = elapsed())
        await sleep(Math.max(1, Math.ceil(full - at)));
      head = undefined;
      phase = 'quote';
    },
    // After refill, inside q. Never infer delivery from a timestamp. A manual
    // Anvil head is fixed; moving fixtures must actually observe a transition.
    async align(latest, manual, primed) {
      assert.equal(phase, 'quote');
      let start = elapsed();
      const previous = await latest();
      if (primed && previous.number !== primed.number) {
        assert.ok(BigInt(previous.number) > BigInt(primed.number), 'ADMISSION_ROLLBACK');
        return false; // Synchronize the gap; never budget two slots as one.
      }
      if (primed) assert.equal(previous.hash, primed.hash, 'ADMISSION_REORG');
      if (manual) {
        head = previous;
        until = Infinity;
        return true;
      }
      for (let i = 0; i < 32; i++) {
        await sleep(500);
        const at = elapsed(), next = await latest();
        if (next.number !== previous.number) {
          assert.ok(BigInt(next.number) === BigInt(previous.number) + 1n && next.parentHash === previous.hash,
            'ADMISSION_HEAD_CHANGED');
          // Last unchanged request minus the fixture's maximum publication
          // lag. Scheduling hint only; canonical close remains mandatory.
          until = start + 12000 - 2000;
          head = next;
          return true;
        }
        assert.equal(next.hash, previous.hash, 'ADMISSION_HEAD_CHANGED');
        start = at;
      }
      assert.fail('RPC_SLOW');
    },
    // Drain the slot accumulated during quota refill before starting q.
    // This does not clear debt, repair failed reads or discard a quote.
    async synchronize(prime) {
      assert.equal(phase, 'quote', 'NO_FRESH_QUOTE');
      phase = 'sync';
      try { return await prime(); } finally { phase = 'quote'; }
    },
    // Reserve one dense slot (660), the actual state read set observed
    // during review, the complete signed guard and dispatch.
    // Retries cannot reach a wallet, change terms, issue a claim or renew q.
    async admit({ prime, latest, observe, check, manual, funding, retry, observationCU = 700 }) {
      assert.equal(phase, 'quote', 'NO_FRESH_QUOTE');
      assert.ok(Number.isInteger(observationCU) && observationCU > 0 && observationCU <= 700, 'OBSERVATION_COST');
      const reserve = 660 + observationCU + (funding ? 490 : 370) + sendCU;
      for (let attempt = 0; attempt < 4; attempt++) {
        check();
        if (attempt) retry();
        // Do not spend an unreserved dense read in the critical path.
        // Pre-sign resynchronization can queue, but the original q keeps running.
        const primed = await this.synchronize(prime);
        check();
        // A dense catch-up can leave less than one poll of credit. Alignment
        // is still unsigned synchronization: debit each poll, including waits
        // in the original q and runway. Never queue observation/guard/send.
        if (!await this.align(() => this.synchronize(latest), manual, primed)) continue;
        check();
        if (pace.available(elapsed()) < reserve) continue;
        try {
          const frame = await observe(head);
          if (frame.tip.number !== head.number) {
            assert.ok(BigInt(frame.tip.number) > BigInt(head.number), 'ADMISSION_ROLLBACK');
            continue;
          }
          assert.equal(frame.tip.hash, head.hash, 'ADMISSION_REORG');
          if (elapsed() + 5000 >= until) continue;
          this.beforeSign(frame.tip, funding);
          return frame;
        } catch (error) {
          if (error.code !== 'CHECKPOINT_HEAD_CHANGED') throw error;
        }
      }
      throw new Error('ADMISSION_EXHAUSTED');
    },
    beforeSign(tip, funding) {
      assert.equal(phase, 'quote', 'NO_FRESH_QUOTE');
      assert.equal(pending, 0, 'ADMISSION_BUSY');
      assert.equal(typeof funding, 'boolean');
      runway(tip, 5000);
      assert.ok(pace.available(elapsed()) >= (funding ? 490 : 370) + sendCU, 'UNSIGNED_QUOTA');
      phase = 'signed';
    },
    afterPersistence(tip) {
      assert.equal(phase, 'signed', 'NO_SIGNED_TAIL');
      runway(tip, 5000);
    },
    beforeSend(tip) {
      assert.equal(phase, 'signed', 'NO_SIGNED_TAIL');
      assert.equal(pending, 0, 'ADMISSION_BUSY');
      runway(tip, 1);
      const at = elapsed();
      assert.ok(pace.available(at) >= sendCU, 'SIGNED_QUOTA');
      debit(at, sendCU);
      phase = 'idle';
    },
    resetUnsigned() {
      assert.ok(phase !== 'signed', 'NOT_UNSIGNED');
      assert.equal(pending, 0, 'ADMISSION_BUSY');
      phase = 'idle'; // Discard a quote, never the account's charges.
    }
  };
}
