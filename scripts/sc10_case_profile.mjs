import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {AbiCoder,Interface,ZeroAddress,ZeroHash,getAddress,getCreateAddress,id,keccak256} from 'ethers';
import {copyPublicJsonBytes,parsePublicJson} from './sepolia_public_json.mjs';
import {CONFIG,SPECS} from './governance_local.mjs';
import {SEPOLIA} from './governance_sepolia.mjs';
import {PROFILE_TTL480,profileLifetimeSeconds} from './sc10_authority_policy.mjs';
export const SOURCE='e17ef61a8a51518005c38b0808cdc06fe7a68bbf';
export const ENDPOINT=SEPOLIA.rpc;
export const ROLES=Object.freeze(['A','B','C','D','funding','deployer','caller','recipient','outsider']);
export const FUNDING_ORDER=Object.freeze(['A','B','C','D','funding','caller']);
export class CaseError extends Error{constructor(code){super(code);this.code=code;}}
export const sha256=bytes=>createHash('sha256').update(bytes).digest('hex');
export function uint(value){if(typeof value!=='string'||!/^(0|[1-9][0-9]*)$/.test(value)||value.length>78||BigInt(value)>=(1n<<256n))throw new CaseError('NONCANONICAL_INTEGER');return BigInt(value);}
export function quantity(value){if(typeof value!=='string'||!/^0x(?:0|[1-9a-f][0-9a-f]*)$/.test(value))throw new CaseError('NONCANONICAL_RPC_QUANTITY');return BigInt(value);}
const fee=500000000n,ceiling=50000000000000000n,coder=AbiCoder.defaultAbiCoder();
const access=new Interface(['function grantRole(bytes32,address)','function renounceRole(bytes32,address)']);
const token=new Interface(['function delegate(address)','function transfer(address,uint256)']);
const governor=new Interface(['function propose(address[],uint256[],bytes[],string)','function castVote(uint256,uint8)','function queue(address[],uint256[],bytes[],bytes32)','function execute(address[],uint256[],bytes[],bytes32)']);
const treasury=new Interface(['function disburse(bytes32,address,uint256)']);
const historicalActors=['0x0E0c689Ee084a070dB5159e2c0767b83e3f88b08','0x68C2050c27540AA9527bfaF99284C987B1df5332','0xF5e7EfcE7bb736c16b838cB80603751Eb84426AD','0x3502b790a92bd3e2F473466a51e2D60360b7fe12','0x3d5078911c9Ae8e547499F6e288260F8765C797F','0xaC2E20c1157d4b31DCDF368405A81Ae98B27F569','0x1d00c05a2B6418cf99B728431e9EDfb405F29283','0x8388AecB12F01862Df208F424f781d276927cb2F','0x07032517510d2287830113311dcbaC17fD0d7Fd0'];
const historicalDenied=new Set([...historicalActors,...[0,1,2,3,4,6,7,8,9,10].map(n=>getCreateAddress({from:historicalActors[5],nonce:n}))].map(x=>x.toLowerCase()));
function exact(value,keys){assert(value&&typeof value==='object'&&!Array.isArray(value));assert.deepEqual(Object.keys(value).sort(),[...keys].sort());}
function digest(value){assert.match(value,/^[0-9a-f]{64}$/);}
function address(value){assert.equal(typeof value,'string');assert.equal(getAddress(value),value);assert.notEqual(value,ZeroAddress);return value;}
function freeze(value){if(value&&typeof value==='object'){Object.values(value).forEach(freeze);Object.freeze(value);}return value;}
function owned(bytes,approved){const snapshot=copyPublicJsonBytes(bytes);digest(approved);assert.equal(sha256(snapshot),approved);return parsePublicJson(snapshot);}
function constructors(p,a){const c=Object.fromEntries(p.creates.map(x=>[x.role,x.address]));return [['GOV',['address','address','address','address'],[a.A,a.B,a.C,a.D]],['BUD',['address'],[a.funding]],['Treasury',['address','address'],[c.BUD,a.deployer]],['Timelock',['uint256','address[]','address[]','address'],[CONFIG.minDelay,[],[],a.deployer]],['Governor',['address','address','address'],[c.GOV,c.Treasury,c.Timelock]]];}
function checkOperations(p,a){
 const next=Object.fromEntries(ROLES.map(r=>[r,uint(p.initialNonces[r])]));
 const keys=['id','stage','role','recipientRole','label','from','to','data','valueWei','nonce','gasEstimate','gasLimit','createdRole'];
 const ids=new Set();
 for(const [stage,list]of [['FUNDING',p.funding],['BOOTSTRAP',p.bootstrap],['DEMO',p.demo]])for(const op of list){
  exact(op,keys);assert(!ids.has(op.id)&&typeof op.id==='string'&&op.id.length<=100);ids.add(op.id);assert.equal(op.stage,stage);assert(ROLES.includes(op.role));assert.equal(address(op.from),a[op.role]);if(op.to!==null)address(op.to);assert.match(op.data,/^0x(?:[0-9a-f]{2})*$/);assert.equal(uint(op.nonce),next[op.role]++);assert(uint(op.nonce)<=BigInt(Number.MAX_SAFE_INTEGER));assert(uint(op.gasEstimate)>0n);assert.equal(uint(op.gasLimit),(uint(op.gasEstimate)*120n+99n)/100n);assert(uint(op.gasLimit)<=0xffffffffn);uint(op.valueWei);assert(typeof op.label==='string'&&op.label.length<=200);
 }
 assert.equal(p.funding.length,6);assert.equal(p.bootstrap.length,17);assert.equal(p.demo.length,7);
 p.funding.forEach((op,i)=>{assert.equal(op.role,'deployer');assert.equal(op.recipientRole,FUNDING_ORDER[i]);assert.equal(op.to,a[FUNDING_ORDER[i]]);assert.equal(op.data,'0x');assert(uint(op.valueWei)>0n);assert.equal(op.createdRole,null);});
 const contracts=Object.fromEntries(p.creates.map(x=>[x.role,x.address]));
 for(const [i,[key,types,args]]of constructors(p,a).entries()){
  const op=p.bootstrap[i],encoded=coder.encode(types,args).slice(2);assert.equal(op.role,'deployer');assert.equal(op.to,null);assert.equal(op.valueWei,'0');assert.equal(op.createdRole,key);assert.equal(op.recipientRole,null);assert(op.data.endsWith(encoded));const prefix=op.data.slice(0,-encoded.length);assert.equal(sha256(prefix),p.manifestTemplate.provenance.artifacts[key].creationBytecodeSha256);
 }
 const calls=[['deployer',contracts.Treasury,access,'grantRole',[id('SPENDER_ROLE'),contracts.Timelock]],['deployer',contracts.Treasury,access,'grantRole',[ZeroHash,contracts.Timelock]],...['PROPOSER_ROLE','EXECUTOR_ROLE','CANCELLER_ROLE'].map(role=>['deployer',contracts.Timelock,access,'grantRole',[id(role),contracts.Governor]]),['deployer',contracts.Treasury,access,'renounceRole',[ZeroHash,a.deployer]],['deployer',contracts.Timelock,access,'renounceRole',[ZeroHash,a.deployer]],...['A','B','C','D'].map(role=>[role,contracts.GOV,token,'delegate',[a[role]]]),['funding',contracts.BUD,token,'transfer',[contracts.Treasury,CONFIG.treasurySeed]]];
 calls.forEach(([role,to,abi,method,args],i)=>{const op=p.bootstrap[i+5];assert.equal(op.role,role);assert.equal(op.to,to);assert.equal(op.data,abi.encodeFunctionData(method,args));assert.equal(op.valueWei,'0');assert.equal(op.createdRole,null);assert.equal(op.recipientRole,null);});
 const candidate=index=>{const op=p.demo[index];assert.equal(op.to,contracts.Governor);const tx=governor.parseTransaction({data:op.data});assert.equal(tx.name,'propose');const [targets,values,calldatas,description]=tx.args;assert.equal(targets.length,1);assert.equal(targets[0],contracts.Treasury);assert.deepEqual(values.map(String),['0']);assert.equal(calldatas.length,1);assert.equal(calldatas[0].length,202);assert(description.includes(p.caseId)&&description.includes(p.accountsSha256)&&description.includes(SOURCE));const payment=treasury.decodeFunctionData('disburse',calldatas[0]);assert.equal(payment[0],id(description+' | requestId'));assert.equal(payment[1],a.recipient);assert(payment[2]>0n&&payment[2]<=BigInt(CONFIG.treasurySeed));assert.equal(calldatas[0],treasury.encodeFunctionData('disburse',Array.from(payment)));const descriptionHash=id(description);return {args:[Array.from(targets),values.map(String),Array.from(calldatas),descriptionHash],proposalId:BigInt(keccak256(coder.encode(['address[]','uint256[]','bytes[]','bytes32'],[targets,values,calldatas,descriptionHash]))).toString(),descriptionHash};};
 const executed=candidate(0),defeated=candidate(5);assert.notEqual(executed.descriptionHash,defeated.descriptionHash);
 const expected=[['A','propose',null],['A','castVote',[executed.proposalId,1]],['B','castVote',[executed.proposalId,1]],['caller','queue',executed.args],['caller','execute',executed.args],['D','propose',null],['D','castVote',[defeated.proposalId,1]]];
 expected.forEach(([role,method,args],i)=>{const op=p.demo[i];assert.equal(op.role,role);assert.equal(op.to,contracts.Governor);assert.equal(op.valueWei,'0');assert.equal(op.createdRole,null);assert.equal(op.recipientRole,null);assert.equal(governor.parseTransaction({data:op.data}).name,method);if(args)assert.equal(op.data,governor.encodeFunctionData(method,args));});
}
/** An approved profile is immutable planning data, never a spend authority. */
export function validateCaseProfile({profileBytes,accountsBytes,approvedProfileSha256,approvedAccountsSha256}){
 try{
  const p=owned(profileBytes,approvedProfileSha256),map=owned(accountsBytes,approvedAccountsSha256);
  exact(map,['format','chainId','approvedSourceCommit','signerOwner','accounts']);assert.equal(map.format,'dao-budget-sepolia-accounts-v1');assert.equal(map.chainId,'11155111');assert.equal(map.approvedSourceCommit,SOURCE);assert.equal(map.signerOwner,'dung0611');exact(map.accounts,ROLES);
  const accounts=Object.fromEntries(ROLES.map(role=>[role,address(map.accounts[role])]));assert.equal(new Set(Object.values(accounts)).size,9);assert(Object.values(accounts).every(a=>!historicalDenied.has(a.toLowerCase())));
  exact(p,['format','caseId','owner','deploymentSource','chainId','endpoint','accountsSha256','basisSha256','provenanceSha256','manifestSha256','policy','totalBudgetWei','fundingOutflowCapWei','reserveAfterFundingWei','initialNonces','initialBalancesWei','creates','funding','bootstrap','demo','manifestTemplate','sourceBindings']);
  assert(profileLifetimeSeconds(p.format));assert.match(p.caseId,/^[a-z][a-z0-9-]{5,79}$/);assert.equal(p.owner,map.signerOwner);assert.equal(p.deploymentSource,SOURCE);assert.equal(p.chainId,'11155111');assert.equal(p.endpoint,ENDPOINT);assert.equal(p.accountsSha256,approvedAccountsSha256);for(const key of ['basisSha256','provenanceSha256','manifestSha256'])digest(p[key]);
  assert.deepEqual(p.policy,{feeCapWei:'500000000',ttlSeconds:profileLifetimeSeconds(p.format),confirmations:2,gasPaddingNumerator:120,gasPaddingDenominator:100,planningCeilingWei:'50000000000000000'});
  exact(p.initialNonces,ROLES);exact(p.initialBalancesWei,ROLES);for(const role of ROLES){uint(p.initialNonces[role]);uint(p.initialBalancesWei[role]);}
  assert.deepEqual(p.creates.map(c=>c.role),Object.keys(SPECS));for(const [i,c]of p.creates.entries()){exact(c,['role','address','nonce']);assert.equal(uint(c.nonce),uint(p.initialNonces.deployer)+6n+BigInt(i));assert.equal(address(c.address),getCreateAddress({from:accounts.deployer,nonce:BigInt(c.nonce)}));}
  const all=[...Object.values(accounts),...p.creates.map(c=>c.address)];assert.equal(new Set(all).size,14);assert(all.every(a=>!historicalDenied.has(a.toLowerCase())));
  const m=p.manifestTemplate;assert.equal(m.sourceCommit,SOURCE);assert.equal(m.provenance.sourceCommit,SOURCE);assert.deepEqual(m.accounts,accounts);assert.deepEqual(m.roleMap,map);assert.deepEqual(m.network,SEPOLIA);assert.equal(m.format,SEPOLIA.format);assert.equal(m.chainId,'11155111');assert.equal(m.confirmations,'2');assert.deepEqual(m.config,CONFIG);assert.deepEqual(m.transactions,[]);assert.deepEqual(m.receipts,[]);assert.equal(m.status,'IN_PROGRESS');assert.equal(m.mode,'SEPOLIA');
  assert.deepEqual(Object.keys(m.contracts),Object.keys(SPECS));assert.deepEqual(p.sourceBindings,{sourceHashes:m.provenance.sourceHashes,artifacts:m.provenance.artifacts,testnetScripts:m.testnetScripts});
  for(const c of p.creates){assert.deepEqual(m.contracts[c.role],{address:c.address,abiVersion:SPECS[c.role].abiVersion});const a=m.provenance.artifacts[c.role];assert.equal(a.compiler.version,'0.8.37+commit.f401782d');assert.equal(a.settings.evmVersion,'osaka');assert.deepEqual(a.settings.optimizer,{enabled:true,runs:200});for(const key of ['sha256','abiSha256','creationBytecodeSha256','runtimeBytecodeSha256'])digest(a[key]);}
  checkOperations(p,accounts);
  const operations=[...p.funding,...p.bootstrap,...p.demo],gas=operations.reduce((sum,op)=>sum+uint(op.gasLimit)*fee,0n);let total=0n;
  for(const role of ROLES){const cost=operations.filter(op=>op.role===role).reduce((sum,op)=>sum+uint(op.gasLimit)*fee,0n);total+=cost+(cost+19n)/20n;if(FUNDING_ORDER.includes(role)){const op=p.funding.find(op=>op.recipientRole===role);const allocation=cost+(cost+19n)/20n;assert.equal(uint(op.valueWei),allocation>uint(p.initialBalancesWei[role])?allocation-uint(p.initialBalancesWei[role]):0n);}}
  const grossFunding=p.funding.reduce((sum,op)=>sum+uint(op.valueWei)+uint(op.gasLimit)*fee,0n);assert.equal(uint(p.fundingOutflowCapWei),grossFunding);assert.equal(uint(p.totalBudgetWei),total);assert(total<=ceiling&&total>=gas);assert.equal(uint(p.reserveAfterFundingWei),total-grossFunding);
  return freeze({profile:p,accounts,profileSha256:approvedProfileSha256,accountsSha256:approvedAccountsSha256});
 }catch(error){if(error instanceof CaseError)throw error;throw new CaseError(['DUPLICATE_PUBLIC_JSON_KEY','INVALID_PUBLIC_JSON'].includes(error?.code)?error.code:'INVALID_CASE_PROFILE');}
}
/** Convert exact, separately hash-approved public simulation evidence into a reviewable profile. */
export function buildCaseProfile({caseId,accountsBytes,basisBytes,provenanceBytes,manifestBytes,approvedAccountsSha256,approvedBasisSha256,approvedProvenanceSha256,approvedManifestSha256,profileFormat=PROFILE_TTL480}){
 try{
  const map=owned(accountsBytes,approvedAccountsSha256),basis=owned(basisBytes,approvedBasisSha256),provenance=owned(provenanceBytes,approvedProvenanceSha256),wrapper=owned(manifestBytes,approvedManifestSha256),manifest=wrapper.manifest;
  assert.equal(basis.caseId,caseId);assert.equal(basis.sourceCommit,SOURCE);assert.equal(basis.accountsFileSha256,approvedAccountsSha256);assert.equal(basis.status,'FULL_DISPOSABLE_FORK_SIMULATION_COMPLETE_NOT_ACTUAL_TESTNET_ACCEPTANCE');assert.equal(basis.classification,'PREPARATION_SIMULATION_NOT_ACTUAL_SEPOLIA_DEPLOYMENT');assert.equal(wrapper.classification,'OWNED_FORK_ONLY_NOT_ACTUAL_SEPOLIA_MANIFEST');assert.deepEqual(provenance,manifest.provenance);assert.equal(provenance.sourceCommit,SOURCE);assert.equal(basis.steps.length,30);assert.equal(basis.realTransactionAuthority,false);
  assert.deepEqual(manifest.roleMap,map);assert.equal(manifest.transactions.length,17);
  const accounts=Object.fromEntries(ROLES.map(role=>[role,getAddress(map.accounts[role])]));const initialNonces={},initialBalancesWei={};
  for(const role of ROLES){const row=basis.remoteBefore.measurements.find(r=>r.role===role);assert.equal(row.address,accounts[role]);assert.equal(row.latestNonce,row.pendingNonce);assert.equal(row.code,'0x');initialNonces[role]=row.latestNonce;initialBalancesWei[role]=row.balanceWei;}
  const creates=Object.keys(SPECS).map((role,i)=>({role,address:basis.contracts[role].address,nonce:String(uint(initialNonces.deployer)+6n+BigInt(i))}));
  const all=basis.steps.map((step,i)=>{
   assert.equal(step.index,i+1);const stage=i<6?'FUNDING':i<23?'BOOTSTRAP':'DEMO';assert.equal(step.category,stage==='FUNDING'?'EXACT_NEW_PREFUND':stage);const role=ROLES.find(role=>accounts[role]===getAddress(step.request.from));assert(role);
   const record=stage==='BOOTSTRAP'?manifest.transactions[i-6]:null;
   if(record){assert.equal(getAddress(record.transaction.from),accounts[role]);assert.equal(record.transaction.to??null,step.request.to??null);assert.equal(record.transaction.data,step.request.data);assert.equal(quantity(record.transaction.nonce),quantity(step.localTransaction.nonce));assert.equal(record.estimate,step.remoteEstimate);assert.equal(record.gasLimit,step.paddedGas);assert.equal(record.transactionHash,step.localTransaction.hash);}
   return {id:stage.toLowerCase()+'.'+(i-(stage==='BOOTSTRAP'?6:stage==='DEMO'?23:0)),stage,role,recipientRole:i<6?FUNDING_ORDER[i]:null,label:record?.label??step.label,from:accounts[role],to:step.request.to?getAddress(step.request.to):null,data:step.request.data,valueWei:String(quantity(step.request.value??'0x0')),nonce:String(quantity(step.localTransaction.nonce)),gasEstimate:step.remoteEstimate,gasLimit:step.paddedGas,createdRole:i>=6&&i<11?Object.keys(SPECS)[i-6]:null};
  });
  const manifestTemplate={format:manifest.format,chainId:manifest.chainId,network:manifest.network,sourceCommit:SOURCE,provenance,testnetScripts:manifest.testnetScripts,roleMap:map,accounts,confirmations:'2',config:manifest.config,contracts:Object.fromEntries(creates.map(c=>[c.role,{address:c.address,abiVersion:SPECS[c.role].abiVersion}])),transactions:[],receipts:[],mode:'SEPOLIA',status:'IN_PROGRESS'};
  const total=ROLES.reduce((sum,role)=>{const cost=all.filter(op=>op.role===role).reduce((n,op)=>n+uint(op.gasLimit)*fee,0n);return sum+cost+(cost+19n)/20n;},0n);const outflow=all.slice(0,6).reduce((sum,op)=>sum+uint(op.valueWei)+uint(op.gasLimit)*fee,0n);
  const profile={format:profileFormat,caseId,owner:map.signerOwner,deploymentSource:SOURCE,chainId:'11155111',endpoint:ENDPOINT,accountsSha256:approvedAccountsSha256,basisSha256:approvedBasisSha256,provenanceSha256:approvedProvenanceSha256,manifestSha256:approvedManifestSha256,policy:{feeCapWei:'500000000',ttlSeconds:profileLifetimeSeconds(profileFormat),confirmations:2,gasPaddingNumerator:120,gasPaddingDenominator:100,planningCeilingWei:'50000000000000000'},totalBudgetWei:String(total),fundingOutflowCapWei:String(outflow),reserveAfterFundingWei:String(total-outflow),initialNonces,initialBalancesWei,creates,funding:all.slice(0,6),bootstrap:all.slice(6,23),demo:all.slice(23),manifestTemplate,sourceBindings:{sourceHashes:provenance.sourceHashes,artifacts:provenance.artifacts,testnetScripts:manifest.testnetScripts}};
  const profileBytes=Buffer.from(JSON.stringify(profile,null,2)+'\n');return validateCaseProfile({profileBytes,accountsBytes,approvedProfileSha256:sha256(profileBytes),approvedAccountsSha256}).profile;
 }catch(error){if(error instanceof CaseError)throw error;throw new CaseError(['DUPLICATE_PUBLIC_JSON_KEY','INVALID_PUBLIC_JSON'].includes(error?.code)?error.code:'INVALID_SIMULATION_BASIS');}
}
