// No capability path: only the two quote methods need the broader transport.
import { mkdtemp, rm } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { executionRpc, outputNew, readonlyRpc } from './sc10_case_cli.mjs';
import { prepareTimingObservation } from './sc10_case_execution.mjs';
import { CaseError, ENDPOINT } from './sc10_case_profile.mjs';

export function timingRpc(samples, read = readonlyRpc(), quote = executionRpc()) {
  return async (method, params) => {
    if (method !== 'eth_gasPrice' && method !== 'eth_estimateGas') return read(method, params);
    const start = performance.now();
    const result = await quote(method, params);
    samples.push({ method, elapsedMs: performance.now() - start });
    return result;
  };
}

export function timingMargin(order, quotedAt, now, phase, signGateMs = 0) {
  const remaining = Math.min(Date.parse(order.expiresAt), quotedAt + order.review.quoteMs) - now;
  if (!(remaining > 0)) throw new CaseError('PERMIT_EXPIRED_OR_FUTURE');
  if (remaining < order.review[`${phase}Ms`] || (phase === 'sign' && remaining < 2 * signGateMs + order.review.dispatchMs))
    throw new CaseError('INSUFFICIENT_OPERATOR_MARGIN');
  return remaining;
}

export async function measureDirectTiming(options, simulatedMs) {
  if (!/^(0|[1-9]\d*)$/.test(simulatedMs) || Number(simulatedMs) > 2147483647)
    throw new CaseError('INVALID_SIMULATED_DELAY');
  const samples = [], elapsedMs = {};
  let start;
  const { order, clock, quote, refresh } = await prepareTimingObservation({ ...options, rpc: timingRpc(samples) },
    () => { start = performance.now(); });
  const scratch = await mkdtemp('/tmp/sc10-unsigned-timing-');
  try {
    const intent = await quote();
    elapsedMs.quoteFromFee = performance.now() - start;
    const margin = (phase, cost) => timingMargin(order, intent.quotedAt, clock(), phase, cost);
    if (Number(simulatedMs) > margin('load') - order.review.loadMs) throw new CaseError('INSUFFICIENT_OPERATOR_MARGIN');
    const beforeDecision = performance.now();
    await delay(Number(simulatedMs));
    elapsedMs.simulatedApproval = performance.now() - beforeDecision;
    margin('load');
    // Only an unsigned sample. Exclusive creation, file and parent fsync; no ledger or grant.
    const beforeWrite = performance.now();
    await outputNew(`${scratch}/sample.json`, Buffer.from(JSON.stringify({ timingOnly: true, intent })));
    elapsedMs.scratchFsync = performance.now() - beforeWrite;
    for (const [label, phase] of [['preLoad', 'load'], ['preSign', 'sign'], ['postSignUnsigned', 'dispatch'], ['preDispatch', 'dispatch']]) {
      const before = clock();
      await refresh(phase);
      elapsedMs[label] = clock() - before;
      margin(phase, elapsedMs[label]);
    }
    elapsedMs.unsignedFromFee = performance.now() - start;
    return { status: 'UNSIGNED_TIMING_ONLY', endpoint: ENDPOINT, caseId: order.caseId, stage: order.stage,
      zeroBasedPrefix: order.fromPrefix, operationId: intent.operationId, inventorySha256: options.approvedAuthoritySha256,
      quotedAt: intent.quotedAt, simulatedApprovalMs: Number(simulatedMs), elapsedMs, samples,
      remainingMs: margin('dispatch'), canSign: false, canSend: false, allowanceVerified: false };
  } finally { await rm(scratch, { recursive: true, force: true }); }
}
