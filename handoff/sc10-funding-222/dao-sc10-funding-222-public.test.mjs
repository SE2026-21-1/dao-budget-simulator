import test from 'node:test';
import assert from 'node:assert/strict';
import {fundingTiming,checkAuthorityTiming} from './funding-timing.mjs';
import {createPublicHelper} from './public-core.mjs';
import {start} from './dao-sc10-funding-222-public.mjs';
import {mkdtemp,mkdir,writeFile,readFile,readdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {fundingFixture,encode} from '../../tests/helpers/sc10-funding-synthetic.mjs';
import {reconcileFundingCampaign,executeFundingSegment} from '../../scripts/sc10_case_execution.mjs';
import * as cli from '../../scripts/sc10_case_cli.mjs';
import {ENDPOINT,quantity,uint} from '../../scripts/sc10_case_profile.mjs';
import {parsePublicJson} from '../../scripts/sepolia_public_json.mjs';
import {selectedFundingBudget,requiredFundingRemaining} from '../../scripts/sc10_funding_budget.mjs';
import {spawnSync} from 'node:child_process';
assert.equal(process.version,'v24.15.0');
const root=resolve(fileURLToPath(new URL('../../',import.meta.url)));
const installation={root,publicRoot:'/SYNTHETIC-PUBLIC',sourceRoot:'/SYNTHETIC-SOURCE',helperSha:'4'.repeat(40),nodeExecutable:process.execPath};
const timingPolicy=JSON.parse(await readFile(new URL('./dao-sc10-funding-222-timing-policy.json',import.meta.url)));
const selectedDeadlines=timingPolicy.deadlineAdmission;
const dependencies={installation,cli,engine:{},ENDPOINT,quantity,uint,parsePublicJson,
 createRpc:()=>async()=>{throw Error('SYNTHETIC_NETWORK_DISABLED');}};
const {buildAuthority,validateAuthority,validateProof,sha,readonlyTransport,publicGate}=createPublicHelper(dependencies);
const bindings={caseId:'synthetic',campaignId:'synthetic-222',profileSha256:'1'.repeat(64),accountsSha256:'2'.repeat(64),deploymentSource:'3'.repeat(40),helperSha:'4'.repeat(40),deployer:'0x'+'5'.repeat(40),segmentSize:2,stage:'FUNDING',chainId:'11155111'};
const profile={format:'dao-budget-sc10-case-profile-v2',owner:'synthetic-owner',policy:{feeCapWei:'500000000',ttlSeconds:480},fundingOutflowCapWei:'3000',totalBudgetWei:'5000'};
const legacyProfile={...profile,format:'dao-budget-sc10-case-profile-v1',policy:{...profile.policy,ttlSeconds:300}};
const deadlineAdmission={format:'dao-budget-sc10-deadline-admission-v1',beforeClaimMs:240000,beforePrivateMs:210000,beforeSignMs:60000,beforeDispatchMs:30000};
const now=1800000000000,anchor={number:'42',hash:'0x'+'a'.repeat(64)};
function proof(prefix=0){const records=Array.from({length:prefix},(_,i)=>({synthetic:i}));const initialBalancesWei={deployer:'5000'};return {status:'PREFIX_K2_REVIEWABLE',confirmedPrefix:prefix,records,initialBalancesWei,prefixProofSha256:sha(JSON.stringify({...bindings,records,initialBalancesWei})),historySha256:'6'.repeat(64),proof:{balancesWei:{deployer:'5000'}},canSign:false,canSend:false,canResume:false};}
test('TTL480 producer binds V4 remaining-path budget at every original boundary',()=>{for(const prefix of [0,1,2,3,4,5]){const p=proof(prefix),a=buildAuthority(profile,bindings,p,anchor,now,selectedDeadlines);assert.equal(a.format,'dao-budget-sc10-funding-segment-authority-v4');assert.deepEqual(a.remainingPathBudget,selectedFundingBudget(prefix,a.toPrefix));assert.equal(a.maxAgeSeconds,480);assert.equal(a.createdAt,new Date(now).toISOString());assert.equal(a.expiresAt,new Date(now+480000).toISOString());assert.equal(a.toPrefix,Math.min(6,(Math.floor(prefix/2)+1)*2));assert.equal(validateAuthority(a,profile,bindings,p,20,now),480);assert(!Object.hasOwn(a,'deployer'));assert(!Object.hasOwn(a,'chainId'));assert(!Object.hasOwn(a,'authorizationRef'));assert(!Object.hasOwn(a,'sixSignerTrust'));}});
test('schema extras, cap, source, history and proof drift fail closed',()=>{const p=proof(),a=buildAuthority(profile,bindings,p,anchor,now,selectedDeadlines);for(const patch of [{authorizationRef:'not-reviewed'},{feeCapWei:'500000001'},{helperSha:'f'.repeat(40)},{historySha256:'7'.repeat(64)},{prefixProofSha256:'8'.repeat(64)},{custodyExclusiveUse:'NO'},{toPrefix:6}])assert.throws(()=>validateAuthority({...a,...patch},profile,bindings,p,0,now));});
test('expiry, future creation, version/max-age and unchanged minimum floors fail closed',()=>{const p=proof(),a=buildAuthority(profile,bindings,p,anchor,now,selectedDeadlines);for(const time of [now-1,now+480000,now+481000])assert.throws(()=>validateAuthority(a,profile,bindings,p,0,time));assert.throws(()=>validateAuthority(a,profile,bindings,p,30,now+450000));assert.equal(validateAuthority(a,profile,bindings,p,400,now),480);assert.throws(()=>validateAuthority(a,profile,bindings,p,480,now));for(const patch of [{expiresAt:'invalid'},{expiresAt:new Date(now+481000).toISOString()},{expiresAt:new Date(now+479000).toISOString()},{expiresAt:a.createdAt},{createdAt:'invalid'},{maxAgeSeconds:300},{maxAgeSeconds:'480'},{format:'dao-budget-sc10-funding-segment-authority-v5'},{format:'dao-budget-sc10-funding-segment-authority-v2'}])assert.throws(()=>validateAuthority({...a,...patch},profile,bindings,p,0,now));});
test('legacy v1/v2 reads preserve approved bytes, hashes and original 300-second expiry without extension',()=>{
 const p=proof(),base=buildAuthority(profile,bindings,p,anchor,now,selectedDeadlines);
 for(const format of ['dao-budget-sc10-funding-segment-authority-v1','dao-budget-sc10-funding-segment-authority-v2']){
  const a={...base,format,maxAgeSeconds:300,expiresAt:new Date(now+300000).toISOString(),...(format.endsWith('-v2')?{deadlineAdmission}:{})};
  delete a.remainingPathBudget;
  if(format.endsWith('-v1'))delete a.deadlineAdmission;
  const bytes=Buffer.from(JSON.stringify(a,null,4)+'\r\n'),hash=sha(bytes),retained=parsePublicJson(bytes);
  assert.equal(validateAuthority(retained,legacyProfile,bindings,p,0,now+299000),1);
  assert.equal(sha(bytes),hash);assert.deepEqual(retained,a);
  for(const time of [now+300000,now+400000])assert.throws(()=>validateAuthority(retained,legacyProfile,bindings,p,0,time));
  assert.throws(()=>validateAuthority({...retained,maxAgeSeconds:480,expiresAt:base.expiresAt},legacyProfile,bindings,p,0,now));
  assert.throws(()=>validateAuthority(retained,profile,bindings,p,0,now));
 }
 assert.throws(()=>buildAuthority(legacyProfile,bindings,p,anchor,now));
 assert.throws(()=>buildAuthority({...profile,policy:{...profile.policy,ttlSeconds:300}},bindings,p,anchor,now));
});
test('historical v2/v3 readers preserve deadline schema while live handoff requires its selected policy',()=>{
 const p=proof(),v3={...buildAuthority(profile,bindings,p,anchor,now,selectedDeadlines),format:'dao-budget-sc10-funding-segment-authority-v3'};
 delete v3.remainingPathBudget;
 const v2={...v3,format:'dao-budget-sc10-funding-segment-authority-v2',maxAgeSeconds:300,expiresAt:new Date(now+300000).toISOString()};
 delete v2.deadlineAdmission;
 const historicalV3={...v3};delete historicalV3.deadlineAdmission;
 assert.equal(validateAuthority(historicalV3,profile,bindings,p,0,now),480);
 assert.throws(()=>checkAuthorityTiming(historicalV3,timingPolicy));
 assert.throws(()=>validateAuthority(v2,legacyProfile,bindings,p,0,now));
 for(const [a,approvedProfile]of [[v2,legacyProfile],[v3,profile]]){
  assert.equal(validateAuthority({...a,deadlineAdmission},approvedProfile,bindings,p,0,now),a.maxAgeSeconds);
  for(const value of [null,{...deadlineAdmission,beforeClaimMs:480000},{...deadlineAdmission,beforeSignMs:210001},{...deadlineAdmission,beforeDispatchMs:0},{...deadlineAdmission,beforeClaimMs:'240000'},{...deadlineAdmission,extra:true}]){
   assert.throws(()=>validateAuthority({...a,deadlineAdmission:value},approvedProfile,bindings,p,0,now));
  }
 }
});
test('proof checksum and binding drift are detected',()=>{const p=proof();validateProof(p,bindings);assert.throws(()=>validateProof({...p,initialBalancesWei:{deployer:'5001'}},bindings));assert.throws(()=>validateProof(p,{...bindings,campaignId:'other'}));assert.throws(()=>validateProof({...p,canSend:true},bindings));assert.notEqual(sha(Buffer.from('authority\n')),sha(Buffer.from('authority\r\n')));});
test('readonly wrapper refuses broadcast and signing before transport',async()=>{const log=[],rpc=readonlyTransport(log);for(const method of ['eth_sendRawTransaction','eth_sendTransaction','personal_unlockAccount','eth_sign'])await assert.rejects(rpc(method,[]));assert.equal(log.length,0);});

test('producer authority reaches the actual reviewed engine claim boundary with synthetic RPC only, never a signer',async()=>{
 const c=fundingFixture(2,'dao-budget-sc10-case-profile-v2'),proof=await reconcileFundingCampaign(c.options);
 assert.equal(proof.status,'PREFIX_K2_REVIEWABLE');
 const authority=buildAuthority(c.profile,c.binding,proof,{number:'10',hash:'0x'+'aa'.repeat(32)},c.saved.now,selectedDeadlines);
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

test('legacy bound profile blocks new grant before public preflight or transport creation',async()=>{
 const directory=await mkdtemp(join(tmpdir(),'sc10-synthetic-legacy-profile-')),path=directory+'/proof.json';
 let transports=0;
 const {main}=createPublicHelper({...dependencies,installation:{...installation,publicRoot:directory},
  createRpc:()=>{transports++;throw Error('MUST_NOT_CREATE_TRANSPORT');},
  checkSetup:async()=>({input:{},context:{profile:legacyProfile},result:{bindings}})});
 try{await writeFile(path,encode(proof()),{mode:0o600});
  await assert.rejects(main(['authority','--proof',path,'--run-directory',directory]),/separately reviewed TTL480 profile binding/);
  assert.equal(transports,0);assert.deepEqual(await readdir(directory),['proof.json']);
 }finally{await rm(directory,{recursive:true});}
});

test('public new grant writes only TTL480 v4 and offline verification retains its exact approved bytes',async()=>{
 const directory=await mkdtemp(join(tmpdir(),'sc10-synthetic-ttl480-')),path=directory+'/proof.json',run=directory+'/run';
 const c=fundingFixture(2,'dao-budget-sc10-case-profile-v2'),p=await reconcileFundingCampaign(c.options);
 const {main}=createPublicHelper({...dependencies,installation:{...installation,publicRoot:directory},createRpc:()=>c.options.rpc,
  checkSetup:async()=>({input:c.options,context:{profile:c.profile,accounts:c.accounts},result:{timingPolicy,bindings:c.binding,sixRows:c.profile.funding}})});
 try{await mkdir(run,{mode:0o700});await writeFile(path,encode(p),{mode:0o600});
  const packet=await main(['authority','--proof',path,'--run-directory',run]),bytes=await readFile(packet.authorityPath);
  assert.equal(packet.authority.format,'dao-budget-sc10-funding-segment-authority-v4');assert.equal(packet.authority.maxAgeSeconds,480);
  assert.equal(Date.parse(packet.expiresAt)-Date.parse(packet.createdAt),480000);assert(packet.remainingSeconds>400&&packet.remainingSeconds<=480);
  const calls=c.saved.rpc.length,verified=await main(['verify','--authority',packet.authorityPath,'--proof',path,'--minimum-seconds','0']);
  assert.equal(verified.authoritySha256,sha(bytes));assert.deepEqual(verified.authority,packet.authority);
  assert.equal(verified.expiresAt,packet.expiresAt);assert.deepEqual(await readFile(packet.authorityPath),bytes);
  assert.equal(c.saved.rpc.length,calls);assert.equal(c.saved.loads,0);assert.equal(c.saved.signs,0);assert.equal(c.saved.sends,0);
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

test('runtime policy validates real reserves and rejects weakening, malformed or legacy policies',()=>{
 const t=fundingTiming(timingPolicy);
 assert.equal(t.minimumSecondsBeforeExecute,400);
 assert.equal(t.minimumSecondsBeforePrivateInput,300);
 assert.deepEqual(t.deadlineAdmission,{format:'dao-budget-sc10-deadline-admission-v1',beforeClaimMs:300000,beforePrivateMs:240000,beforeSignMs:120000,beforeDispatchMs:30000});
 for(const patch of [{status:'GO'},{format:'sc10-funding-222-timing-policy-v2'},
  {boundProfileTtlSeconds:300},{targetAuthorityTtlSeconds:300},
  {minimumSecondsBeforeExecute:480},{minimumSecondsBeforeExecute:200},
  {minimumSecondsBeforePrivateInput:20}])assert.throws(()=>fundingTiming({...timingPolicy,...patch}));
 for(const patch of [{beforeDispatchMs:0},{beforeDispatchMs:29999},
  {beforeSignMs:30000},{beforePrivateMs:120001,beforeSignMs:240000},
  {beforeClaimMs:480000},{beforeSignMs:'120000'},{unexpected:1}])
  assert.throws(()=>fundingTiming({...timingPolicy,deadlineAdmission:{...t.deadlineAdmission,...patch}}));
 for(const field of ['minimumSecondsBeforeExecute','minimumSecondsBeforePrivateInput'])
  for(const delta of [-1,1])assert.throws(()=>fundingTiming({...timingPolicy,[field]:timingPolicy[field]+delta}));
 for(const field of ['beforeClaimMs','beforePrivateMs','beforeSignMs','beforeDispatchMs'])
  for(const delta of [-1,1])assert.throws(()=>fundingTiming({...timingPolicy,deadlineAdmission:{...t.deadlineAdmission,[field]:t.deadlineAdmission[field]+delta}}));
});

test('selected policy reaches all three funding boundaries with fresh explicit grants and one cumulative campaign',async()=>{
 const c=fundingFixture(2,'dao-budget-sc10-case-profile-v2');
 const timing=fundingTiming(timingPolicy);
 for(const prefix of [0,2,4]){
  const p=await reconcileFundingCampaign(c.options);assert.equal(p.confirmedPrefix,prefix);
  const a=buildAuthority(c.profile,c.binding,p,{number:'10',hash:'0x'+'aa'.repeat(32)},c.saved.now,timing.deadlineAdmission);
  checkAuthorityTiming(a,timingPolicy);
  const authorityBytes=encode(a);
  const result=await executeFundingSegment({...c.options,authorityBytes,approvedAuthoritySha256:sha(authorityBytes),confirmationOptions:{pollMs:1,timeoutMs:1000}});
  assert.equal(result.confirmedPrefix,prefix+2);
  assert.equal(c.saved.sends,prefix+2);assert.equal(c.saved.signs,prefix+2);
  assert.equal(c.state.claims,(prefix+2)/2);
  assert.equal(c.state.active,false);
 }
 assert.equal((await reconcileFundingCampaign(c.options)).status,'COMPLETE_K2');
 assert.equal(c.saved.sends,6);
});

for(const [phase,remaining,loads,signs]of [
 ['PUBLIC_GATE',299999,0,0],['LOADING_SIGNER',239999,0,0],
 ['PRE_SIGN_PERSISTED_GATE',119999,1,0],['SIGNED_PERSISTED_GATE',29999,1,1],
 ['SUBMISSION_GATE',29999,1,1],
])test(`selected deadlines reject ${phase} without another signature or any broadcast`,async()=>{
 const c=fundingFixture(2,'dao-budget-sc10-case-profile-v2');
 const p=await reconcileFundingCampaign(c.options);
 const a=buildAuthority(c.profile,c.binding,p,{number:'10',hash:'0x'+'aa'.repeat(32)},c.saved.now,fundingTiming(timingPolicy).deadlineAdmission);
 const expiry=Date.parse(a.expiresAt);
 if(phase==='PUBLIC_GATE')c.saved.now=expiry-remaining;
 else c.saved.onAttempt=async attempt=>{if(attempt.phase===phase)c.saved.now=expiry-remaining;};
 const authorityBytes=encode(a);
 await assert.rejects(executeFundingSegment({...c.options,authorityBytes,approvedAuthoritySha256:sha(authorityBytes)}),{code:'INSUFFICIENT_AUTHORITY_MARGIN'});
 assert.equal(c.saved.loads,loads);assert.equal(c.saved.signs,signs);assert.equal(c.saved.sends,0);
 if(signs){
  const journal=c.saved.journals.at(-1);
  assert.match(journal.records[0].transactionHash,/^0x[0-9a-f]{64}$/);
  assert.equal(journal.records[0].status,'SIGNED');
  assert.equal((await reconcileFundingCampaign(c.options)).status,'SIGNED_SUBMISSION_UNKNOWN_HOLD');
 }
});

test('exact dispatch reserve equality and policy substitution are rejected',()=>{
 const p=proof(),d=fundingTiming(timingPolicy).deadlineAdmission;
 const a=buildAuthority(profile,bindings,p,anchor,now,d);
 checkAuthorityTiming(a,timingPolicy);
 assert.throws(()=>validateAuthority(a,profile,bindings,p,30,now+450000));
 for(const change of [undefined,{...d,beforeDispatchMs:29999},{...d,beforeSignMs:60000}])
  assert.throws(()=>checkAuthorityTiming({...a,deadlineAdmission:change},timingPolicy));
});

test('TTL480 selected deadlines admit every original boundary in the retained stress scenario, with modeled overhead counted once',async(t)=>{
 const {createVirtualScheduler}=await import('../../scripts/sc10_measure_funding_latency.mjs');
 for(const prefix of [0,2,4]){
  const c=fundingFixture(2,'dao-budget-sc10-case-profile-v2');
  while(c.saved.sends<prefix){
   const prior=await c.grant();
   await executeFundingSegment({...prior,confirmationOptions:{pollMs:1,timeoutMs:1000}});
  }
  const p=await reconcileFundingCampaign(c.options),clock=createVirtualScheduler(),epoch=c.saved.now;
  const a=buildAuthority(c.profile,c.binding,p,{number:'10',hash:'0x'+'aa'.repeat(32)},epoch,fundingTiming(timingPolicy).deadlineAdmission);
  const authorityBytes=encode(a);let delayed=false;const dispatches=[];
  // Virtual assumptions ONLY, not host/KDF/network upper bounds: 30s HUMAN,
  // 20s loader/persistence, and 60s first inclusion/K2 plus 8s poll jitter.
  await clock.wait(30000);
  const observations={classification:'VIRTUAL_MODEL_NOT_OPERATOR_TIMING_OR_BOUND',prefix};
  c.saved.onAttempt=async value=>{if(value.phase==='RESERVING_ATTEMPT'&&observations.claimMs===undefined)observations.claimMs=clock.now;};
  c.saved.onLoad=()=>{
   observations.loaderEntryMs=clock.now;
   assert(Date.parse(a.expiresAt)-(epoch+clock.now)>=300000,'Modeled loader entry retains the password-consumer floor; actual FD3 I/O is separately tested');
   return clock.wait(20000);
  };
  observations.signMs=[];
  c.saved.onSign=async()=>{observations.signMs.push(clock.now);};
  const options={...c.options,authorityBytes,approvedAuthoritySha256:sha(authorityBytes),
   clock:()=>epoch+clock.now,confirmationOptions:{pollMs:1,timeoutMs:1000},
   rpc:async(method,params=[])=>{
    if(method==='eth_sendRawTransaction')dispatches.push(clock.now);
    const wait=method==='eth_getTransactionReceipt'&&c.saved.sends===prefix+1&&!delayed;
    if(wait)delayed=true;
    await clock.wait(187.656344+(wait?68000:0));
    return c.options.rpc(method,params);
   }};
  const result=await executeFundingSegment(options);
  assert.equal(result.confirmedPrefix,prefix+2);
  assert.equal(dispatches.length,2);
  assert(dispatches.every(t=>t<450000),'No dispatch within the final 30 seconds');
  assert(dispatches.at(-1)+30000<480000);
  assert.equal(c.saved.signs,prefix+2);assert.equal(c.saved.sends,prefix+2);
  t.diagnostic(JSON.stringify({...observations,dispatchMs:dispatches,remainingAfterLastDispatchMs:480000-dispatches.at(-1)}));
 }
});

test('owner review time cannot consume the 400-second entry reserve',()=>{
 const p=proof(),a=buildAuthority(profile,bindings,p,anchor,now,fundingTiming(timingPolicy).deadlineAdmission);
 assert.equal(validateAuthority(a,profile,bindings,p,400,now+79999),400.001);
 assert.throws(()=>validateAuthority(a,profile,bindings,p,400,now+80000));
});

test('new producer refuses absent or substituted selected deadline policy',()=>{
 for(const d of [undefined,null,{...selectedDeadlines,beforePrivateMs:239999},{...selectedDeadlines,beforeSignMs:120001}])
  assert.throws(()=>buildAuthority(profile,bindings,proof(),anchor,now,d));
});

test('producer accounts for both durable writes without refreshing original authority',async(t)=>{
 const directory=await mkdtemp(join(tmpdir(),'sc10-fake-producer-clock-'));
 const c=fundingFixture(2,'dao-budget-sc10-case-profile-v2'),p=await reconcileFundingCampaign(c.options);
 let current=c.saved.now;const created=current;t.mock.method(Date,'now',()=>current);
 const {main}=createPublicHelper({...dependencies,installation:{...installation,publicRoot:directory},
  cli:{...cli,outputNew:async(path,bytes)=>{await cli.outputNew(path,bytes);current+=path.endsWith('/authority.json')?1000:2000;}},
  createRpc:()=>c.options.rpc,checkSetup:async()=>({context:{profile:c.profile,accounts:c.accounts},
   result:{timingPolicy,bindings:c.binding,sixRows:c.profile.funding}})});
 try{
  await mkdir(directory+'/run',{mode:0o700});await writeFile(directory+'/proof.json',encode(p),{mode:0o600});
  const packet=await main(['authority','--proof',directory+'/proof.json','--run-directory',directory+'/run']);
  assert.equal(packet.remainingSeconds,477);
  assert.equal(Date.parse(packet.createdAt),created);assert.equal(Date.parse(packet.expiresAt),created+480000);
  assert.equal(sha(await readFile(packet.authorityPath)),packet.authoritySha256);
  assert.equal(c.saved.loads,0);assert.equal(c.saved.signs,0);assert.equal(c.saved.sends,0);
 }finally{await rm(directory,{recursive:true});}
});

for(const file of ['authority.json','packet.json'])for(const delay of [80000,480000])
 test(`producer stops after ${file} durability consumes ${delay}ms of the original window`,async(t)=>{
  const directory=await mkdtemp(join(tmpdir(),'sc10-fake-durability-expiry-'));
  const c=fundingFixture(2,'dao-budget-sc10-case-profile-v2'),p=await reconcileFundingCampaign(c.options);
  let current=c.saved.now;const created=current;t.mock.method(Date,'now',()=>current);
  const {main}=createPublicHelper({...dependencies,installation:{...installation,publicRoot:directory},
   cli:{...cli,outputNew:async(path,bytes)=>{await cli.outputNew(path,bytes);if(path.endsWith('/'+file))current+=delay;}},
   createRpc:()=>c.options.rpc,checkSetup:async()=>({context:{profile:c.profile,accounts:c.accounts},
    result:{timingPolicy,bindings:c.binding,sixRows:c.profile.funding}})});
  try{
   await mkdir(directory+'/run',{mode:0o700});await writeFile(directory+'/proof.json',encode(p),{mode:0o600});
   await assert.rejects(main(['authority','--proof',directory+'/proof.json','--run-directory',directory+'/run']));
   const retained=JSON.parse(await readFile(directory+'/run/authority.json'));
   assert.equal(Date.parse(retained.createdAt),created);assert.equal(Date.parse(retained.expiresAt),created+480000);
   assert.equal(c.saved.loads,0);assert.equal(c.saved.signs,0);assert.equal(c.saved.sends,0);
  }finally{await rm(directory,{recursive:true});}
 });

test('producer exposes its remaining-path budget rather than only the old 120-second sign floor',()=>{
 const a=buildAuthority(profile,bindings,proof(4),anchor,now,selectedDeadlines);
 assert(a.remainingPathBudget,'A reviewed raw grant must carry the full remaining-path decision');
 assert(requiredFundingRemaining(a,4)>120000);
 const changed=structuredClone(a);changed.remainingPathBudget.persistenceMsPerTransaction=0;
 assert.throws(()=>checkAuthorityTiming(changed,timingPolicy));
 assert.notEqual(sha(encode(changed)),sha(encode(a)));
});

for(const prefix of [0,2,4])test(`producer → actual controller packet validator → engine rejects insufficient first-sign budget at prefix${prefix}`,async()=>{
 const c=fundingFixture(2,'dao-budget-sc10-case-profile-v2');
 while(c.saved.sends<prefix)await executeFundingSegment(await c.grant());
 const p=await reconcileFundingCampaign(c.options);
 const a=buildAuthority(c.profile,c.binding,p,{number:'10',hash:'0x'+'aa'.repeat(32)},c.saved.now,selectedDeadlines),bytes=encode(a);
 const directory=await mkdtemp(join(tmpdir(),'sc10-fake-controller-engine-budget-'));
 try{
  const authorityPath=directory+'/authority.json';await writeFile(authorityPath,bytes,{mode:0o600});
  const packet={authority:a,authorityPath,authoritySha256:sha(bytes),createdAt:a.createdAt,expiresAt:a.expiresAt,
   fromPrefix:a.fromPrefix,toPrefix:a.toPrefix,rows:c.profile.funding.slice(prefix,prefix+2),sixRows:c.profile.funding,
   historySha256:p.historySha256,prefixProofSha256:p.prefixProofSha256};
  const python=spawnSync('/usr/bin/python3',['-I','-B','-c',
   "import json,sys,runpy; ns=runpy.run_path(sys.argv[1]); data=json.load(sys.stdin); ns['check_packet'](data['packet'],data['proof'],400,clock=lambda:ns['epoch'](data['packet']['createdAt'])+1,timing_policy=data['policy']); print('SYNTHETIC_PACKET_VALIDATED_NOT_AUTHORITY')",
   root+'/handoff/sc10-funding-222/dao-sc10-funding-222-controller.py'],
   {input:JSON.stringify({packet,proof:p,policy:timingPolicy}),encoding:'utf8',timeout:5000,env:{PATH:'/usr/bin:/bin',LANG:'C.UTF-8'}});
  assert.equal(python.status,0,python.stderr);assert.equal(python.stdout.trim(),'SYNTHETIC_PACKET_VALIDATED_NOT_AUTHORITY');
  const required=requiredFundingRemaining(a,prefix);assert(required>120001);
  c.saved.onAttempt=async attempt=>{if(attempt.phase==='PRE_SIGN_PERSISTED_GATE')c.saved.now=Date.parse(a.expiresAt)-required;};
  const signed=c.saved.signs,sent=c.saved.sends;
  await assert.rejects(executeFundingSegment({...c.options,authorityBytes:bytes,approvedAuthoritySha256:sha(bytes)}),
   {code:'INSUFFICIENT_FUNDING_REMAINING_PATH'});
  assert.equal(c.saved.signs,signed);assert.equal(c.saved.sends,sent);
 }finally{await rm(directory,{recursive:true});}
});
