import test from 'node:test';
import assert from 'node:assert/strict';
import {createPublicHelper} from './public-core.mjs';
import {start} from './dao-sc10-funding-222-public.mjs';
import {mkdtemp,writeFile,readdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {fundingFixture,encode} from '../../tests/helpers/sc10-funding-synthetic.mjs';
import {reconcileFundingCampaign,executeFundingSegment} from '../../scripts/sc10_case_execution.mjs';
import * as cli from '../../scripts/sc10_case_cli.mjs';
import {ENDPOINT,quantity,uint} from '../../scripts/sc10_case_profile.mjs';
import {parsePublicJson} from '../../scripts/sepolia_public_json.mjs';
assert.equal(process.version,'v24.15.0');
const root=resolve(fileURLToPath(new URL('../../',import.meta.url)));
const installation={root,publicRoot:'/SYNTHETIC-PUBLIC',sourceRoot:'/SYNTHETIC-SOURCE',helperSha:'4'.repeat(40),nodeExecutable:process.execPath};
const dependencies={installation,cli,engine:{},ENDPOINT,quantity,uint,parsePublicJson,
 createRpc:()=>async()=>{throw Error('SYNTHETIC_NETWORK_DISABLED');}};
const {buildAuthority,validateAuthority,validateProof,sha,readonlyTransport,publicGate}=createPublicHelper(dependencies);
const bindings={caseId:'synthetic',campaignId:'synthetic-222',profileSha256:'1'.repeat(64),accountsSha256:'2'.repeat(64),deploymentSource:'3'.repeat(40),helperSha:'4'.repeat(40),deployer:'0x'+'5'.repeat(40),segmentSize:2,stage:'FUNDING',chainId:'11155111'};
const profile={owner:'synthetic-owner',policy:{feeCapWei:'500000000'},fundingOutflowCapWei:'3000',totalBudgetWei:'5000'};
const now=1800000000000,anchor={number:'42',hash:'0x'+'a'.repeat(64)};
function proof(prefix=0){const records=Array.from({length:prefix},(_,i)=>({synthetic:i}));const initialBalancesWei={deployer:'5000'};return {status:'PREFIX_K2_REVIEWABLE',confirmedPrefix:prefix,records,initialBalancesWei,prefixProofSha256:sha(JSON.stringify({...bindings,records,initialBalancesWei})),historySha256:'6'.repeat(64),proof:{balancesWei:{deployer:'5000'}},canSign:false,canSend:false,canResume:false};}
test('exact reviewed schema and original next boundaries, including partial prefix',()=>{for(const prefix of [0,1,2,3,4,5]){const p=proof(prefix),a=buildAuthority(profile,bindings,p,anchor,now);assert.equal(a.toPrefix,Math.min(6,(Math.floor(prefix/2)+1)*2));assert.equal(validateAuthority(a,profile,bindings,p,20,now),300);assert(!Object.hasOwn(a,'deployer'));assert(!Object.hasOwn(a,'chainId'));assert(!Object.hasOwn(a,'authorizationRef'));assert(!Object.hasOwn(a,'sixSignerTrust'));}});
test('schema extras, cap, source, history and proof drift fail closed',()=>{const p=proof(),a=buildAuthority(profile,bindings,p,anchor,now);for(const patch of [{authorizationRef:'not-reviewed'},{feeCapWei:'500000001'},{helperSha:'f'.repeat(40)},{historySha256:'7'.repeat(64)},{prefixProofSha256:'8'.repeat(64)},{custodyExclusiveUse:'NO'},{toPrefix:6}])assert.throws(()=>validateAuthority({...a,...patch},profile,bindings,p,0,now));});
test('expiry, future creation, minimum margin and malformed deadlines fail closed',()=>{const p=proof(),a=buildAuthority(profile,bindings,p,anchor,now);for(const time of [now-1,now+300000,now+301000])assert.throws(()=>validateAuthority(a,profile,bindings,p,0,time));assert.throws(()=>validateAuthority(a,profile,bindings,p,30,now+270000));assert.throws(()=>validateAuthority({...a,expiresAt:'invalid'},profile,bindings,p,0,now));assert.throws(()=>validateAuthority({...a,expiresAt:new Date(now+301000).toISOString()},profile,bindings,p,0,now));});
test('proof checksum and binding drift are detected',()=>{const p=proof();validateProof(p,bindings);assert.throws(()=>validateProof({...p,initialBalancesWei:{deployer:'5001'}},bindings));assert.throws(()=>validateProof(p,{...bindings,campaignId:'other'}));assert.throws(()=>validateProof({...p,canSend:true},bindings));assert.notEqual(sha(Buffer.from('authority\n')),sha(Buffer.from('authority\r\n')));});
test('readonly wrapper refuses broadcast and signing before transport',async()=>{const log=[],rpc=readonlyTransport(log);for(const method of ['eth_sendRawTransaction','eth_sendTransaction','personal_unlockAccount','eth_sign'])await assert.rejects(rpc(method,[]));assert.equal(log.length,0);});

test('producer authority reaches the actual reviewed engine claim boundary with synthetic RPC only, never a signer',async()=>{
 const c=fundingFixture(2),proof=await reconcileFundingCampaign(c.options);
 assert.equal(proof.status,'PREFIX_K2_REVIEWABLE');
 const authority=buildAuthority(c.profile,c.binding,proof,{number:'10',hash:'0x'+'aa'.repeat(32)},c.saved.now);
 let claims=0;
 const options={...c.options,store:{readHistory:async()=>[],claim:async()=>{claims++;throw Error('SYNTHETIC_STOP_BEFORE_PRIVATE');}}};
 const bytes=encode(authority);
 await assert.rejects(executeFundingSegment({...options,authorityBytes:bytes,approvedAuthoritySha256:sha(bytes)}),
   error=>error.failureEvidence?.phase==='RESERVING_ATTEMPT');
 assert.equal(claims,1);assert.equal(c.saved.loads,0);assert.equal(c.saved.signs,0);assert.equal(c.saved.sends,0);
 for(const patch of [{sixSignerTrust:'not-a-funding-field'},{feeCapWei:'500000001'},{toPrefix:6}]){
  claims=0;c.saved.rpc.length=0;const bad=encode({...authority,...patch});
  await assert.rejects(executeFundingSegment({...options,authorityBytes:bad,approvedAuthoritySha256:sha(bad)}));
  assert.equal(claims,0);assert.equal(c.saved.rpc.length,0);assert.equal(c.saved.loads,0);
 }
 claims=0;await assert.rejects(executeFundingSegment({...options,authorityBytes:bytes,approvedAuthoritySha256:sha(bytes),
   clock:()=>Date.parse(authority.expiresAt)}),{code:'AUTHORITY_EXPIRED_OR_FUTURE'});
 assert.equal(claims,0);assert.equal(c.saved.signs,0);assert.equal(c.saved.sends,0);
});

test('public admission rejects noncanonical quote/baseFee before any estimate and preserves the approved fee policy',async()=>{
 const address='0x'+'1'.repeat(40),recipient='0x'+'2'.repeat(40),calls=[];
 const context={accounts:{deployer:address},profile:{initialNonces:{deployer:'0'},creates:[],policy:{feeCapWei:'500000000'},
   funding:[{id:'fake-1',from:address,to:recipient,data:'0x',valueWei:'1',nonce:'0',gasLimit:'248870'}]}};
 const p={confirmedPrefix:0,proof:{balancesWei:{deployer:'100'}}};
 function transport(quote,base){return async(method,params)=>{calls.push(method);
  if(method==='eth_chainId')return '0xaa36a7';if(method==='eth_blockNumber')return '0x66';
  if(method==='eth_getBlockByNumber')return params[0]==='pending'?{baseFeePerGas:base,gasLimit:'0x1c9c380'}:{number:'0x64',hash:anchor.hash};
  if(method==='eth_getCode')return '0x';if(method==='eth_getTransactionCount')return '0x0';
  if(method==='eth_getBalance')return '0x64';if(method==='eth_gasPrice')return quote;
  if(method==='eth_estimateGas')return '0x32';throw Error('Unexpected synthetic method');};}
 for(const [quote,base]of [['1','0x64'],['0x01','0x64'],['0x64','100'],['0x64','0x00']]){
  calls.length=0;await assert.rejects(publicGate(context,p,transport(quote,base)),{code:'NONCANONICAL_RPC_QUANTITY'});
  assert(!calls.includes('eth_estimateGas'));
 }
 calls.length=0;const valid=await publicGate(context,p,transport('0x32','0x64'));
 assert.equal(valid.gasPriceWei,'113');assert.equal(valid.estimates[0].estimate,'50');
});

test('synthetic duplicate-key public proof is rejected before any authority file can be produced',async()=>{
 const directory=await mkdtemp(join(tmpdir(),'sc10-synthetic-duplicate-')),path=directory+'/proof.json';
 const {main}=createPublicHelper({...dependencies,installation:{...installation,publicRoot:directory},
  checkSetup:async()=>({input:{},context:{},result:{bindings}})});
 try{await writeFile(path,'{"status":"BAD","status":"PREFIX_K2_REVIEWABLE"}',{mode:0o600});
  await assert.rejects(main(['authority','--proof',path,'--run-directory',directory]),{code:'DUPLICATE_PUBLIC_JSON_KEY'});
  assert.deepEqual(await readdir(directory),['proof.json']);
 }finally{await rm(directory,{recursive:true});}
});

test('external installation denial happens before importing any helper implementation',async()=>{
 let imported=0;
 await assert.rejects(start(['check'],{approve:()=>{throw Error('SYNTHETIC_ABSENT_DESCRIPTOR');},
  load:()=>{imported++;throw Error('MUST_NOT_IMPORT');}}),/SYNTHETIC_ABSENT_DESCRIPTOR/);
 assert.equal(imported,0);
});

test('owned explicit installation fixture reaches only injected synthetic helper',async()=>{
 let imports=0;
 const result=await start(['check'],{approve:()=>installation,load:approved=>{
  imports++;assert.equal(approved.helperSha,'4'.repeat(40));
  return {main:async argv=>({argv,synthetic:true,canSend:false})};
 }});
 assert.equal(imports,1);assert.deepEqual(result,{argv:['check'],synthetic:true,canSend:false});
});

test('root and executable mismatches deny before helper imports',async()=>{
 for(const patch of [{root:root+'/other'},{nodeExecutable:'/UNTRUSTED/NODE'}]){
  let imports=0;
  await assert.rejects(start(['check'],{approve:()=>({...installation,...patch}),
   load:()=>{imports++;}}));
  assert.equal(imports,0);
 }
});
