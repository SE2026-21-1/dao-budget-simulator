import assert from 'node:assert/strict';
import { isHexString, keccak256, toBeHex, ZeroHash } from 'ethers';

// EIP-4788 is the nonempty control. A single execution binds every word to
// NUMBER. This tests eth_call, never the routing of eth_getCode(pending).
export const beaconRoots = '0x000f3df6d732807ef1319fb7b8bb8522d0beac02';
export function codeFrame(addresses) {
  assert.ok(addresses.length === 14 && addresses.every(address => isHexString(address, 20)));
  let data = '0x43600052'; // mstore(0, number())
  for (const [i, address] of [beaconRoots, ...addresses].entries()) {
    data += `73${address.slice(2)}3f61${toBeHex(32 * (i + 1), 2).slice(2)}52`;
  }
  return { data: `${data}6102006000f3` };
}

const empty = keccak256('0x');
export function checkCodeFrame(result, height, control, expectedHashes) {
  if (!isHexString(result, 512) || !isHexString(control, true) || control === '0x') return 'MISSING';
  const word = i => `0x${result.slice(2 + 64 * i, 66 + 64 * i).toLowerCase()}`;
  if (BigInt(word(0)) !== BigInt(height) || word(1) !== keccak256(control)) return 'INCONSISTENT';
  const baseline = expectedHashes === undefined;
  if (!baseline && (!Array.isArray(expectedHashes) || expectedHashes.length !== 14)) return 'MISSING';
  for (let i = 0; i < 14; i++) {
    const actual = word(i + 2), expected = baseline ? null : expectedHashes[i];
    if (expected === null) {
      // EIP-1052 distinguishes nonexistent accounts from accounts with empty code.
      if (actual !== ZeroHash && actual !== empty) return 'NONEMPTY';
    } else if (actual === ZeroHash || actual === empty || actual !== expected) return 'INCONSISTENT';
  }
  return baseline ? 'EMPTY' : 'MATCH';
}
