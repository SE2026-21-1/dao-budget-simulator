// Scoped benchmark worker: only reviewed deployer loader; returned signer is NEVER invoked.
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {readFile} from 'node:fs/promises';
import {syncBuiltinESMExports} from 'node:module';
import net from 'node:net';
import tls from 'node:tls';
import http from 'node:http';
import https from 'node:https';
import dgram from 'node:dgram';
const root='/home/ptdung/.local/share/dao-pr88-preparation/remaining-path-20261208-uid1000/helper-dd9fd14';
const deny=()=>{throw Error('UNLOCK_ONLY_NETWORK_OR_SIGN_DENIED');};
net.connect=net.createConnection=net.Socket.prototype.connect=deny;
tls.connect=http.request=http.get=https.request=https.get=dgram.createSocket=deny;
globalThis.fetch=globalThis.WebSocket=deny;syncBuiltinESMExports();
try {
 assert.equal(process.version,'v24.15.0');assert.equal(process.argv.length,3);
 const {Wallet}=await import(root+'/node_modules/ethers/lib.esm/index.js');
 for(const method of ['signTransaction','signMessage','signTypedData','sendTransaction'])Wallet.prototype[method]=deny;
 const decrypt=Wallet.fromEncryptedJson;let kdfMs=0,decrypts=0;
 Wallet.fromEncryptedJson=async function(...args){const start=performance.now();try{const wallet=await decrypt.apply(this,args);decrypts++;return wallet;}finally{kdfMs+=performance.now()-start;}};
 const profile=JSON.parse(await readFile(root+'/docs/evidence/pr88-readiness-preparation/profile-candidate.json','utf8'));
 const mapPath='/home/ptdung/dao-sepolia-new-public-sc10-new-20261205t083534z/funding-222-public-setup-20261206/accounts.json';
 const mapBytes=await readFile(mapPath),map=JSON.parse(mapBytes);
 const {createHash}=await import('node:crypto');const mapHash=createHash('sha256').update(mapBytes).digest('hex');
 assert.equal(mapHash,profile.accountsSha256);
 const {loadCaseSigner}=await import(root+'/scripts/sc10_case_signers.mjs');
 const start=performance.now();let capability=await loadCaseSigner({context:{profile,accounts:map.accounts,accountsSha256:mapHash},stage:'FUNDING',configPath:process.argv[2]});
 assert.equal(typeof capability,'function');capability=undefined;assert.equal(decrypts,1);
 console.log(JSON.stringify({format:'sc10-deployer-unlock-only-v1',status:'UNLOCK_ONLY_PASS_NOT_AUTHORITY',loaderWallMs:performance.now()-start,kdfWallMs:kdfMs,decrypts,signCalls:0,rpcCalls:0,capabilityDiscarded:true,helperSha:'dd9fd14a23515a66446b67d84e70f1c97cc98b32'}));
} catch {console.error('UNLOCK_ONLY_FAIL_STOP_NO_SECRET_OUTPUT');process.exitCode=1;}
