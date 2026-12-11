// Scoped benchmark only. The returned signer is NEVER invoked or exported.
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {readFile} from 'node:fs/promises';
import {syncBuiltinESMExports} from 'node:module';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import net from 'node:net';
import tls from 'node:tls';
import http from 'node:http';
import https from 'node:https';
import dgram from 'node:dgram';
const root=fileURLToPath(new URL('../',import.meta.url)).replace(/\/$/,'');
const stages=new Set(['sandbox_initialization','runtime_identity','public_context','loader_import','reviewed_loader_prepassword','kdf','capability_discard']);
export class UnlockOnlyFailure extends Error {
  constructor(stage,reasonCode='UNCLASSIFIED',loaderPhase='NONE'){super('UNLOCK_ONLY_FAIL_STOP');this.stage=stages.has(stage)?stage:'sandbox_initialization';this.reasonCode=reasonCode;this.loaderPhase=loaderPhase;}
}
/** In-process synthetic context/checkout seams only; CLI accepts just configPath.
 * Production CLI always uses the fixed reviewed root; no signer escapes.
 */
export async function benchmarkUnlockOnly({configPath,sourceRoot=root,
  profilePath=root+'/docs/evidence/pr88-readiness-preparation/profile-candidate.json',
  accountsPath='/home/ptdung/dao-sepolia-new-public-sc10-new-20261205t083534z/funding-222-public-setup-20261206/accounts.json'}) {
 let stage='sandbox_initialization',signerCodes=new Set(),loaderPhase='NONE',reasonCode='SANDBOX_INITIALIZATION';
 try {
  const deny=()=>{throw new UnlockOnlyFailure(stage);};
  net.connect=net.createConnection=net.Socket.prototype.connect=deny;
  tls.connect=http.request=http.get=https.request=https.get=dgram.createSocket=deny;
  globalThis.fetch=globalThis.WebSocket=deny;syncBuiltinESMExports();
  stage='runtime_identity';reasonCode='RUNTIME_VERSION';assert.equal(process.version,'v24.15.0');
  reasonCode='DEPENDENCY_IMPORT';const {Wallet}=await import(sourceRoot+'/node_modules/ethers/lib.esm/index.js');
  for(const method of ['signTransaction','signMessage','signTypedData','sendTransaction'])Wallet.prototype[method]=deny;
  const decrypt=Wallet.fromEncryptedJson;let kdfMs=0,decrypts=0;
  Wallet.fromEncryptedJson=async function(...args){stage='kdf';const start=performance.now();try{const wallet=await decrypt.apply(this,args);decrypts++;return wallet;}finally{kdfMs+=performance.now()-start;}};
  stage='public_context';reasonCode='PUBLIC_CONTEXT_IO';
  const profile=JSON.parse(await readFile(profilePath,'utf8'));
  const mapBytes=await readFile(accountsPath),map=JSON.parse(mapBytes);
  const {createHash}=await import('node:crypto');const mapHash=createHash('sha256').update(mapBytes).digest('hex');
  reasonCode='PUBLIC_CONTEXT_HASH';assert.equal(mapHash,profile.accountsSha256);
  stage='loader_import';reasonCode='LOADER_IMPORT';const {loadCaseSigner,SIGNER_DIAGNOSTIC_CODES}=await import(sourceRoot+'/scripts/sc10_case_signers.mjs');
  signerCodes=new Set(SIGNER_DIAGNOSTIC_CODES);
  const loaderSha256=createHash('sha256').update(await readFile(sourceRoot+'/scripts/sc10_case_signers.mjs')).digest('hex');
  stage='reviewed_loader_prepassword';reasonCode='UNCLASSIFIED';const start=performance.now();
  let capability=await loadCaseSigner({context:{profile,accounts:map.accounts,accountsSha256:mapHash},stage:'FUNDING',configPath});
  stage='capability_discard';assert.equal(typeof capability,'function');capability=undefined;assert.equal(decrypts,1);
  return {format:'sc10-deployer-unlock-only-v2',status:'UNLOCK_ONLY_PASS_NOT_AUTHORITY',loaderWallMs:performance.now()-start,kdfWallMs:kdfMs,decrypts,signCalls:0,rpcCalls:0,capabilityDiscarded:true,prepasswordValidated:true,loaderSha256};
 } catch(error) {
  const evidence=error?.failureEvidence;
  if(evidence?.format==='dao-budget-sc10-signer-failure-v1'&&signerCodes.has(evidence.reasonCode)&&['CONFIG','KEYSTORE','PASSWORD','KDF'].includes(evidence.phase)){
   reasonCode=evidence.reasonCode;loaderPhase=evidence.phase;
  }
  throw new UnlockOnlyFailure(stage,reasonCode,loaderPhase);
 }
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
 try {assert.equal(process.argv.length,3);console.log(JSON.stringify(await benchmarkUnlockOnly({configPath:process.argv[2]})));}
 catch(error){const failure=error instanceof UnlockOnlyFailure?error:new UnlockOnlyFailure('runtime_identity');console.error(JSON.stringify({format:'sc10-unlock-only-failure-v2',status:'UNLOCK_ONLY_FAIL_STOP_NO_SECRET_OUTPUT',stage:failure.stage,reasonCode:failure.reasonCode,loaderPhase:failure.loaderPhase}));process.exitCode=1;}
}
