// Offline r2 only. The supplied operation must be read-only: never wrap
// approval, persistence, capability entry, signing or submission in a retry.
import { isHexString, toQuantity } from 'ethers';
import { CaseError, quantity } from './sc10_case_profile.mjs';

const requireProof = (ok, code) => { if (!ok) throw new CaseError(code); };
const transient = error => ['ETIMEDOUT', 'READ_ONLY_RPC_TIMEOUT', 'UND_ERR_CONNECT_TIMEOUT'].includes(error?.code)
  || error?.name === 'TimeoutError' || error?.status === 429;

export function observationGate(rpc, clock, order, journal, read) {
  let last;
  async function header(tag) {
    const block = await rpc('eth_getBlockByNumber', [tag, false]);
    requireProof(isHexString(block?.hash, 32) && (tag === 'latest' || block.number === tag), 'OBSERVATION_HEADER');
    return { hash: block.hash, height: quantity(block.number), parent: block.parentHash };
  }
  async function extend(from, to) {
    requireProof(to.height >= from.height && to.height - from.height <= 16n, 'OBSERVATION_HISTORY_GAP');
    let child = to;
    while (child.height > from.height) {
      const parent = await header(toQuantity(child.height - 1n));
      requireProof(parent.hash === child.parent, 'OBSERVATION_REORG');
      child = parent;
    }
    requireProof(child.hash === from.hash, 'OBSERVATION_REORG');
  }
  return async phase => {
    const approval = phase && journal.permits.at(-1);
    const deadline = Math.min(Date.parse(order.expiresAt), approval?.expiresAt ?? Infinity);
    const floor = phase ? order.review[`${phase}Ms`] : 0;
    const start = performance.now();
    const remaining = () => {
      const now = clock();
      requireProof(now < deadline, 'PERMIT_EXPIRED_OR_FUTURE');
      requireProof(deadline - now >= floor, 'INSUFFICIENT_OPERATOR_MARGIN');
      requireProof(performance.now() - start < order.review.quoteMs, 'OBSERVATION_BUDGET_EXHAUSTED');
    };
    for (let retry = 0; retry <= 2; retry++) {
      remaining();
      try {
        const head = await header('latest');
        if (last) await extend(last, head);
        last = head;
        let result, changed = false;
        try { result = await read(); }
        catch (error) {
          if ((error.code !== 'CHECKPOINT_HEAD_CHANGED' && error.message !== 'CHECKPOINT_HEAD_CHANGED')) throw error;
          changed = true;
        }
        const end = await header('latest');
        await extend(head, end);
        remaining();
        if (end.height === head.height) {
          requireProof(!changed, 'OBSERVATION_INCONSISTENT');
          return result;
        }
        last = end;
      } catch (error) {
        if (!transient(error) && !(error.code === 'BOOTSTRAP_AUDIT_BLOCKED' && transient(error.cause ?? {}))) throw error;
      }
    }
    throw new CaseError('OBSERVATION_BUDGET_EXHAUSTED');
  };
}
