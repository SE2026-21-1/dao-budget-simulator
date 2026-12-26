import assert from 'node:assert/strict';
import { PassThrough } from 'node:stream';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { generateKeyPairSync, randomUUID, sign } from 'node:crypto';
import test from 'node:test';
import { runOwnerLifecycle } from '../scripts/sc10_option_b_owner_cli.mjs';
import { signActivation, signInventory } from '../scripts/sc10_option_b_owner.mjs';
import { decisionBytes } from '../scripts/sc10_tx_operator.mjs';
import { digest, intent, sessionBytes } from './helpers/sc10-b-ledger.mjs';

const timeout = (promise, ms = 4000) => Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error('TEST_TIMEOUT')), ms))]);
function disposable() { const pair = generateKeyPairSync('ed25519'); return { pair, publicKey: pair.publicKey.export({ format: 'der', type: 'spki' }).toString('hex') }; }
async function fixture(expiresAt = 480000) {
  const issuer = disposable(), owner = disposable();
  const plan = [{ stage: 'FUNDING', from: `0x${'1'.repeat(40)}`, to: `0x${'2'.repeat(40)}`, nonce: '0', valueWei: '1000', data: '0x', gasLimit: '21000' }];
  const review = { publicKey: owner.publicKey, packetSha256: digest(plan), enrollmentSha256: 'a'.repeat(64), installationSha256: 'b'.repeat(64), quoteMs: 60000, loadMs: 20000, signMs: 13000, dispatchMs: 3000, approvedTipWei: 1 };
  const trust = { issuerPublicKey: issuer.publicKey, caseId: `sc10-fresh-${randomUUID()}`, accountsSha256: 'd'.repeat(64), providerOrigin: 'https://provider.invalid' };
  const pins = { inventorySha256: 'e'.repeat(64), lifetimeMs: 480000, providerOrigin: trust.providerOrigin };
  const binding = { mode: 'SEPOLIA', review, pins, campaignId: `option-b-${trust.caseId}`, accountsSha256: trust.accountsSha256, createdAt: new Date(0).toISOString(), cap: '1000' };
  const previous = 'f'.repeat(64), issuerSign = bytes => sign(null, bytes, issuer.pair.privateKey).toString('hex');
  const installation = await signInventory(trust, binding, issuerSign);
  const activation = await signActivation(trust, binding, 0, previous, { createdAt: 0, expiresAt }, issuerSign);
  return { issuer, owner, trust, binding, plan, previous, installation, activation };
}
function childSource(mode, state) { return `import {createReadStream,createWriteStream} from 'node:fs'; import {createInterface} from 'node:readline'; import {digest,intent,sessionBytes} from './tests/helpers/sc10-b-ledger.mjs'; import {decisionBytes} from './scripts/sc10_tx_operator.mjs'; const s=${JSON.stringify({binding:state.binding,plan:state.plan,previous:state.previous})}; const out=createWriteStream(null,{fd:4}); const row=intent(s.binding,0,s.previous,s.plan[0],s.binding.cap,'00000000-0000-4000-8000-000000000000'); const lifetimeMs=s.binding.pins.lifetimeMs; out.write(JSON.stringify({ordinal:0,request:{row,lifetimeMs,grant:digest({row,lifetimeMs})}})+'\\n'); if (${JSON.stringify(mode)}==='fail') process.exit(2); if (${JSON.stringify(mode)}==='delayed') setTimeout(()=>process.exit(2),100); if (${JSON.stringify(mode)}==='close'){out.destroy();process.exit(2)}; const lines=createInterface({input:createReadStream(null,{fd:4})}); let n=0; lines.on('line',line=>{n++; if(n===1){out.write(JSON.stringify({ordinal:1,messageBase64:sessionBytes(row,1000,1000+lifetimeMs).toString('base64')})+'\\n')} else if(n===2){const approval={decision:'APPROVE_ONCE',operator:'dung0611',intent:digest({row,session:{openedAt:1000,closesAt:1000+lifetimeMs,signature:line}}),quotedAt:1000,issuedAt:1000,expiresAt:61000}; out.write(JSON.stringify({ordinal:2,messageBase64:decisionBytes(approval).toString('base64')})+'\\n'); setTimeout(()=>process.exit(0),${JSON.stringify(mode)}==='slow-success'?1245:10)}});`; }
async function run(mode, {inputText = '', expiresAt = 480000, now = () => 1000} = {}) {
  const state = await fixture(expiresAt);
  const input = new PassThrough(), output = new PassThrough();
  if (inputText) setImmediate(() => input.write(typeof inputText === 'function' ? inputText(state) : inputText));
  const child = spawn(process.execPath, ['--input-type=module','-e',childSource(mode,state)], { cwd: new URL('../', import.meta.url), stdio: ['pipe','ignore','ignore','ignore','pipe'] });
  const childClosed = once(child, 'close');
  const started = Date.now(); let result; try { result = await runOwnerLifecycle({ child, stream: child.stdio[4], ...state, index: 0, now, key: state.owner.pair.privateKey, checkAuthority() {}, input, output }); } catch (error) { result = error; }
  const elapsed = Date.now() - started; const [code, signal] = await timeout(childClosed); input.destroy(); output.destroy(); return { result, elapsed, code, signal };
}

