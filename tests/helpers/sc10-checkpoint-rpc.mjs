// Inactive, address-free except for the public EIP-4788 control. Supply one
// authorized HTTPS endpoint by private pipe, never argv, dotenv or a report.
import { isDeepStrictEqual } from 'node:util';
import { setTimeout as delay } from 'node:timers/promises';
import { isHexString, toQuantity } from 'ethers';
import { SEPOLIA } from '../../scripts/governance_sepolia.mjs';
import { beaconRoots } from '../../scripts/sc10_code_frame.mjs';
import { quantity } from '../../scripts/sc10_case_profile.mjs';
import { checkHistory, checkReceipt } from './sc10-r2-probe.mjs';
import { compareLogPages } from './sc10-log-pages.mjs';

// Independent TV1/TV4 observation: #20 issuecomment-7883578384. Not a
// substitute for genesis or permission to route any case through this host.
const checkpoint = '0xbcd3b0';
const checkpointHash = '0xb063369363a8d7fd7f6573ef0cce570b725febc3db8e698084542953860a826d';
const numberCall = { data: '0x4360005260206000f3' };
const block = (tag, full = false) => ['eth_getBlockByNumber', [tag, full]];
const byHash = hash => ['eth_getBlockByHash', [hash, false]];
const valid = ok => { if (!ok) throw new Error('Invalid sample'); };
class Stop extends Error {}

// The sample is transaction zero, so both paths start at block log index zero.
function receiptLogs(row, next) {
  valid(Array.isArray(row.logs) && (row.status === '0x1' || (row.status === '0x0' && !row.logs.length)));
  for (const log of row.logs) {
    valid(log.removed === false && log.blockNumber === row.blockNumber && log.blockHash === row.blockHash &&
      log.transactionHash === row.transactionHash && log.transactionIndex === row.transactionIndex &&
      log.logIndex === toQuantity(next++) && isHexString(log.address, 20) && isHexString(log.data, true) &&
      Array.isArray(log.topics) && log.topics.length <= 4 && log.topics.every(topic => isHexString(topic, 32)));
  }
  return next;
}

