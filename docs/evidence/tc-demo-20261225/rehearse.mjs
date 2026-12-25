#!/usr/bin/env node
// Rehearses tc-demo.mjs against a local Anvil fork of live Sepolia: real contracts, throwaway encrypted keystores, chain time 12x.
// Real GOV is moved to the throwaway wallets by impersonation inside the fork only. Nothing here can reach Sepolia with a send.
import { spawn } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const HERE = import.meta.dirname, REPO = '/home/ptdung/solidity-projects/dao-be06-exporter-binding';
const { Interface, Wallet, encryptKeystoreJson } = createRequire(`${REPO}/package.json`)('ethers');
const OFFICIAL = '/storage/ptdung/dao-budget-simulator-evidence/deployment/official-manifest-export-08652202-20261225T174124Z/manifest.json';
const PORT = 18545, PROXY = 18546, url = `http://127.0.0.1:${PORT}`, work = mkdtempSync(join(tmpdir(), 'tc-demo-fork-'));
const sleep = ms => new Promise(done => setTimeout(done, ms));
const only = process.argv.slice(2);
let bad = 0;
const check = (label, ok, note = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${label} ${note}`); if (!ok) bad++; };
const rpc = async (method, params = []) => {
  const body = await (await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) })).json();
  if (body.error) throw new Error(`${method}: ${body.error.message}`);
  return body.result;
};

const anvil = spawn(`${process.env.HOME}/.foundry/bin/anvil`, ['--fork-url', 'https://sepolia.drpc.org', '--chain-id', '11155111', '--port', String(PORT), '--block-time', '1', '--silent'], { stdio: 'inherit' });
process.on('exit', () => { anvil.kill('SIGKILL'); rmSync(work, { recursive: true, force: true }); });
for (let i = 0; i < 60; i++) { try { await rpc('eth_chainId'); break; } catch { await sleep(500); } }
await rpc('anvil_setBlockTimestampInterval', [12]);

const manifest = JSON.parse(readFileSync(OFFICIAL)), real = { ...manifest.accounts };
const gov = new Interface(JSON.parse(readFileSync(`${REPO}/shared/abi/GovernanceToken.json`)));
const send = async tx => { const hash = await rpc('eth_sendTransaction', [tx]); for (;;) { const r = await rpc('eth_getTransactionReceipt', [hash]); if (r) { if (r.status !== '0x1') throw new Error('fork setup reverted'); return; } await sleep(200); } };
const passwords = {}, keystores = {};
for (const [who, amount, wei] of [['A', 400n, 477533161130560n], ['B', 300n, 302701065023200n], ['D', 100n, 477734511202960n], ['caller', 0n, 461834500000000n]]) {
  const wallet = Wallet.createRandom(); passwords[who] = `rehearsal ${who} 'quote" $x`;
  keystores[who] = join(work, `${who}.json`);
  writeFileSync(keystores[who], await encryptKeystoreJson({ address: wallet.address, privateKey: wallet.privateKey }, passwords[who], { scrypt: { N: 2048 } }), { mode: 0o600 });
  for (const address of [real[who], wallet.address]) { await rpc('anvil_impersonateAccount', [address]); await rpc('anvil_setBalance', [address, '0xde0b6b3a7640000']); }
  if (amount) {
    await send({ from: real[who], to: manifest.contracts.GOV.address, data: gov.encodeFunctionData('transfer', [wallet.address, amount * 10n ** 18n]) });
    await send({ from: wallet.address, to: manifest.contracts.GOV.address, data: gov.encodeFunctionData('delegate', [wallet.address]) });
  }
  await rpc('anvil_stopImpersonatingAccount', [wallet.address]);
  await rpc('anvil_setBalance', [wallet.address, `0x${wei.toString(16)}`]);
  manifest.accounts[who] = wallet.address;
}
const manifestPath = join(work, 'manifest.json'); writeFileSync(manifestPath, JSON.stringify(manifest));

