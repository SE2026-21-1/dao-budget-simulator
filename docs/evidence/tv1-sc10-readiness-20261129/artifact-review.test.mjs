import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { AbiCoder, ContractFactory, Interface, ZeroHash, getAddress, keccak256 } from '/tmp/dao-tv1-sc10-readiness-e17ef61/node_modules/ethers/lib.esm/index.js';
import { loadProject, SPECS, CONFIG, constructorArgs } from '/tmp/dao-tv1-sc10-readiness-e17ef61/scripts/governance_local.mjs';
import { SEPOLIA, validateRoleMap, gasLimit } from '/tmp/dao-tv1-sc10-readiness-e17ef61/scripts/governance_sepolia.mjs';
const dir='/tmp/dao-tv1-sc10-readiness-20261129';
const buildRoot='/tmp/dao-sc10-e17ef61';
const pinned='e17ef61a8a51518005c38b0808cdc06fe7a68bbf';
const loaded=await loadProject(buildRoot);
const historic=JSON.parse(await readFile(dir+'/historical-governor-readonly.json','utf8'));
const sourceProof=JSON.parse(await readFile(dir+'/source-review.json','utf8'));
globalThis.fetch=()=>{throw new Error('Live network is forbidden in this offline readiness harness');};
assert.equal(sourceProof.artifactRootCurrentHead,loaded.provenance.sourceCommit);
assert.equal(sourceProof.artifactRootCriticalFilesMatchApproved,true);
const sha=b=>createHash('sha256').update(b).digest('hex');
const blob=(cwd,ref,path)=>execFileSync('git',['show',ref+':'+path],{cwd});
// PUBLIC SYNTHETIC VECTORS ONLY. No keys/wallets, not an actual Sepolia map.
const names=['A','B','C','D','funding','deployer','caller','recipient','outsider'];
const accounts=Object.fromEntries(names.map((n,i)=>[n,getAddress('0x'+(0x9001+i).toString(16).padStart(40,'0'))]));
const manifest={accounts,contracts:{}};
for(const[key,i]of Object.keys(SPECS).map((k,i)=>[k,i]))manifest.contracts[key]={address:getAddress('0x'+(0xa001+i).toString(16).padStart(40,'0'))};
const output={kind:'OFFLINE_COMPILER_AND_CONSTRUCTOR_VERIFICATION_NOT_DEPLOYMENT',approvedSource:pinned,artifactBuildRootCurrentHead:loaded.provenance.sourceCommit,reusedHistoricalArtifacts:true,hashDefinitions:{abi:'SHA256 of JSON.stringify(compiler ABI array), matching deployment provenance',creation:'Keccak256 of decoded creation bytecode bytes',runtimeTemplate:'Keccak256 of decoded unpatched runtime template, not actual deployed code',artifact:'SHA256 of artifact file bytes'},artifacts:{},syntheticConstructorAccounts:accounts,actualMapProvided:false};
for(const[key,spec]of Object.entries(SPECS))test('artifact/source/ABI/constructor verification: '+key,async()=>{
 const a=loaded.artifacts[key],p=loaded.provenance.artifacts[key];
 assert.equal(p.sha256,historic.artifactProvenance[key].sha256,'Artifact differs from accepted historical build');
 const settings=a.metadata.settings;assert.equal(a.metadata.compiler.version,'0.8.37+commit.f401782d');
 assert.deepEqual(settings.optimizer,{enabled:true,runs:200});assert.equal(settings.evmVersion,'osaka');
 const closure=[];
 for(const[source,meta]of Object.entries(a.metadata.sources)){
  const dependency=source.startsWith('lib/openzeppelin-contracts/');
  const bytes=dependency?blob(buildRoot+'/lib/openzeppelin-contracts','c64a1edb67b6e3f4a15cca8909c9482ad33a02b0',source.slice('lib/openzeppelin-contracts/'.length)):blob('/tmp/dao-tv1-sc10-readiness-e17ef61',pinned,source);
  const norm=Buffer.from(bytes.toString().replaceAll('\r\n','\n'));
  assert.equal(keccak256(norm),meta.keccak256,source);
  closure.push({path:source,pinnedBlobSha256:sha(bytes),compilerSourceKeccak256:meta.keccak256});
 }
 const shared=JSON.parse(await readFile('/tmp/dao-tv1-sc10-readiness-e17ef61/shared/abi/'+spec.name+'.json','utf8'));
 const canon=abi=>new Interface(abi).fragments.map(f=>f.format('json')).sort();
 assert.deepEqual(canon(shared),canon(a.abi));assert.deepEqual(canon(a.metadata.output.abi),canon(a.abi));
 assert.deepEqual(a.bytecode.linkReferences??{},{});assert.deepEqual(a.deployedBytecode.linkReferences??{},{});
 const args=constructorArgs(key,manifest);
 const factory=new ContractFactory(a.abi,a.bytecode.object);
 const encoded=factory.interface.encodeDeploy(args);
 const deploy=await factory.getDeployTransaction(...args);
 assert.equal(deploy.data,a.bytecode.object+encoded.slice(2));
 const types=factory.interface.deploy.inputs.map(p=>p.format('sighash'));
 const coder=AbiCoder.defaultAbiCoder();assert.equal(coder.encode(types,coder.decode(types,encoded)),encoded);
 const runtimeBytes=(a.deployedBytecode.object.length-2)/2;
 const initcodeBytes=(deploy.data.length-2)/2;
 // Conservative Osaka size bounds; deployment still requires the active remote rules.
 assert.ok(runtimeBytes<24576);assert.ok(initcodeBytes<49152);
 const refs=a.deployedBytecode.immutableReferences??{};
 for(const ranges of Object.values(refs))for(const r of ranges)assert.ok(r.start>=0&&r.length>0&&r.start+r.length<=runtimeBytes);
 output.artifacts[key]={source:spec.source,artifactPath:p.path,artifactSha256:p.sha256,compiler:a.metadata.compiler,settings,abiVersion:spec.abiVersion,abiSha256:sha(JSON.stringify(a.abi)),creationBytes:(a.bytecode.object.length-2)/2,creationKeccak256:keccak256(a.bytecode.object),runtimeTemplateBytes:runtimeBytes,runtimeTemplateKeccak256:keccak256(a.deployedBytecode.object),initcodeBytes,syntheticInitcodeKeccak256:keccak256(deploy.data),constructorTypes:types,syntheticConstructorArgs:args,constructorArgsEncoded:encoded,immutableReferences:refs,linkedLibraries:[],compilerSources:closure,actualPatchedRuntime:'NOT VERIFIED — needs actual deployment and immutable getter checks'};
 await writeFile(dir+'/artifacts.json',JSON.stringify(output,null,2)+'\n');
 console.log(key,'creation',output.artifacts[key].creationBytes,'initcode',initcodeBytes,'runtime',runtimeBytes,'immutableRanges',Object.values(refs).flat().length);
});
test('public-only toolkit/deployment interface and campaign numeric configuration',async()=>{
 const toolkit=await import('/tmp/dao-sc10-account-toolkit/scripts/sepolia_account_preparation.mjs');
 assert.equal(toolkit.APPROVED_SOURCE,pinned);assert.deepEqual([...toolkit.ROLES].sort(),names.slice().sort());
 assert.deepEqual([...toolkit.BOOTSTRAP].sort(),['deployer','funding','A','B','C','D'].sort());
 const api=await toolkit.reviewedImplementation();assert.equal(typeof api.keystoreSigners,'function');
 const map={format:'dao-budget-sepolia-accounts-v1',chainId:'11155111',approvedSourceCommit:pinned,signerOwner:'SYNTHETIC_SCHEMA_ONLY',accounts};
 assert.deepEqual(validateRoleMap(map,pinned),accounts);
 // Does not open a store, call a loader, sign, or create a wallet.
 assert.deepEqual(SEPOLIA,{chainId:'11155111',confirmations:'2',rpc:'https://ethereum-sepolia-rpc.publicnode.com',genesisHash:'0x25a5cc106eea7138acab33231d7160d69cb777ee0c2c553fcddf5138993e6dd9',format:'dao-budget-sepolia-governance-v1'});
 assert.equal(CONFIG.proposalThreshold,'50000000000000000000');assert.equal(CONFIG.govSupply,'1000000000000000000000');
 assert.equal(CONFIG.budSupply,'20000000000000000000000');assert.equal(CONFIG.treasurySeed,'10000000000000000000000');
 assert.equal(BigInt(CONFIG.govSupply)*BigInt(CONFIG.quorumNumerator)/BigInt(CONFIG.quorumDenominator),200n*10n**18n);
 assert.deepEqual([CONFIG.votingDelay,CONFIG.votingPeriod,CONFIG.minDelay,CONFIG.clockMode],['60','300','120','mode=timestamp']);
 assert.equal(gasLimit(29437589n),35325107n);
});
test('independent arithmetic of existing planning budget, not actual-map funding',async()=>{
 const budget=JSON.parse(await readFile(dir+'/historical-budget-draft.json','utf8'));
 const sum=budget.remoteConstructorEstimates.reduce((n,e)=>n+gasLimit(e.estimate),0n);
 assert.equal(sum,70826391n);assert.equal(sum*1000000000n,70826391000000000n);
 assert.equal(100000000000000000n-sum*1000000000n,29173609000000000n);
 assert.equal(sum*14n,991569474n);
});
