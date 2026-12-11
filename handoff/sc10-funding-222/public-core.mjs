import assert from 'node:assert/strict';
import {fundingTiming,checkAuthorityTiming,FUNDING_DEADLINE_ADMISSION} from './funding-timing.mjs';
import {readFile,lstat,mkdir} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomUUID,createHash} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {authorityLifetimeSeconds,profileLifetimeSeconds,PROFILE_TTL480,PROFILE_TTL720,TARGET_AUTHORITY_TTL_SECONDS} from '../../scripts/sc10_authority_policy.mjs';
import {selectedFundingBudget,validateFundingBudget} from '../../scripts/sc10_funding_budget.mjs';
import {SHARED_DEADLINE_FORMAT,SHARED_DEADLINE_AUTHORITY_FORMAT} from '../../scripts/sc10_execution_deadline.mjs';
// Only the guarded public entrypoint constructs this factory in production.
// Tests inject owned public fixtures and known-fake transports, never production overrides.
export function createPublicHelper({installation,cli,engine,createRpc,ENDPOINT,quantity,uint,parsePublicJson,checkSetup}){
const ROOT=installation.root;
const PUBLIC=installation.publicRoot;
const sharedDeadline=installation.format==='sc10-funding-222-approved-installation-v5';
const ttl720=sharedDeadline||installation.format==='sc10-funding-222-approved-installation-v4';
const targetTtl=ttl720?720:TARGET_AUTHORITY_TTL_SECONDS;
const targetProfile=ttl720?PROFILE_TTL720:PROFILE_TTL480;
const targetAuthority=sharedDeadline?SHARED_DEADLINE_AUTHORITY_FORMAT:ttl720?'dao-budget-sc10-funding-segment-authority-v5':'dao-budget-sc10-funding-segment-authority-v4';
const policyPath=sharedDeadline?'dao-sc10-funding-222-ttl720-v6-timing-policy.json':ttl720?'dao-sc10-funding-222-ttl720-timing-policy.json':'dao-sc10-funding-222-timing-policy.json';
const OLD=PUBLIC+'/operational-decisions-20261205T174920Z';
const SETUP=PUBLIC+'/funding-222-public-setup-20261206';
const HEAD=installation.helperSha;
const SOURCE=installation.sourceRoot;
const CAMPAIGN='sc10-new-20261205t083534z-funding-222';
const MAP='9a4fa2624c20d2ff8213428e59a93020dd3ef26e2a1bfb87ace3401d2f2f24ac';
const PROFILE=ttl720?'3acb97c5c39431e8f8049970a132ab930f19c583daeaa0915b42d9bc3eb907df':'71fb2ae71ff4cb23e1ea1cd7cdacaec578c6ca8ef36792633d865a9587ef6a5a';
const CANDIDATE=ROOT+'/docs/evidence/pr88-readiness-preparation/'+(ttl720?'profile-ttl720-candidate.json':'profile-candidate.json');
const BASIS='a73c161636a4a2f277560e13fe60a8b6f78900f1982e1e1917c78deec4209c8e';
const sha=x=>createHash('sha256').update(x).digest('hex');
const encode=x=>Buffer.from(JSON.stringify(x,null,2)+'\n');
const paths=Object.fromEntries(['accounts','case-profile','basis-report','artifact-provenance','simulation-manifest'].map(k=>[k,SETUP+'/'+k+'.json']));
const baseArgs=['--profile',CANDIDATE,'--accounts',paths.accounts,'--approve-profile-sha256',PROFILE,'--approve-accounts-sha256',MAP,'--source-root',SOURCE];
async function check(){
 assert.equal(process.version,'v24.15.0'); cli.verifyHelper(HEAD);
 assert.equal(JSON.parse(await readFile(ROOT+'/node_modules/ethers/package.json')).version,'6.17.0');
 const manifest=parsePublicJson(await cli.readPublic(OLD+'/funding-offline-handoff.json'));
 assert.deepEqual(Object.keys(manifest.files).sort(),Object.keys(paths).map(key=>key+'.json').sort());
 for(const [name,entry]of Object.entries(manifest.files))assert.equal(sha(await cli.readPublic(SETUP+'/'+name)),entry.sha256);
 assert.equal(sha(await cli.readPublic(paths['basis-report'])),BASIS);
 const args=Object.fromEntries(Array.from({length:baseArgs.length/2},(_,i)=>baseArgs.slice(i*2,i*2+2)));
 const {input,context}=await cli.common(args);
 const timingPolicy=parsePublicJson(await cli.readPublic(ROOT+'/handoff/sc10-funding-222/'+policyPath));
 fundingTiming(timingPolicy);
 assert.equal(timingPolicy.format,sharedDeadline?'sc10-funding-222-timing-policy-v6':ttl720?'sc10-funding-222-timing-policy-v5':'sc10-funding-222-timing-policy-v4');
 for(const [key,value]of Object.entries({caseId:context.profile.caseId,campaignId:CAMPAIGN,profileSha256:PROFILE,accountsSha256:MAP,basisSha256:BASIS,deploymentSource:context.profile.deploymentSource}))assert.equal(timingPolicy[key],value);
 requireTargetProfile(context.profile);
 assert.equal(context.profileSha256,PROFILE); assert.equal(context.accountsSha256,MAP);
 const bindings={caseId:context.profile.caseId,campaignId:CAMPAIGN,profileSha256:PROFILE,accountsSha256:MAP,deploymentSource:context.profile.deploymentSource,helperSha:HEAD,deployer:context.accounts.deployer,segmentSize:2,stage:'FUNDING',chainId:'11155111'};
 return {input,context,result:{timingPolicy,status:'PUBLIC_SETUP_VALID_NOT_AUTHORITY',cli:ROOT+'/scripts/sc10_funding_continuation_cli.mjs',commonArgs:[...baseArgs,'--campaign-id',CAMPAIGN,'--segment-size','2','--approve-helper-head',HEAD],campaignId:CAMPAIGN,bindings,sixRows:context.profile.funding,inputpaths:{profile:CANDIDATE,accounts:paths.accounts,basis:paths['basis-report'],...paths},node:process.version,ethers:'6.17.0',sourceArtifacts:'VERIFIED_BY_PINNED_COMMON',setupDirectory:SETUP}};
}
function validateProof(proof,bindings){
 assert.equal(proof.status,'PREFIX_K2_REVIEWABLE'); assert([0,1,2,3,4,5].includes(proof.confirmedPrefix));
 assert.equal(proof.canSign,false);assert.equal(proof.canSend,false);assert.equal(proof.canResume,false);
 assert.match(proof.historySha256,/^[a-f0-9]{64}$/);assert.equal(proof.records.length,proof.confirmedPrefix);
 assert.equal(proof.prefixProofSha256,sha(JSON.stringify({...bindings,records:proof.records,initialBalancesWei:proof.initialBalancesWei})));
 assert(proof.proof?.balancesWei); return Math.min(6,(Math.floor(proof.confirmedPrefix/2)+1)*2);
}
function requireTargetProfile(profile){
 assert.equal(profile.format,targetProfile,'New funding authority requires the separately reviewed TTL'+targetTtl+' profile binding');
 assert.equal(profile.policy.ttlSeconds,targetTtl);
}
function authorityFields(profile,bindings,proof,anchor,now,format,ttl,sessionId){
 const toPrefix=validateProof(proof,bindings); const {deployer,chainId,...bound}=bindings;
 return {format,...bound,owner:profile.owner,sessionId,createdAt:new Date(now).toISOString(),expiresAt:new Date(now+ttl*1000).toISOString(),maxAgeSeconds:ttl,feeCapWei:profile.policy.feeCapWei,fundingOutflowCapWei:profile.fundingOutflowCapWei,totalBudgetWei:profile.totalBudgetWei,anchor,custodyExclusiveUse:'CONFIRMED_BY_OWNER',backup:'CONFIRMED_BY_OWNER',fromPrefix:proof.confirmedPrefix,toPrefix,historySha256:proof.historySha256,prefixProofSha256:proof.prefixProofSha256};
}
function buildAuthority(profile,bindings,proof,anchor,now=Date.now(),deadlineAdmission){
 requireTargetProfile(profile);
 assert.deepEqual(deadlineAdmission,FUNDING_DEADLINE_ADMISSION,'New funding authority requires the exact selected deadline policy');
 const a=authorityFields(profile,bindings,proof,anchor,now,targetAuthority,targetTtl,'human-'+randomUUID());
 a.deadlineAdmission=structuredClone(deadlineAdmission);
 a.remainingPathBudget=selectedFundingBudget(a.fromPrefix,a.toPrefix);
 if(sharedDeadline)a.sharedDeadline={format:SHARED_DEADLINE_FORMAT,expiresAt:a.expiresAt};
 return a;
}
function validateDeadline(value){
 const fields=['beforeClaimMs','beforePrivateMs','beforeSignMs','beforeDispatchMs'];
 assert.deepEqual(Object.keys(value).sort(),['format',...fields].sort());
 assert.equal(value.format,'dao-budget-sc10-deadline-admission-v1');
 assert(fields.every((field,index)=>Number.isSafeInteger(value[field])&&value[field]>0&&value[field]<=300000&&(!index||value[field]<=value[fields[index-1]])));
}
function validateAuthority(a,profile,bindings,proof,minimum=0,now=Date.now()){
 if(sharedDeadline)assert.equal(a.format,SHARED_DEADLINE_AUTHORITY_FORMAT);
 else assert.notEqual(a.format,SHARED_DEADLINE_AUTHORITY_FORMAT);
 assert(['dao-budget-sc10-funding-segment-authority-v1','dao-budget-sc10-funding-segment-authority-v2','dao-budget-sc10-funding-segment-authority-v3','dao-budget-sc10-funding-segment-authority-v4','dao-budget-sc10-funding-segment-authority-v5',SHARED_DEADLINE_AUTHORITY_FORMAT].includes(a.format));
 const ttl=authorityLifetimeSeconds(a.format);
 assert.equal(profileLifetimeSeconds(profile.format),ttl);assert.equal(profile.policy.ttlSeconds,ttl);
 assert.equal(typeof a.createdAt,'string');assert.equal(typeof a.expiresAt,'string');
 assert.match(a.sessionId,/^[A-Za-z0-9_-]{1,128}$/);
 const expected=authorityFields(profile,bindings,proof,a.anchor,Date.parse(a.createdAt),a.format,ttl,a.sessionId);
 if(sharedDeadline||['dao-budget-sc10-funding-segment-authority-v2','dao-budget-sc10-funding-segment-authority-v4','dao-budget-sc10-funding-segment-authority-v5'].includes(a.format)||(a.format==='dao-budget-sc10-funding-segment-authority-v3'&&Object.hasOwn(a,'deadlineAdmission'))){
  validateDeadline(a.deadlineAdmission);expected.deadlineAdmission=a.deadlineAdmission;
 }
 if(sharedDeadline||['dao-budget-sc10-funding-segment-authority-v4','dao-budget-sc10-funding-segment-authority-v5'].includes(a.format)){
  validateFundingBudget(a.remainingPathBudget,a.fromPrefix,a.toPrefix);
  expected.remainingPathBudget=a.remainingPathBudget;
 }
 if(sharedDeadline){
  assert.deepEqual(a.deadlineAdmission,FUNDING_DEADLINE_ADMISSION);
  expected.sharedDeadline={format:SHARED_DEADLINE_FORMAT,expiresAt:expected.expiresAt};
 }
 assert.deepEqual(a,expected);assert(/^\d+$/.test(a.anchor.number));assert.match(a.anchor.hash,/^0x[0-9a-fA-F]{64}$/);
 const remaining=(Date.parse(a.expiresAt)-now)/1000;assert(Number.isFinite(minimum)&&minimum>=0&&minimum<ttl);assert(Number.isFinite(now)&&now>=Date.parse(a.createdAt)&&remaining>minimum);return remaining;
}
function readonlyTransport(log=[]){
 const transport=createRpc(ENDPOINT); const allowed=new Set(['eth_chainId','eth_blockNumber','eth_getBlockByNumber','eth_getBlockByHash','eth_getTransactionByHash','eth_getTransactionReceipt','eth_getBalance','eth_getTransactionCount','eth_getCode','eth_getStorageAt','eth_getLogs','eth_call','eth_gasPrice','eth_estimateGas']);
 return async(method,params=[])=>{assert(allowed.has(method),'MUTATION_DENIED');const start=performance.now();const entry={time:new Date().toISOString(),method,params};try{const result=await transport(method,params);Object.assign(entry,{result,milliseconds:performance.now()-start});return result;}catch(e){Object.assign(entry,{error:String(e),milliseconds:performance.now()-start});throw e;}finally{log.push(entry);}};
}
async function publicGate(context,proof,rpc,anchor){
 assert.equal(quantity(await rpc('eth_chainId')),11155111n);
 const height=quantity(await rpc('eth_blockNumber')); const number=anchor?uint(anchor.number):height-2n;
 assert(height>=number+2n); const block=await rpc('eth_getBlockByNumber',['0x'+number.toString(16),false]);assert(block&&quantity(block.number)===number);if(anchor)assert.equal(block.hash.toLowerCase(),anchor.hash.toLowerCase());
 for(const [role,address]of Object.entries(context.accounts))for(const tag of ['latest','pending']){
 assert.equal(await rpc('eth_getCode',[address,tag]),'0x');
 assert.equal(quantity(await rpc('eth_getTransactionCount',[address,tag])),uint(context.profile.initialNonces[role])+(role==='deployer'?BigInt(proof.confirmedPrefix):0n));
 assert.equal(quantity(await rpc('eth_getBalance',[address,tag])),uint(proof.proof.balancesWei[role]));}
 for(const creation of context.profile.creates)for(const tag of ['latest','pending']){assert.equal(await rpc('eth_getCode',[creation.address,tag]),'0x');assert.equal(quantity(await rpc('eth_getTransactionCount',[creation.address,tag])),0n);assert.equal(quantity(await rpc('eth_getBalance',[creation.address,tag])),0n);}
 const quote=quantity(await rpc('eth_gasPrice'));const pending=await rpc('eth_getBlockByNumber',['pending',false]);const floor=(quantity(pending.baseFeePerGas)*9n+7n)/8n;const price=quote>floor?quote:floor;assert(price>0n&&price<=uint(context.profile.policy.feeCapWei));
 const estimates=[];for(const row of context.profile.funding.slice(proof.confirmedPrefix,Math.min(6,(Math.floor(proof.confirmedPrefix/2)+1)*2))){const estimate=quantity(await rpc('eth_estimateGas',[{from:row.from,to:row.to,data:row.data,value:'0x'+uint(row.valueWei).toString(16),nonce:'0x'+uint(row.nonce).toString(16),gasPrice:'0x'+price.toString(16)},'pending']));assert(estimate>0n&&(estimate*120n+99n)/100n<=uint(row.gasLimit));const admission=await rpc('eth_getBlockByNumber',['pending',false]);assert(quantity(admission.gasLimit)>=uint(row.gasLimit)&&quantity(admission.baseFeePerGas)<=price);estimates.push({operationId:row.id,estimate:String(estimate),gasLimit:row.gasLimit});}
 return {anchor:{number:String(number),hash:block.hash},gasPriceWei:String(price),estimates};
}
async function packet(a,authorityPath,authoritySha256,proofBytes,result,remainingSeconds,preflight){return {authorityPath,authoritySha256,createdAt:a.createdAt,expiresAt:a.expiresAt,fromPrefix:a.fromPrefix,toPrefix:a.toPrefix,remainingSeconds,authority:a,rows:result.sixRows.slice(a.fromPrefix,a.toPrefix),sixRows:result.sixRows,bindings:result.bindings,caps:{feeCapWei:a.feeCapWei,fundingOutflowCapWei:a.fundingOutflowCapWei,totalBudgetWei:a.totalBudgetWei},proofSha256:sha(proofBytes),historySha256:a.historySha256,prefixProofSha256:a.prefixProofSha256,preflight};}
async function main(argv){
 const [command,...rest]=argv;const flags={};assert.equal(rest.length%2,0);for(let i=0;i<rest.length;i+=2){assert(!Object.hasOwn(flags,rest[i]));flags[rest[i]]=rest[i+1];}
 const allowed={check:[],authority:['--proof','--run-directory'],verify:['--authority','--proof','--minimum-seconds'],measure:[]};assert(Object.hasOwn(allowed,command));assert.deepEqual(Object.keys(flags).sort(),allowed[command].sort());
 const {input,context,result}=await (checkSetup??check)();if(command==='check')return result;
 if(command==='measure')return measure(input,context,result);
 const proofPath=flags['--proof'];assert(resolve(proofPath)===proofPath&&proofPath.startsWith(PUBLIC+'/'));
 const proofBytes=await cli.readPublic(proofPath);const proof=parsePublicJson(proofBytes);validateProof(proof,result.bindings);
 assert(!proof.planningOnly,'PLANNING_PROOF_NOT_AUTHORITY');
 if(command==='authority'){
 requireTargetProfile(context.profile);const timing=fundingTiming(result.timingPolicy);const rpc=readonlyTransport();
 const directory=flags['--run-directory'];assert(resolve(directory)===directory&&directory.startsWith(PUBLIC+'/'));const s=await lstat(directory);assert(s.isDirectory()&&!s.isSymbolicLink()&&s.uid===process.getuid()&&(s.mode&0o777)===0o700);
 const preflight=await publicGate(context,proof,rpc);const a=buildAuthority(context.profile,result.bindings,proof,preflight.anchor,Date.now(),timing.deadlineAdmission);
 checkAuthorityTiming(a,result.timingPolicy);const bytes=encode(a);const path=join(directory,'authority.json');await cli.outputNew(path,bytes);
 const remaining=validateAuthority(a,context.profile,result.bindings,proof,timing.minimumSecondsBeforeExecute);
 const p=await packet(a,path,sha(bytes),proofBytes,result,remaining,preflight);
 await cli.outputNew(join(directory,'packet.json'),encode(p));
 // Persistence consumes the original window; never return a freshly reset TTL.
 p.remainingSeconds=validateAuthority(a,context.profile,result.bindings,proof,timing.minimumSecondsBeforeExecute);
 return p;
 }
 const path=flags['--authority'];assert(resolve(path)===path&&path.startsWith(PUBLIC+'/'));
 const bytes=await cli.readPublic(path);const a=parsePublicJson(bytes);const retained=parsePublicJson(await cli.readPublic(join(resolve(path,'..'),'packet.json')));assert.equal(retained.authoritySha256,sha(bytes));assert.equal(retained.authorityPath,path);assert.deepEqual(retained.authority,a);
 assert.equal(retained.proofSha256,sha(proofBytes));assert.deepEqual(retained.bindings,result.bindings);
 checkAuthorityTiming(a,result.timingPolicy);
 const remaining=validateAuthority(a,context.profile,result.bindings,proof,Number(flags['--minimum-seconds']));return packet(a,path,sha(bytes),proofBytes,result,remaining,{status:'OFFLINE_ONLY_NOT_FRESH_PUBLIC_STATE',executionGate:sharedDeadline?'Reviewed executeFundingSharedDeadlineSegment must revalidate retained history/public proof and physical durability under the same original shared deadline':'Reviewed executeFundingSegment must revalidate history/public proof and post-persistence gates before private input'});
}
async function measure(input,context,result){
 const log=[],rpc=readonlyTransport(log),samples=[];
 for(let i=0;i<2;i++){const start=performance.now(),offset=log.length;const proof=await engine.reconcileFundingCampaign({...input,campaignId:CAMPAIGN,helperSha:HEAD,segmentSize:2,rpc,store:{readHistory:async()=>[],claim:async()=>{throw Error('PLANNING_STORE_CANNOT_CLAIM');}}});const sample={planningOnly:true,assumption:'EMPTY_HISTORY_NOT_ACTUAL_LEDGER_READINESS',proof,milliseconds:performance.now()-start,calls:log.length-offset};if(proof.status==='PREFIX_K2_REVIEWABLE'){const t=performance.now(),n=log.length;try{sample.preflight=await publicGate(context,proof,rpc); }catch(e){sample.preflightError=String(e);}sample.preflightMilliseconds=performance.now()-t;sample.preflightCalls=log.length-n;}samples.push(sample);}
 const h=quantity(await rpc('eth_blockNumber'));const anchor=await rpc('eth_getBlockByNumber',['0x'+(h-2n).toString(16),false]);
 const report={format:'sc10-public-planning-overhead-v1',time:new Date().toISOString(),source:result.bindings.deploymentSource,helperHead:HEAD,helperFileSha256:sha(await readFile(fileURLToPath(import.meta.url))),bindings:result.bindings,canonicalAnchor:{number:String(h-2n),hash:anchor.hash},planningOnly:true,actualLedgerReadiness:'UNKNOWN_NOT_READ',samples,futurePrefix2:{actualOverhead:'UNKNOWN',conservativeModeledCalls:300},futurePrefix4:{actualOverhead:'UNKNOWN',conservativeModeledCalls:450},model:'Planning envelope only: serial calls times observed maximum call latency; includes conservative repeated receipt/anchor observations, NOT measured future proof. No human/unlock/sign/fsync time measured.',maximumCallMilliseconds:Math.max(...log.map(x=>x.milliseconds)),unmeasured:['HUMAN review','unlock','sign','fsync','actual retained history proof'],requestCount:log.length};
 report.sourceDerivedCallModel={actorPass:84,initialPrefix0Proof:200,baselinePrefix0Proof:116,retainedPrefix2Proof:143,retainedPrefix4Proof:171,gatePrefix0:124,gatePrefix2:151,gatePrefix4:179,receiptCanonicalProof:5,beforePrivateInput:{prefix0:200+4+1+2*124,prefix2:143+4+2*151,prefix4:171+4+2*179},afterPrivateBeforeSecondSend:{prefix0:4*124+4*129+20+8,prefix2:4*151+4*156+20+8,prefix4:4*179+4*184+20+8},derivation:'actors=9*6+5*2*3; retained proof=create30+chain4*history+anchoredBalance1+receipt5*prefix*2+actors84+chain4*history. Gate adds chain4+fee2+estimate2; first new K2 row adds receipt5 to four second-row gates. Row extras are20 fee/estimate calls and8 signed-tail checks across two rows. Wrapper reconcile/producer RPC occur before TTL; after typed hash verify is OFFLINE. Engine initial chain4, prefix0 anchored balance1, initial proof and two postpersist gates remain inside TTL.',notes:'Excludes polling, human review, unlock/sign/fsync. No engine execution measured; future retained-history proofs UNMEASURED.'};
 report.futurePrefix2={actualOverhead:'UNKNOWN_UNMEASURED',sourceDerivedReconcileProofCalls:143};report.futurePrefix4={actualOverhead:'UNKNOWN_UNMEASURED',sourceDerivedReconcileProofCalls:171};
 const latencies=log.map(x=>x.milliseconds).sort((a,b)=>a-b);report.meanCallMilliseconds=latencies.reduce((a,b)=>a+b,0)/latencies.length;report.empiricalP95CallMilliseconds=latencies[Math.ceil(.95*latencies.length)-1];
 report.conservativeExpiryRpcEnvelope=Object.fromEntries([['prefix0',1497],['prefix2',1709],['prefix4',2017]].map(([prefix,calls])=>[prefix,{calls,includesExtraCallAllowance:4,secondsAtObservedMean:calls*report.meanCallMilliseconds/1000,secondsAtEmpiricalP95Stress:calls*report.empiricalP95CallMilliseconds/1000,secondsAtObservedMaximum:calls*report.maximumCallMilliseconds/1000,actualExecutionMeasured:false}]));
 const directory=SETUP+'/measurement-'+new Date().toISOString().replace(/[:.]/g,'-');await mkdir(directory,{mode:0o700});
 const files={'requests.json':encode(log),'report.json':encode(report),'helper-source.mjs':await readFile(fileURLToPath(import.meta.url))};
 for(const [name,bytes]of Object.entries(files))await cli.outputNew(directory+'/'+name,bytes);
 await cli.outputNew(directory+'/SHA256SUMS',Buffer.from(Object.entries(files).map(([name,bytes])=>sha(bytes)+'  '+name+'\n').join('')));
 return {...report,directory};
}
return {check,main,validateProof,buildAuthority,validateAuthority,readonlyTransport,publicGate,sha,SETUP};
}
