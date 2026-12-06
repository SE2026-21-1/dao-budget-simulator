// Independent TV1 experiment. Known-public test keys; owned Anvil only; no operational inputs.
import assert from 'node:assert/strict';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {performance} from 'node:perf_hooks';
const candidate=process.env.TV1_CANDIDATE_ROOT;
assert(candidate && process.env.SC10_CASE_SOURCE_ROOT, 'Explicit disposable source roots required');
const mod=p=>import(pathToFileURL(join(candidate,p)));
const {Wallet,Interface,id,toQuantity}=await import(pathToFileURL(join(candidate,'node_modules/ethers/lib.esm/index.js')));
const {createOwnedCaseFork,buildSyntheticCase,SOURCE_ROOT}=await mod('tests/helpers/sc10-case-fork.mjs');
const {executeCaseStage,reconcileCaseStage,inspectCaseAttempt}=await mod('scripts/sc10_case_execution.mjs');
const {createSyntheticCaseReservations}=await mod('scripts/sc10_case_journal.mjs');
const {auditCaseBootstrapPrefix}=await mod('scripts/sc10_case_bootstrap.mjs');
const {SOURCE,sha256}=await mod('scripts/sc10_case_profile.mjs');
const {waitConfirmed}=await mod('scripts/governance_sepolia.mjs');
const {readIndependent}=await mod('scripts/sc10_independent_reads.mjs');
const out=resolve(process.env.TV1_OUTPUT ?? 'docs/evidence/tv1-architecture-evaluation-20261206');
await mkdir(out,{recursive:true});
const encode=x=>Buffer.from(JSON.stringify(x,null,2)+'\n');
const save=(name,x)=>writeFile(join(out,name),encode(x));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const report={classification:'INDEPENDENT_SYNTHETIC_OWNED_ANVIL_NOT_SEPOLIA_ACCEPTANCE',startedAt:new Date().toISOString(),candidate:'af404140284290a35d4bdcca6edc6fd64ad28107',deployment:SOURCE,phases:[],proofs:[],faults:[],history:[],fees:[],transport:[],limits:['Accelerated mining; no real inclusion guarantee','Known-public deterministic test keys only','No real human review/unlock cost measured','Synthetic estimates reuse recorded source bounds plus explicit fixture headroom']};
let fork,fixture,active='setup';
const counters=new Map();
function counter(label){if(!counters.has(label))counters.set(label,{calls:0,methods:{},rpcMs:0,maxInflight:0,inflight:0});return counters.get(label);}
async function rpc(method,params=[]){const c=counter(active);c.calls++;c.methods[method]=(c.methods[method]??0)+1;c.maxInflight=Math.max(c.maxInflight,++c.inflight);const t=performance.now();try{return await fork.rpc(method,params);}finally{c.rpcMs+=performance.now()-t;c.inflight--;}}
async function measured(label,fn){const previous=active;active=label;const t=performance.now();try{const result=await fn();return {result,elapsedMs:performance.now()-t,...structuredClone(counter(label))};}finally{active=previous;}}
const audit=options=>auditCaseBootstrapPrefix({...options,root:SOURCE_ROOT});
const helperSha=sha256(await readFile(join(candidate,'scripts/sc10_case_execution.mjs')));
async function stage(name,stage,prerequisite,fault){
 const dir=join(fork.directory,name);await mkdir(dir,{mode:0o700});
 const journalPath=join(dir,'journal.json');
 const reservations=await createSyntheticCaseReservations({ledgerDirectory:join(dir,'ledger'),journalPath,inputPaths:['synthetic-profile.json','synthetic-accounts.json','synthetic-basis.json'].map(p=>join(fork.directory,p)),caseId:fixture.profile.caseId,profileSha256:fixture.context.profileSha256,deployer:fixture.accounts.deployer,stage});
 const now=Date.now();let clock=now,latest,attempt,signs=0,sends=0,loads=0,writes=0,persistMs=0,signMs=0,injected=false;
 const timing=[],prefixes=[];
 const block=await rpc('eth_getBlockByNumber',[toQuantity(BigInt(await rpc('eth_blockNumber'))-2n),false]);
 const prerequisiteJournalBytes=prerequisite?encode(prerequisite):undefined;
 const approvedPrerequisiteJournalSha256=prerequisiteJournalBytes?sha256(prerequisiteJournalBytes):undefined;
 const authorityBytes=encode({format:'dao-budget-sc10-case-authority-v1',caseId:fixture.profile.caseId,profileSha256:fixture.context.profileSha256,accountsSha256:fixture.context.accountsSha256,deploymentSource:SOURCE,helperSha,owner:fixture.profile.owner,stage,sessionId:name,createdAt:new Date(now).toISOString(),expiresAt:new Date(now+300000).toISOString(),maxAgeSeconds:300,feeCapWei:fixture.profile.policy.feeCapWei,fundingOutflowCapWei:fixture.profile.fundingOutflowCapWei,totalBudgetWei:fixture.profile.totalBudgetWei,anchor:{number:String(BigInt(block.number)),hash:block.hash},custodyExclusiveUse:'CONFIRMED_BY_OWNER',backup:'CONFIRMED_BY_OWNER',...(stage==='BOOTSTRAP'?{sixSignerTrust:'CONFIRMED_BY_OWNER'}:{}),prerequisiteJournalSha256:approvedPrerequisiteJournalSha256??null});
 fork.beginScenario(name,async signed=>{assert(Object.values(fixture.wallets).some(w=>w.address===signed.from));const j=JSON.parse(await readFile(journalPath));assert.equal(j.records.at(-1).status,'SIGNED');assert.equal(j.records.at(-1).transactionHash,signed.hash);});
 const runRpc=async(method,params=[])=>{
  if(fault==='rate-limit'&&!injected&&method==='eth_getBalance'){injected=true;throw new Error('INJECTED_HTTP_429');}
  if(fault==='network-before-private'&&!injected&&method==='eth_getCode'){injected=true;throw new Error('INJECTED_ECONNRESET');}
  if(fault==='gas'&&signs&&method==='eth_estimateGas')return toQuantity(BigInt(fixture.profile.funding[0].gasLimit)+1n);
  if(method==='eth_sendRawTransaction'){
   if(fault==='unknown-submission')throw new Error('INJECTED_DISCONNECT_BEFORE_ACCEPTANCE');
   const result=await rpc(method,params);sends++;timing.push({kind:'send',operation:sends,elapsedMs:performance.now()-start});
   if(fault==='lost-response')throw new Error('INJECTED_LOST_RESPONSE_AFTER_ACCEPTANCE');
   return result;
  }
  if(fault==='receipt-timeout'&&sends&&method==='eth_getTransactionReceipt')return null;
  return rpc(method,params);
 };
 const input={...fixture.approval,authorityBytes,approvedAuthoritySha256:sha256(authorityBytes),stage,helperSha,prerequisiteJournalBytes,approvedPrerequisiteJournalSha256,clock:()=>fault?clock:Date.now(),bootstrapAudit:audit,confirmationOptions:{pollMs:1,timeoutMs:60},rpc:runRpc,
 reserveAttempt:async()=>{const persist=await reservations.reserveAttempt();return async value=>{const t=performance.now();await persist(value);persistMs+=performance.now()-t;attempt=value;if(fault==='loading-signer-expiry'&&value.phase==='LOADING_SIGNER')clock=now+300000;};},
 reserveJournal:async()=>{if(fault==='pre-journal')throw new Error('INJECTED_PRE_JOURNAL');const persist=await reservations.reserveJournal();return async value=>{const t=performance.now();await persist(value);persistMs+=performance.now()-t;writes++;latest=value;const n=value.records.filter(r=>r.status==='CONFIRMED_K2').length;if(value.records.at(-1)?.status==='CONFIRMED_K2')timing.push({kind:'confirmed',operation:n,elapsedMs:performance.now()-start});};},
 loadSigner:async()=>{loads++;assert(attempt.attemptPopulated&&attempt.journalPopulated);return async unsigned=>{signs++;const w=Object.values(fixture.wallets).find(w=>w.address===unsigned.from);assert(w);const t=performance.now();const raw=await w.signTransaction(unsigned);signMs+=performance.now()-t;if(fault==='post-sign')throw new Error('INJECTED_POST_SIGN');if(fault==='expiry')clock=now+300001;if(fault==='fee')await rpc('anvil_setNextBlockBaseFeePerGas',[toQuantity(500000001n)]);return raw;};}};
 const start=performance.now();let result,error;
 const previous=active;active=name;
 try{result=await executeCaseStage(input);}catch(e){error=e;}
 const elapsedMs=performance.now()-start;
 active=previous;
 const stats={name,stage,elapsedMs,signs,sends,loads,writes,persistMs,signMs,timing,prefixes,...structuredClone(counter(name))};
 if(error){let reconciliation;if(latest){const p=await measured(`${name}-reconcile`,()=>reconcileCaseStage({...fixture.approval,stage,journalBytes:encode(latest),approvedJournalSha256:sha256(encode(latest)),rpc,bootstrapAudit:audit}));reconciliation={status:p.result.status,confirmedPrefix:p.result.confirmedPrefix,errorCode:p.result.errorCode,elapsedMs:p.elapsedMs,calls:p.calls};}else if(attempt){reconciliation=inspectCaseAttempt({...fixture.approval,stage,attemptBytes:encode(attempt),approvedAttemptSha256:sha256(encode(attempt))});}
  const before={signs,sends,loads};await assert.rejects(executeCaseStage(input));assert.deepEqual({signs,sends,loads},before);
  return {stats,error:{code:error.code,message:error.message,evidence:error.failureEvidence},reconciliation};
 }
 await save(`${name}-journal.json`,result);
 console.log(JSON.stringify({phase:name,status:result.status,elapsedMs,signs,sends}));
 return {stats,result};
}
try{
 fork=await createOwnedCaseFork({allowRPCReadOnly:true});report.forkEvidence=fork.directory;report.anchor=fork.anchor;
 fixture=await buildSyntheticCase(fork);await save('synthetic-profile.json',fixture.profile);await save('artifact-provenance.json',fixture.source.provenance);
 report.syntheticBudget={totalBudgetWei:fixture.profile.totalBudgetWei,fundingOutflowCapWei:fixture.profile.fundingOutflowCapWei};
 const initial=await fork.snapshot();
 const funded=await stage('funding','FUNDING');assert.equal(funded.result?.status,'FUNDED_K2');report.phases.push(funded.stats);await save('results.partial.json',report);
 const boot=await stage('bootstrap','BOOTSTRAP',funded.result);assert.equal(boot.result?.status,'BOOTSTRAP_K2',JSON.stringify(boot.error));report.phases.push(boot.stats);await save('results.partial.json',report);
 const baseline=await fork.snapshot();
 // Re-proof the exact same complete journal as unrelated canonical history grows.
 const noise=new Wallet(id('TV1_PUBLIC_NOISE_TEST_KEY_ONLY'));await rpc('anvil_setBalance',[noise.address,toQuantity(10n**18n)]);let noiseNonce=0;
 fork.beginScenario('unrelated-traffic',async tx=>assert.equal(tx.from,noise.address));
 for(const n of [0,10,50]){
  while(noiseNonce<n){await rpc('eth_sendRawTransaction',[await noise.signTransaction({type:0,chainId:11155111,nonce:noiseNonce++,to:noise.address,value:0,gasLimit:21000,gasPrice:500000000})]);}
  const m=await measured(`history-${n}`,()=>reconcileCaseStage({...fixture.approval,stage:'BOOTSTRAP',journalBytes:encode(boot.result),approvedJournalSha256:sha256(encode(boot.result)),rpc,bootstrapAudit:audit}));assert.equal(m.result.status,'COMPLETE_K2');report.history.push({unrelatedTransactions:n,status:m.result.status,elapsedMs:m.elapsedMs,calls:m.calls,methods:m.methods});
 }
 assert.equal(await fork.revert(baseline),true);
 // Exactly seven governance operations from the profile, with unchanged clock parameters.
 const gov=new Interface(fixture.source.artifacts.Governor.abi),bud=new Interface(fixture.source.artifacts.BUD.abi);
 const contracts=fixture.profile.manifestTemplate.contracts;
 const call=async(key,method,args=[],tag='latest')=>new Interface(fixture.source.artifacts[key].abi).decodeFunctionResult(method,await rpc('eth_call',[{to:contracts[key].address,data:new Interface(fixture.source.artifacts[key].abi).encodeFunctionData(method,args)},tag]));
 const proposal0=gov.parseTransaction({data:fixture.profile.demo[0].data});const proposal1=gov.parseTransaction({data:fixture.profile.demo[5].data});
 const pid0=(await call('Governor','hashProposal',[proposal0.args[0],proposal0.args[1],proposal0.args[2],id(proposal0.args[3])]))[0];
 const pid1=(await call('Governor','hashProposal',[proposal1.args[0],proposal1.args[1],proposal1.args[2],id(proposal1.args[3])]))[0];
 const advance=async timestamp=>{const head=await rpc('eth_getBlockByNumber',['latest',false]);const delta=BigInt(timestamp)-BigInt(head.timestamp);if(delta>0n)await rpc('evm_mine',[Number(timestamp)]);};
 const demoRows=[];fork.beginScenario('governance-demo',async tx=>assert(Object.values(fixture.wallets).some(w=>w.address===tx.from)));
 const demoMeasured=await measured('governance-demo',async()=>{
  for(let i=0;i<7;i++){
   if(i===1)await advance(BigInt((await call('Governor','proposalSnapshot',[pid0]))[0])+1n);
   if(i===3)await advance(BigInt((await call('Governor','proposalDeadline',[pid0]))[0])+1n);
   if(i===4)await advance(BigInt((await call('Governor','proposalEta',[pid0]))[0]));
   if(i===6)await advance(BigInt((await call('Governor','proposalSnapshot',[pid1]))[0])+1n);
   const op=fixture.profile.demo[i],t=performance.now(),price=BigInt(await rpc('eth_gasPrice'));
   const estimate=BigInt(await rpc('eth_estimateGas',[{from:op.from,to:op.to,data:op.data,value:'0x0'},'pending']));assert((estimate*120n+99n)/100n<=BigInt(op.gasLimit));
   const wallet=fixture.wallets[op.role];const raw=await wallet.signTransaction({type:0,chainId:11155111,nonce:Number(op.nonce),to:op.to,data:op.data,value:0,gasLimit:BigInt(op.gasLimit),gasPrice:price});
   const hash=await rpc('eth_sendRawTransaction',[raw]);const receipt=await waitConfirmed(rpc,hash,{pollMs:1,timeoutMs:1000});
   demoRows.push({index:i+1,label:op.label,hash,receipt,estimate:String(estimate),elapsedMs:performance.now()-t});
  }
  await advance(BigInt((await call('Governor','proposalDeadline',[pid1]))[0])+1n);await rpc('anvil_mine',['0x2']);
  assert.equal(String((await call('Governor','state',[pid0]))[0]),'7');assert.equal(String((await call('Governor','state',[pid1]))[0]),'3');
  assert.equal(String((await call('BUD','balanceOf',[contracts.Treasury.address]))[0]),String(9000n*10n**18n));
  assert.equal(String((await call('BUD','balanceOf',[fixture.accounts.recipient]))[0]),String(1000n*10n**18n));
 });
 report.phases.push({name:'governance-demo',elapsedMs:demoMeasured.elapsedMs,calls:demoMeasured.calls,methods:demoMeasured.methods,rows:demoRows});
 report.finalState={executedProposal:String(pid0),defeatedProposal:String(pid1),treasuryBud:'9000000000000000000000',recipientBud:'1000000000000000000000'};
 report.gas=[];
 for(const [stage,journal]of [['FUNDING',funded.result],['BOOTSTRAP',boot.result]])for(const record of journal.records)report.gas.push({stage,operationId:record.operationId,gasLimit:record.unsigned.gasLimit,gasUsed:String(BigInt(record.receipt.gasUsed)),effectiveGasPriceWei:String(BigInt(record.receipt.effectiveGasPrice))});
 for(const row of demoRows)report.gas.push({stage:'DEMO',operationId:row.label,gasLimit:fixture.profile.demo[row.index-1].gasLimit,gasUsed:String(BigInt(row.receipt.gasUsed)),effectiveGasPriceWei:String(BigInt(row.receipt.effectiveGasPrice))});
 // Real local reorg: the confirmed bootstrap transactions disappear, not just mocked RPC data.
 assert.equal(await fork.revert(initial),true);
 const reorg=await measured('reorg',()=>reconcileCaseStage({...fixture.approval,stage:'BOOTSTRAP',journalBytes:encode(boot.result),approvedJournalSha256:sha256(encode(boot.result)),rpc,bootstrapAudit:audit}));assert.equal(reorg.result.status,'BLOCKED');report.faults.push({fault:'real-local-reorg',status:reorg.result.status,errorCode:reorg.result.errorCode,calls:reorg.calls});
 for(const fault of ['pre-journal','loading-signer-expiry','post-sign','expiry','gas','fee','rate-limit','network-before-private','unknown-submission','lost-response','receipt-timeout']){
  const snapshot=await fork.snapshot();const result=await stage(`fault-${fault}`,'FUNDING',undefined,fault);assert(result.error,`${fault} must fail`);assert(result.reconciliation?.canSign!==true);report.faults.push({fault,...result});assert.equal(await fork.revert(snapshot),true);await save('results.partial.json',report);
 }
 // Actual short latency/drain tests, not a second full slow campaign.
 const descriptors=Array.from({length:24},(_,i)=>['eth_getBalance',[fixture.accounts[['A','B','C','D'][i%4]],i%2?'pending':'latest']]);
 for(const latencyMs of [0,5,20])for(const mode of ['serial','bounded4']){
  let calls=0,inflight=0,maxInflight=0;const delayed=async(m,p)=>{calls++;maxInflight=Math.max(maxInflight,++inflight);await sleep(latencyMs);try{return await rpc(m,p);}finally{inflight--;}};const t=performance.now();
  if(mode==='serial'){for(const [m,p]of descriptors)await delayed(m,p);}else await readIndependent(delayed,descriptors);
  report.transport.push({mode,latencyMs,calls,maxInflight,elapsedMs:performance.now()-t});
 }
 let started=0,settled=0;await assert.rejects(readIndependent(async()=>{const n=++started;await sleep(n===1?1:10);settled++;if(n===1)throw new Error('INJECTED_429');return '0x0';},descriptors));assert.equal(started,settled);report.transport.push({mode:'bounded4-error-drain',started,settled,queuedStopped:started<descriptors.length});
 // Local basefee shocks with genuine pending block and estimate, no real submission.
 for(const base of [100000000n,444444444n,444444445n,500000001n]){
  await rpc('anvil_setNextBlockBaseFeePerGas',[toQuantity(base)]);const block=await rpc('eth_getBlockByNumber',['pending',false]);const quote=BigInt(await rpc('eth_gasPrice'));const floor=(BigInt(block.baseFeePerGas)*9n+7n)/8n;report.fees.push({baseFeeWei:String(BigInt(block.baseFeePerGas)),quoteWei:String(quote),fundingSelectedWei:String(floor>quote?floor:quote),fundingPass:(floor>quote?floor:quote)<=500000000n,bootstrapQuoteAboveBase:quote>=BigInt(block.baseFeePerGas)});
 }
 report.status='PASS';report.completedAt=new Date().toISOString();report.remoteMutations=fork.report.remoteMutations;
}catch(error){report.status='FAIL';report.error=error.stack;throw error;}finally{report.counters=Object.fromEntries(counters);if(fork){await fork.close();report.ownedSends=fork.report.sends.length;report.forkReport=fork.report;}await save('results.json',report);console.log(JSON.stringify({status:report.status,error:report.error,output:out,phases:report.phases.map(p=>({name:p.name,elapsedMs:p.elapsedMs,calls:p.calls})),faults:report.faults.length}));}
