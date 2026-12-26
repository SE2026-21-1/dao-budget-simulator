// Offline r2 only. The supplied operation must be read-only: never wrap
// approval, persistence, capability entry, signing or submission in a retry.
import { isHexString, toQuantity } from 'ethers';
import { CaseError, quantity } from './sc10_case_profile.mjs';

const requireProof = (ok, code) => { if (!ok) throw new CaseError(code); };
const transient = error => ['ETIMEDOUT', 'READ_ONLY_RPC_TIMEOUT', 'UND_ERR_CONNECT_TIMEOUT'].includes(error?.code)
  || error?.name === 'TimeoutError' || error?.status === 429;

export function observationGate(rpc, clock, order, journal, read, quoteStart = () => undefined) {
  let last;
  async function header(tag, transport) {
    const block = await transport('eth_getBlockByNumber', [tag, false]);
    requireProof(isHexString(block?.hash, 32) && (tag === 'latest' || block.number === tag), 'OBSERVATION_HEADER');
    return { hash: block.hash, height: quantity(block.number), parent: block.parentHash };
  }
  async function extend(from, to, transport) {
    requireProof(to.height >= from.height && to.height - from.height <= 16n, 'OBSERVATION_HISTORY_GAP');
    let child = to;
    while (child.height > from.height) {
      const parent = await header(toQuantity(child.height - 1n), transport);
      requireProof(parent.hash === child.parent, 'OBSERVATION_REORG');
      child = parent;
    }
    requireProof(child.hash === from.hash, 'OBSERVATION_REORG');
  }
  return async phase => {
    const approval = phase && journal.permits.at(-1);
    const close = Math.min(Date.parse(order.expiresAt), approval?.expiresAt ?? Infinity);
    const floor = phase ? order.review[`${phase}Ms`] : 0;
    const start = performance.now();
    const remaining = () => {
      const now = clock();
      const deadline = Math.min(close, (quoteStart() ?? Infinity) + order.review.quoteMs);
      requireProof(now < deadline, 'PERMIT_EXPIRED_OR_FUTURE');
      requireProof(deadline - now >= floor, 'INSUFFICIENT_OPERATOR_MARGIN');
      const budget = order.review.quoteMs - (performance.now() - start);
      requireProof(budget > 0, 'OBSERVATION_BUDGET_EXHAUSTED');
      return Math.min(budget, deadline - now - floor);
    };
    const transport = async (...args) => {
      const budget = remaining();
      let timer;
      try {
        return await Promise.race([rpc(...args), new Promise((_, reject) => {
          timer = setTimeout(() => reject(new CaseError('OBSERVATION_BUDGET_EXHAUSTED')), Math.ceil(budget));
        })]);
      } finally { clearTimeout(timer); }
    };
    for (let retry = 0; retry <= 2; retry++) {
      remaining();
      try {
        const head = await header('latest', transport);
        if (last) await extend(last, head, transport);
        last = head;
        let result, changed = false;
        try { result = await read(transport); }
        catch (error) {
          if ((error.code !== 'CHECKPOINT_HEAD_CHANGED' && error.message !== 'CHECKPOINT_HEAD_CHANGED')) throw error;
          changed = true;
        }
        const end = await header('latest', transport);
        await extend(head, end, transport);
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