test('actual success exits 0 and reaps child', async () => { const r = await run('success',{inputText:s=>{const row=intent(s.binding,0,s.previous,s.plan[0],s.binding.cap,'00000000-0000-4000-8000-000000000000'); return `APPROVE_ONCE ${digest({row,lifetimeMs:s.binding.pins.lifetimeMs})}\n`;}}); assert.equal(r.result.status,'EXECUTOR_COMPLETED'); assert.equal(r.code,0); });
for (const mode of ['fail','close']) test(`actual ${mode} cancels open prompt without input`, async () => { const r=await run(mode); assert.notEqual(r.result?.status,'EXECUTOR_COMPLETED'); assert.notEqual(r.code,null); assert.ok(r.elapsed<1500); assert.equal(/childExited is not defined/.test(String(r.result?.stack??r.result)),false); });
test('actual expiry remains bounded and fail closed', async () => { const r=await run('delayed',{expiresAt:1001}); assert.notEqual(r.result?.status,'EXECUTOR_COMPLETED'); assert.ok(r.elapsed<3500); });
test('actual rejected approval fails closed', async () => { const r=await run('delayed',{inputText:'decline\n'}); assert.notEqual(r.result?.status,'EXECUTOR_COMPLETED'); assert.ok(r.code !== null || r.signal); });
test('actual late input cannot authorize after failure', async () => { const r=await run('fail',{inputText:'APPROVE_ONCE dead\n'}); assert.notEqual(r.result?.status,'EXECUTOR_COMPLETED'); });
test('actual child is reaped on controlled HOLD', async () => { const r=await run('close'); assert.ok(r.code !== null || r.signal); });
test('actual termination is bounded under teardown', async () => { const r=await run('fail'); assert.ok(r.elapsed<1500); });
test('actual lifecycle has no uncaught child state error', async () => { const r=await run('fail'); assert.doesNotMatch(String(r.result?.stack??r.result),/ReferenceError: childExited/); });
test('actual cancellation leaves no pending owner result', async () => { const r=await run('close'); assert.notEqual(r.result?.status,'EXECUTOR_COMPLETED'); });
test('approval delivery before a 0.8s deadline permits completion at 1.245s', async () => {
  let first = true;
  const r = await run('slow-success', {
    expiresAt: 100000,
    now: () => first ? (first = false, 99200) : 1000,
    inputText: s => {
      const row = intent(s.binding, 0, s.previous, s.plan[0], s.binding.cap, '00000000-0000-4000-8000-000000000000');
      return `APPROVE_ONCE ${digest({ row, lifetimeMs: s.binding.pins.lifetimeMs })}\n`;
    },
  });
  assert.equal(r.result.status, 'EXECUTOR_COMPLETED');
  assert.equal(r.code, 0);
  assert.ok(r.elapsed >= 1200);
});