// Primary provider for the runner: counts sends and can lose an answer, or lose the transaction itself.
let mode = 'ok', sends = [];
const expires = new Date(Date.now() + 5400000).toISOString(); // one fixed deadline, as in production, so a resumed run matches its journal
const proxy = http.createServer(async (request, response) => {
  let body = ''; for await (const chunk of request) body += chunk;
  const { method, params, id } = JSON.parse(body);
  if (method === 'eth_sendRawTransaction') {
    sends.push(params[0]);
    if (mode === 'drop') { mode = 'ok'; response.writeHead(502); return response.end('gateway error'); }
    if (mode === 'lose-answer') { mode = 'ok'; await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body }); response.writeHead(502); return response.end('gateway error'); }
  }
  const upstream = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body });
  response.writeHead(200, { 'content-type': 'application/json' }); response.end(await upstream.text());
}).listen(PROXY, '127.0.0.1');

const environment = extra => ({ ...process.env, TC_DEMO_TEST: '1', TC_DEMO_MANIFEST: manifestPath, TC_DEMO_RPCS: `http://127.0.0.1:${PROXY},${url}`, TC_DEMO_POLL_MS: '250', TC_DEMO_RECEIPT_MS: '20000', TC_DEMO_EXPIRES: expires, ...extra });
function invoke(args, extra = {}, watch) {
  return new Promise(done => {
    const files = Object.keys(passwords).map(who => { const path = join(work, `${who}.pw`); writeFileSync(path, passwords[who], { mode: 0o600 }); return openSync(path, 'r'); });
    const child = spawn(process.execPath, [join(HERE, 'tc-demo.mjs'), ...args], { env: environment(extra), stdio: ['ignore', 'pipe', 'pipe', ...files] });
    let out = ''; for (const stream of [child.stdout, child.stderr]) stream.on('data', chunk => { out += chunk; if (watch) watch(out, child); });
    child.on('close', code => done({ code, out }));
  });
}
async function scenario(name, body) {
  if (only.length && !only.includes(name)) return;
  const snapshot = await rpc('evm_snapshot'), directory = join(work, name); mkdirSync(directory); sends = []; mode = 'ok';
  await rpc('anvil_setBlockTimestampInterval', [12]);
  await invoke(['prepare', directory]);
  const config = join(directory, 'keystores.json'); writeFileSync(config, JSON.stringify(Object.fromEntries(Object.keys(passwords).map((who, i) => [who, { path: keystores[who], passwordFd: 3 + i }]))));
  const { createHash } = await import('node:crypto'); const digest = createHash('sha256').update(readFileSync(join(directory, 'packet.json'))).digest('hex');
  const started = Date.now(); console.log(`\n== ${name}`);
  await body({ directory, run: (extra, watch) => invoke(['run', directory, config, digest], extra, watch), preflight: () => invoke(['preflight', directory]), journal: () => JSON.parse(readFileSync(join(directory, 'journal.json'))),
    nonces: async () => Object.fromEntries(await Promise.all(Object.keys(passwords).map(async who => [who, Number(await rpc('eth_getTransactionCount', [manifest.accounts[who], 'latest']))]))) });
  console.log(`   ${Math.round((Date.now() - started) / 1000)}s`); if (name === 'happy') { copyFileSync(join(directory, 'journal.json'), join(HERE, 'rehearsal-journal.json')); }
  await rpc('evm_revert', [snapshot]);
}
const clean = JSON.stringify({ A: 1, B: 1, D: 1, caller: 0 }), full = JSON.stringify({ A: 3, B: 2, D: 3, caller: 2 });