export async function inspectRoute(endpoint, { post = fetch, pause = delay, paged = false } = {}) {
  const url = new URL(endpoint);
  valid(url.protocol === 'https:' && !url.username && !url.password && !url.hash);
  const checks = {}, metrics = paged ? { methods: {} } : {};
  let calls = 0, posts = 0, maxMs = 0, stage;
  async function request(...reads) {
    if (calls + reads.length > 50) throw new Stop('CALL_LIMIT');
    if (posts) await pause(500);
    const batch = reads.map(([method, params = []]) => ({ jsonrpc: '2.0', method, params, id: ++calls }));
    const single = batch.length === 1;
    if (paged) for (const { method } of batch) metrics.methods[method] = (metrics.methods[method] ?? 0) + 1;
    const start = performance.now();
    const signal = AbortSignal.timeout(10000);
    let payload;
    posts++;
    try {
      const response = await post(url, { method: 'POST', redirect: 'error', signal,
        headers: { 'content-type': 'application/json' }, body: JSON.stringify(single ? batch[0] : batch) });
      if (!response.ok) {
        metrics.httpStatus = response.status;
        if (paged && stage === 'logs16' && response.status === 400) {
          // This is the final request. Never retry it or turn an HTTP failure into a capability.
          const parts = [];
          let bytes = 0;
          for await (const chunk of response.body) {
            bytes += chunk.length;
            if (bytes > 16384) break;
            parts.push(chunk);
          }
          if (bytes <= 16384) {
            let error;
            try { error = JSON.parse(Buffer.concat(parts).toString('utf8'))?.error; }
            catch { /* Non-JSON rejection: the status alone does not prove a range limit. */ }
            if (Number.isSafeInteger(error?.code) && Math.abs(error.code) < 100000) metrics.rpcCode = error.code;
            metrics.rangeLimitHint = typeof error?.message === 'string' &&
              /(?:\b10[- ]blocks?\b|\bblock range\b|\bblocks? (?:range )?limit\b)/i.test(error.message);
          }
        }
        throw new Stop(response.status === 429 ? 'RATE_LIMIT' : 'HTTP_FAILURE');
      }
      const chunks = [];
      let size = 0;
      for await (const chunk of response.body) {
        size += chunk.length;
        if (size > 8 * 1024 * 1024) throw new Stop('RESPONSE_LIMIT');
        chunks.push(chunk);
      }
      payload = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    } catch (error) {
      if (error instanceof Stop) throw error;
      throw new Stop(signal.aborted || error.name === 'TimeoutError' ? 'TIMEOUT' : 'TRANSPORT_OR_JSON');
    } finally { maxMs = Math.max(maxMs, Math.ceil(performance.now() - start)); }
    const rows = single ? [payload] : payload;
    if ([].concat(payload).some(row => [429, -32005, -32016].includes(row?.error?.code))) throw new Stop('RATE_LIMIT');
    valid(Array.isArray(rows) && rows.length === batch.length);
    const results = new Map();
    for (const row of rows) {
      valid(row?.jsonrpc === '2.0' && !results.has(row.id) && !Object.hasOwn(row, 'error') && row.result != null);
      results.set(row.id, row.result);
    }
    const values = batch.map(({ id }) => { valid(results.has(id)); return results.get(id); });
    return single ? values[0] : values;
  }
  async function check(name, inspect, required = false) {
    stage = name;
    try {
      const result = await inspect();
      checks[name] = 'OBSERVED';
      return result;
    } catch (error) {
      checks[name] = 'UNPROVEN';
      if (error instanceof Stop) throw error;
      if (required) throw new Stop('IDENTITY_OR_ANCHOR');
    }
  }
  let stop;
  try {
    await check('chain', async () => valid(await request(['eth_chainId']) === toQuantity(SEPOLIA.chainId)), true);
    await check('checkpoint', async () => {
      const h = await request(block(checkpoint));
      valid(h.number === checkpoint && h.hash === checkpointHash);
    }, true);
    for (const [name, read] of [['genesisNumber', block('0x0')], ['genesisHash', byHash(SEPOLIA.genesisHash)]]) {
      await check(name, async () => {
        const h = await request(read);
        if (h.number !== '0x0' || h.hash !== SEPOLIA.genesisHash) throw new Stop('WRONG_GENESIS');
      });
    }
    const tip = await check('latest', async () => {
      const h = await request(block('latest'));
      valid(quantity(h.number) > quantity(checkpoint) && isHexString(h.hash, 32) && Array.isArray(h.transactions));
      metrics.height = Number(quantity(h.number));
      metrics.blockGasLimit = Number(quantity(h.gasLimit));
      metrics.baseFeeWei = quantity(h.baseFeePerGas).toString();
      valid(Number.isSafeInteger(metrics.height) && Number.isSafeInteger(metrics.blockGasLimit));
      return h;
    }, true);
    const height = metrics.height - 2, tag = toQuantity(height);
    await check('pendingChild', async () => {
      const p = await request(block('pending', true));
      valid(p.number === toQuantity(height + 3) && p.parentHash === tip.hash && Array.isArray(p.withdrawals) &&
        Array.isArray(p.transactions) && p.transactions.length && p.transactions.every(t => isHexString(t?.hash, 32)));
      valid(await request(['eth_call', [numberCall, 'pending']]) === '0x' + BigInt(p.number).toString(16).padStart(64, '0'));
      valid((await request(block('latest'))).hash === tip.hash);
    });
    await check('finalized', async () => {
      const f = await request(block('finalized'));
      valid(quantity(f.number) >= quantity(checkpoint) && quantity(f.number) <= BigInt(height) && isHexString(f.hash, 32));
      valid((await request(block(f.number))).hash === f.hash);
      metrics.finalizedHeight = Number(quantity(f.number));
      metrics.finalizedHash = f.hash;
    });
    const anchor = await check('ancestry', async () => {
      const h = await request(block(tag));
      valid(isHexString(h.hash, 32) && Array.isArray(h.transactions) && h.transactions.every(t => isHexString(t, 32)));
      checkHistory([h, await request(block(toQuantity(height + 1))), tip], height, h.hash, tip.hash);
      const same = await request(byHash(h.hash));
      valid(same.number === tag && same.hash === h.hash && same.parentHash === h.parentHash);
      return h;
    }, true);
    metrics.sampleTransactions = anchor.transactions.length;
    metrics.receiptWavesAtFour = Math.ceil(anchor.transactions.length / 4);
    // Model only: sustain one similar block per 12s slot, before any
    // revalidation, unrelated calls, retries, quotas or protocol overhead.
    metrics.minimumReceiptReadsPerSecond = anchor.transactions.length / 12;
    await check('batch', async () => {
      const [chain, head, gas] = await request(['eth_chainId'], ['eth_blockNumber'], ['eth_gasPrice']);
      valid(chain === toQuantity(SEPOLIA.chainId) && quantity(head) >= BigInt(metrics.height));
      metrics.gasPriceWei = quantity(gas).toString();
    });
    for (const target of ['latest', 'pending']) await check(`${target}State`, async () => {
      const [code, balance, nonce] = await request(['eth_getCode', [beaconRoots, target]],
        ['eth_getBalance', [beaconRoots, target]], ['eth_getTransactionCount', [beaconRoots, target]]);
      valid(isHexString(code, true) && code !== '0x');
      quantity(balance);
      quantity(nonce);
    });
    let historicalCode;
    for (const [name, target] of [['historical', checkpoint], ['confirmed', tag]]) await check(name, async () => {
      const code = await request(['eth_getCode', [beaconRoots, target]]);
      valid(isHexString(code, true) && code !== '0x');
      if (target === checkpoint) historicalCode = code;
      valid(await request(['eth_call', [numberCall, target]]) === '0x' + BigInt(target).toString(16).padStart(64, '0'));
      quantity(await request(['eth_getBalance', [beaconRoots, target]]));
      quantity(await request(['eth_getTransactionCount', [beaconRoots, target]]));
      valid(isHexString(await request(['eth_getStorageAt', [beaconRoots, '0x0', target]]), 32));
    });
    await check('estimate', async () => valid(quantity(await request(['eth_estimateGas', [numberCall, 'pending']])) > 0n));
    await check('declaredGas', async () => {
      valid(metrics.blockGasLimit >= 35325107);
      const word = await request(['eth_call', [{ ...numberCall, gas: toQuantity(35325107) }, tag]]);
      valid(word === '0x' + BigInt(height).toString(16).padStart(64, '0'));
    });
    const tx = anchor.transactions[0];
    const receipt = await check('receipt', async () => {
      valid(tx);
      const first = await request(['eth_getTransactionReceipt', [tx]]);
      checkReceipt(anchor, first, await request(['eth_getTransactionReceipt', [tx]]));
      receiptLogs(first, 0);
      const body = await request(['eth_getTransactionByHash', [tx]]);
      valid(body.hash === tx && body.blockHash === anchor.hash && body.transactionIndex === '0x0');
      return first;
    });
    await check('blockReceipts', async () => {
      valid(receipt);
      const rows = await request(['eth_getBlockReceipts', [tag]]);
      valid(Array.isArray(rows) && rows.length === anchor.transactions.length && isDeepStrictEqual(rows[0], receipt));
      let next = 0;
      for (const [i, row] of rows.entries()) {
        valid(row.blockHash === anchor.hash && row.blockNumber === tag && row.transactionIndex === toQuantity(i) &&
          row.transactionHash === anchor.transactions[i]);
        next = receiptLogs(row, next);
      }
    });
    async function logs(from, to) {
      const rows = await request(['eth_getLogs', [{ address: beaconRoots, fromBlock: toQuantity(from), toBlock: toQuantity(to) }]]);
      // The EIP-4788 system contract emits no events. This is only a range probe.
      valid(Array.isArray(rows) && rows.length === 0);
    }
    // Opt-in: test the bounded path first, not a fallback after an HTTP failure.
    const wide = () => check('logs16', () => logs(height - 15, height));
    if (!paged) await wide();
    const low = toQuantity(height - 15);
    const lower = paged && await check('pageAnchor', async () => {
      const h = await request(block(low));
      valid(h.number === low && isHexString(h.hash, 32));
      return h;
    }, true);
    await check('logsPaged', async () => {
      // No events are expected for this public control. Empty pages are NOT a completeness proof.
      await compareLogPages(filter => request(['eth_getLogs', [filter]]),
        { address: beaconRoots, fromBlock: low, toBlock: tag }, []);
    }, paged);
    async function recheck(h) {
      const current = await request(block(h.number));
      valid(current.number === h.number && current.hash === h.hash);
    }
    await check('canonicalClose', async () => {
      if (paged) await recheck(lower);
      await recheck(anchor);
      await recheck(tip);
    }, true);
    // BE06 needs canonical hash selectors, not just historical heights.
    // Keep this separate so an unsupported selector cannot mask Direct evidence.
    await check('canonicalState', async () => {
      const selector = { blockHash: checkpointHash, requireCanonical: true };
      const code = await request(['eth_getCode', [beaconRoots, selector]]);
      valid(code === historicalCode);
      const word = await request(['eth_call', [numberCall, selector]]);
      valid(word === '0x' + BigInt(checkpoint).toString(16).padStart(64, '0'));
    });
    // A selector can be unsupported, but the numbered checkpoint must still
    // match the pin. Close even when the optional selector returned an error.
    try {
      await recheck({ number: checkpoint, hash: checkpointHash });
    } catch (error) {
      checks.canonicalState = 'UNPROVEN';
      if (error instanceof Stop) throw error;
      throw new Stop('IDENTITY_OR_ANCHOR');
    }
    if (paged) await wide();
  } catch (error) {
    if (!(error instanceof Stop)) throw error;
    stop = { stage, reason: error.message };
  }
  return { status: stop || Object.values(checks).includes('UNPROVEN') ? 'INCOMPLETE' : 'SAMPLE_ONLY_NOT_AUTHORIZED',
    stop, checks, metrics: { ...metrics, posts, calls, maxMs } };
}

if (import.meta.main) {
  try {
    const paged = process.argv[2] === '--paged-stdin';
    valid(process.argv.length === 3 && (paged || process.argv[2] === '--stdin') && !process.stdin.isTTY);
    let input = '';
    for await (const chunk of process.stdin.setEncoding('utf8')) {
      input += chunk;
      valid(input.length <= 4096);
    }
    valid(!/\s/.test(input.trim()));
    const report = await inspectRoute(input.trim(), { paged });
    console.log(JSON.stringify(report, null, 2));
    if (report.status === 'INCOMPLETE') process.exitCode = 1;
  } catch {
    console.error('RPC_PROBE_REFUSED');
    process.exitCode = 1;
  }
}
