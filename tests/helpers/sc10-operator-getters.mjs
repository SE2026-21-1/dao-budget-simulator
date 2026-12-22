// Owned Anvil only. Like codeFrame, eth_call executes initcode without
// deploying it. Only the pinned, caller-independent getters selected by
// createState.before are routed here. No arbitrary transaction execution.
import assert from 'node:assert/strict';
import { isHexString, toBeHex } from 'ethers';

const push = n => `61${toBeHex(n, 2).slice(2)}`;
const output = 128, stride = 64 + output;

// Reserve 0..95 for the largest input (hasRole). Return NUMBER and parent
// hash followed by success, RETURNDATASIZE and a bounded buffer per call.
function frame(calls) {
  let data = '0x436060526001430340608052';
  for (const [i, { to, data: input }] of calls.entries()) {
    assert.ok(isHexString(to, 20) && isHexString(input, true) && [10, 74, 138].includes(input.length));
    const bytes = input.slice(2), offset = 160 + i * stride;
    for (let j = 0; j < bytes.length; j += 64)
      data += `7f${bytes.slice(j, j + 64).padEnd(64, '0')}${push(j / 2)}52`;
    data += `${push(output)}${push(offset + 64)}${push(bytes.length / 2)}600073${to.slice(2)}5afa`;
    data += `${push(offset)}523d${push(offset + 32)}52`;
  }
  return { data: `${data}${push(64 + stride * calls.length)}6060f3` };
}

export function unpackGetters(value, count, tip, tag) {
  assert.ok(isHexString(value, 64 + stride * count), 'GETTER_FRAME_LENGTH');
  const word = offset => value.slice(2 + 2 * offset, 66 + 2 * offset);
  const pending = tag === 'pending';
  assert.equal(BigInt(`0x${word(0)}`), BigInt(tip.number) + (pending ? 1n : 0n), 'GETTER_HEIGHT');
  assert.equal(`0x${word(32)}`, pending ? tip.hash : tip.parentHash, 'GETTER_PARENT');
  return Array.from({ length: count }, (_, i) => {
    const start = 64 + stride * i;
    assert.equal(BigInt(`0x${word(start)}`), 1n, 'GETTER_REVERT');
    const size = Number(BigInt(`0x${word(start + 32)}`));
    assert.ok(size > 0 && size <= output, 'GETTER_RETURN_SIZE');
    const offset = 2 + 2 * (start + 64);
    return `0x${value.slice(offset, offset + size * 2)}`;
  });
}

export function scopedState(state) {
  return { ...state, before(rpc, b, tag, hashes, tip) {
    const calls = [], results = Promise.withResolvers();
    function scoped(method, params) {
      if (method !== 'eth_call') return rpc(method, params);
      assert.equal(params[1], tag);
      const i = calls.push(params[0]) - 1;
      if (!i) queueMicrotask(async () => {
        try {
          Object.freeze(calls);
          const response = await rpc('eth_call', [frame(calls), tag]);
          results.resolve(unpackGetters(response, calls.length, tip, tag));
        } catch (error) { results.reject(error); }
      });
      return results.promise.then(values => values[i]);
    }
    return state.before(scoped, b, tag, hashes);
  } };
}
