// Inactive, exclusive-account rehearsal. This is a quota gate, not authority.
// Use one handle through all reviews, audits and reconciliations. A new process
// must own the same scratch directory and the previous dispatcher must be gone.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { outputNew } from '../../scripts/sc10_case_cli.mjs';
import { accountPacer } from './sc10-e-admission.mjs';

// Same read-only vocabulary and throughput charges as academic-transport.
// The meter pays for the whole first wave; only an extra attempt pays here.
const costs = { eth_chainId: 5, eth_blockNumber: 10, eth_getBlockByNumber: 20, eth_getBalance: 20,
  eth_getTransactionCount: 20, eth_getCode: 20, eth_getTransactionByHash: 20,
  eth_getBlockReceipts: 500, eth_getTransactionReceipt: 20, eth_call: 26, eth_gasPrice: 20, eth_estimateGas: 20, eth_getLogs: 60 };
const capacity = 3000, rate = 0.24, windowMs = 10000, sendCU = 50;

export async function operatorAdmission({ now = () => performance.now(), sleep = delay, directory }) {
  const pace = accountPacer();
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
        assert.equal(phase, 'idle', 'FRESH_QUOTA');
        await sleep(Math.ceil(due - at));
      }
    } finally { pending--; }
  }
  return {
    wave,
    async read(read, method, params) {
      assert.ok(Object.hasOwn(costs, method), 'READ_ONLY');
      assert.notEqual(phase, 'opening', 'QUOTE_OPENING');
      pending++;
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
          }
        }
      } finally { pending--; }
    },
    async beforeQuote() {
      assert.equal(phase, 'idle', 'ACTIVE_QUOTE');
      assert.equal(pending, 0, 'ADMISSION_BUSY');
      phase = 'opening';
      // The last rolling debit must expire AND sustained credit must recover.
      // No slot, RTT, future review length or future RPC results enter here.
      const clear = Math.max(elapsed(), last + windowMs);
      const full = clear + (capacity - pace.available(clear)) / rate;
      for (let at = elapsed(); pace.available(at) < capacity; at = elapsed())
        await sleep(Math.max(1, Math.ceil(full - at)));
      head = undefined;
      phase = 'quote';
    },
    // After refill, inside q. Never infer delivery from a timestamp. A manual
    // Anvil head is fixed; moving fixtures must actually observe a transition.
    async align(latest, manual) {
      assert.equal(phase, 'quote');
      let start = elapsed();
      const previous = await latest();
      if (manual) {
        head = previous;
        until = Infinity;
        return;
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
          return;
        }
        assert.equal(next.hash, previous.hash, 'ADMISSION_HEAD_CHANGED');
        start = at;
      }
      assert.fail('RPC_SLOW');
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
