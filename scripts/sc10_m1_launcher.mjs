import { Agent, request } from 'node:https';
import { closeSync, fstatSync, fsyncSync, openSync, writeFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';

export function approvedRoute(value) {
  return typeof value === 'string' && /^https:\/\/eth-sepolia\.g\.alchemy\.com\/v2\/[A-Za-z0-9_-]{1,128}$/.test(value);
}

async function hiddenLine(prompt) {
  const input = process.stdin;
  input.setRawMode(true);
  try {
    process.stderr.write(prompt);
    let line = '';
    for await (const chunk of input.iterator({ destroyOnReturn: false })) {
      for (const byte of chunk) {
        if (byte === 13 || byte === 10) return line;
        if (byte < 32 || byte > 126 || line.length >= 256) throw new Error('Input cancelled');
        line += String.fromCharCode(byte);
      }
    }
    throw new Error('TTY closed');
  } finally {
    input.pause();
    input.setRawMode(false);
    process.stderr.write('\n');
  }
}

// TV4 owns one agreed private working directory for this grant. Never clear
// this fence on error, restart or success. A crash leaves debt unknown.
export function claimRun() {
  const dir = openSync('.', 'r');
  try {
    const stat = fstatSync(dir);
    if (stat.uid !== process.getuid() || (stat.mode & 0o077)) throw new Error('Not private');
    const fd = openSync('m1.consumed', 'wx', 0o600);
    try {
      writeFileSync(fd, 'Spent; assume unresolved debt unless matched with a settled report.\n');
      fsyncSync(fd);
    } finally { closeSync(fd); }
    fsyncSync(dir);
  } finally { closeSync(dir); }
}

// One TLS agent, one socket at a time. Native https.request does not retry a
// stale keep-alive connection, follow redirects or decompress response bodies.
function transport(route, agent, cancellation) {
  return (packet, signal) => new Promise((resolve, reject) => {
    const body = JSON.stringify(packet);
    const req = request(route, { agent, method: 'POST', rejectUnauthorized: true,
      signal: AbortSignal.any([signal, cancellation]), headers: {
        'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body), 'Accept-Encoding': 'identity'
      } }, response => {
      const status = response.statusCode;
      if (status !== 200) {
        resolve({ status });
        response.destroy();
        return;
      }
      const chunks = [];
      let size = 0;
      response.on('error', reject);
      response.on('data', chunk => {
        size += chunk.length;
        if (size > 4 * 1024 * 1024) {
          reject(new Error('Response too large'));
          response.destroy();
        } else chunks.push(chunk);
      });
      response.on('end', () => {
        if (!response.complete) reject(new Error('Incomplete response'));
        else resolve({ status, body: Buffer.concat(chunks, size) });
      });
    });
    req.on('error', reject);
    req.end(body);
  });
}

// A local interlock, not a grant issuer. Approvals and account exclusivity
// must be independently checked by TV4 before invoking the approved command.
export async function launch({ inactiveReport, probe, waitForSlot }) {
  if (process.argv.length !== 3 || process.argv[2] !== '--tv4-m1-v2-once') return inactiveReport();
  if (process.platform !== 'linux' || process.versions.node !== '24.15.0' || process.execArgv.length ||
      Object.keys(process.env).some(key => !['TERM', 'LANG', 'PATH'].includes(key))) return inactiveReport('UNSAFE_RUNTIME');
  if (!process.stdin.isTTY || !process.stderr.isTTY) return inactiveReport('TTY_REQUIRED');
  const ack = await hiddenLine('Only after fresh TV1+TV2 M1 v2 approvals, exclusive drained account and zero debt. Type M1 V2 VERIFIED ONCE: ');
  if (ack !== 'M1 V2 VERIFIED ONCE') return inactiveReport('NOT_CONFIRMED');
  const route = await hiddenLine('Approved Sepolia HTTPS route (hidden): ');
  if (!approvedRoute(route)) return inactiveReport('ROUTE_POLICY');
  try { claimRun(); }
  catch { return { ...inactiveReport('CLAIM_UNAVAILABLE'), status: 'UNKNOWN_DEBT', unknownDebt: true }; }
  const agent = new Agent({ keepAlive: true, maxSockets: 1, maxTotalSockets: 1, maxCachedSessions: 0 });
  const cancel = new AbortController();
  const stop = () => cancel.abort();
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
  try {
    process.stderr.write('Claimed. Quarantine then slot alignment; Ctrl-C on competing activity. No repeat.\n');
    await sleep(12500, undefined, { signal: cancel.signal });
    const at = Date.now(), delay = waitForSlot(at);
    await sleep(delay, undefined, { signal: cancel.signal });
    if (Math.abs(Date.now() - at - delay) > 100) return inactiveReport('MISSED_START');
    return await probe({ isolated: () => !cancel.signal.aborted, post: transport(route, agent, cancel.signal) });
  } catch {
    return { ...inactiveReport('CLAIMED_INTERRUPTION'), status: 'UNKNOWN_DEBT', unknownDebt: true };
  } finally {
    agent.destroy();
    process.off('SIGINT', stop);
    process.off('SIGTERM', stop);
  }
}