await scenario('happy', async t => {
  const pre = await t.preflight(); check('preflight passes', pre.code === 0 && pre.out.includes('PREFLIGHT PASS')); console.log(pre.out.replace(/^/gm, '     '));
  const r = await t.run(); console.log(r.out.replace(/^/gm, '     ')); const j = t.journal();
  check('completes', r.code === 0 && j.status === 'COMPLETE'); check('exactly seven sends', sends.length === 7, sends.length); check('final nonces', JSON.stringify(await t.nonces()) === full, JSON.stringify(await t.nonces()));
  check('Executed and Defeated', j.final.TC01 === 'Executed' && j.final.TC02 === 'Defeated' && j.final.treasuryBud === '9000000000000000000000' && j.final.recipientBud === '1000000000000000000000');
  check('fees within ceilings', BigInt(j.totalFeeWei) < 10n ** 15n && j.records.every(x => BigInt(x.effectiveGasPrice) <= 200000000n), j.totalFeeWei);
  const text = readFileSync(join(t.directory, 'journal.json'), 'utf8') + r.out; check('no password or signed payload in outputs', !Object.values(passwords).some(p => text.includes(p)) && !sends.some(raw => text.includes(raw.slice(0, 80))));
  const again = await t.run(); check('running again sends nothing', sends.length === 7, `exit ${again.code}`);
});
await scenario('lost-answer', async t => { mode = 'lose-answer'; const r = await t.run({}, (out, child) => { if (/2\/7 CONFIRMED/.test(out)) child.kill('SIGKILL'); });
  check('step 1 recovered by hash without a second send', /send answer unclear/.test(r.out) && /1\/7 CONFIRMED/.test(r.out) && sends.length === 2, sends.length); });
await scenario('dropped', async t => { mode = 'drop'; const r = await t.run(); check('stops when the hash never appears', r.code === 1 && /FAIL-STOP/.test(r.out) && t.journal().status === 'STOPPED'); check('one send only', sends.length === 1, sends.length); check('chain untouched', JSON.stringify(await t.nonces()) === clean);
  const again = await t.run(); check('resume still refuses to sign or send', again.code === 1 && sends.length === 1 && t.journal().records.length === 1); });
await scenario('expired-between-sign-and-send', async t => { const r = await t.run({ TC_DEMO_EXPIRES: new Date(Date.now() + 12000).toISOString(), TC_DEMO_MIN_START_MS: '0', TC_DEMO_FAULT: 'expire-after-sign-1' });
  check('expiry stops the send after signing', r.code === 1 && /AUTHORIZATION_EXPIRED/.test(r.out) && t.journal().records[0]?.status === 'SIGNED', t.journal().records[0]?.status); check('nothing sent', sends.length === 0 && JSON.stringify(await t.nonces()) === clean); });
await scenario('too-late-to-start', async t => { const r = await t.run({ TC_DEMO_EXPIRES: new Date(Date.now() + 14 * 60000).toISOString() }); check('refuses to start with 14 minutes left', r.code === 1 && /Not enough time left to start/.test(r.out) && sends.length === 0); });
await scenario('crash-and-resume', async t => { await t.run({}, (out, child) => { if (/3\/7 CONFIRMED/.test(out)) child.kill('SIGKILL'); }); const before = sends.length; check('killed after three', before === 3, before);
  const r = await t.run(); check('resume completes without repeating', r.code === 0 && sends.length === 7 && t.journal().status === 'COMPLETE' && JSON.stringify(await t.nonces()) === full, sends.length); });
await scenario('foreign-transaction', async t => { await rpc('anvil_impersonateAccount', [manifest.accounts.A]); await send({ from: manifest.accounts.A, to: manifest.accounts.A, value: '0x0' }); await rpc('anvil_stopImpersonatingAccount', [manifest.accounts.A]);
  const r = await t.run(); check('unknown nonce stops before signing', r.code === 1 && /outside this plan/.test(r.out) && sends.length === 0); });
await scenario('fee-spike', async t => { const timer = setInterval(() => rpc('anvil_setNextBlockBaseFeePerGas', ['0x11e1a300']).catch(() => {}), 150); await sleep(2500); const r = await t.run(); clearInterval(timer); check('price above 0.2 gwei stops before signing', r.code === 1 && /above the authorized price|max fee per gas|fee cap/i.test(r.out) && sends.length === 0, r.out.split('\n').at(-3)); });
await scenario('altered-packet', async t => { const path = join(t.directory, 'packet.json'), text = readFileSync(path, 'utf8'); writeFileSync(path, text.replace('1.000 BUD cho', '1.000 BUD tới')); const r = await t.run(); check('edited packet refused', r.code === 1 && /not the reviewed one/.test(r.out) && sends.length === 0); });

console.log(`\nREHEARSAL ${bad ? `FAIL (${bad})` : 'PASS'}`); proxy.close(); process.exit(bad ? 1 : 0);
