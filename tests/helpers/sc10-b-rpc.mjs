import { setTimeout as delay } from 'node:timers/promises';

// The metered transport charges every attempt. No retry on a mutable
// observation, validation error, signing boundary or submission.
export async function numberedRead(transport, method, params, wait = delay) {
  if (method !== 'eth_getBlockByNumber' || !/^0x[0-9a-f]+$/.test(params[0])) return transport(method, params);
  for (let attempt = 0; ; attempt++) {
    try { return await transport(method, params); }
    catch (error) {
      if (attempt === 2 || !(error.status === 429 || error.code === 'ETIMEDOUT')) throw error;
      await wait(100 * 2 ** attempt);
    }
  }
}

export function profileTrace(trace) {
  const byMethod = {}, byPhase = {}, byScope = {}, byStage = {};
  for (const { id, stage, method, cu, scope } of trace) if (method) {
    const phase = id.startsWith('D') ? 'demo' : id.startsWith('F') ? 'funding' : Number(id.slice(1)) <= 5 ? 'creation' : 'bootstrap';
    for (const [group, key] of [[byMethod, method], [byPhase, phase], [byScope, scope], [byStage, stage]]) {
      const row = group[key] ??= { calls: 0, cu: 0 };
      row.calls++;
      row.cu += cu;
    }
  }
  return { byMethod, byStage, byPhase, byScope };
}
