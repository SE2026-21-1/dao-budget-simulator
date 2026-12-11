import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdtemp,mkdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {createPublicHelper} from '../handoff/sc10-funding-222/public-core.mjs';
import {startCandidate} from '../handoff/sc10-funding-222/dao-sc10-funding-222-ttl720-v6-public.mjs';
import {fundingTiming,checkAuthorityTiming} from '../handoff/sc10-funding-222/funding-timing.mjs';
import {fundingFixture,encode} from './helpers/sc10-funding-synthetic.mjs';
import {reconcileFundingCampaign} from '../scripts/sc10_case_execution.mjs';
import {PROFILE_TTL720} from '../scripts/sc10_authority_policy.mjs';
import {sha256,quantity,uint} from '../scripts/sc10_case_profile.mjs';
import {parsePublicJson} from '../scripts/sepolia_public_json.mjs';
import {SHARED_DEADLINE_FORMAT} from '../scripts/sc10_execution_deadline.mjs';

// Synthetic public identities, owned scratch files and injected RPC only.
const root=resolve(fileURLToPath(new URL('../',import.meta.url)));
const policy=JSON.parse(await readFile(new URL('../handoff/sc10-funding-222/dao-sc10-funding-222-ttl720-v6-timing-policy.json',import.meta.url)));
const v5policy=JSON.parse(await readFile(new URL('../handoff/sc10-funding-222/dao-sc10-funding-222-ttl720-timing-policy.json',import.meta.url)));
const installation={root,publicRoot:'/SYNTHETIC',sourceRoot:'/SYNTHETIC',format:'sc10-funding-222-approved-installation-v5',nodeExecutable:process.execPath};
const dependencies={installation,cli:{},engine:{},createRpc:()=>{throw Error('NO_NETWORK');}};
const helper=createPublicHelper(dependencies);
const oldHelper=createPublicHelper({...dependencies,installation:{...installation,format:'sc10-funding-222-approved-installation-v4'}});
for(let prefix=0;prefix<6;prefix++)test(`V6 producer start${prefix}: strict route, original expiry and unchanged reserves`,async()=>{
 const c=fundingFixture(2,PROFILE_TTL720),original=await reconcileFundingCampaign(c.options);
 const records=Array.from({length:prefix},(_,i)=>({operationId:'KNOWN-FAKE-'+i}));
 const proof={...original,confirmedPrefix:prefix,records};
 proof.prefixProofSha256=sha256(JSON.stringify({...c.binding,records,initialBalancesWei:proof.initialBalancesWei}));
 const anchor={number:'10',hash:'0x'+'aa'.repeat(32)};
 const a=helper.buildAuthority(c.profile,c.binding,proof,anchor,c.saved.now,policy.deadlineAdmission);
 assert.equal(a.format,'dao-budget-sc10-funding-segment-authority-v6');
 assert.deepEqual(a.sharedDeadline,{format:SHARED_DEADLINE_FORMAT,expiresAt:a.expiresAt});
 assert.equal(a.toPrefix,Math.floor(prefix/2)*2+2);assert.equal(a.maxAgeSeconds,720);
 checkAuthorityTiming(a,policy);assert.throws(()=>checkAuthorityTiming(a,v5policy));
 assert.throws(()=>oldHelper.validateAuthority(a,c.profile,c.binding,proof,0,c.saved.now));
 const v5=oldHelper.buildAuthority(c.profile,c.binding,proof,anchor,c.saved.now,v5policy.deadlineAdmission);
 assert.throws(()=>helper.validateAuthority(v5,c.profile,c.binding,proof,0,c.saved.now));
 for(const elapsed of [-1,720000,720001])assert.throws(()=>helper.validateAuthority(a,c.profile,c.binding,proof,0,c.saved.now+elapsed));
 assert.equal(helper.validateAuthority(a,c.profile,c.binding,proof,400,c.saved.now+319999),400.001);
 assert.throws(()=>helper.validateAuthority(a,c.profile,c.binding,proof,400,c.saved.now+320000));
 for(const patch of [{sharedDeadline:undefined},{sharedDeadline:{...a.sharedDeadline,expiresAt:new Date(c.saved.now+721000).toISOString()}},
  {sharedDeadline:{...a.sharedDeadline,extra:true}},{expiresAt:new Date(c.saved.now+721000).toISOString()},
  {maxAgeSeconds:480},{deadlineAdmission:{...a.deadlineAdmission,beforeDispatchMs:29999}},{profileSha256:'0'.repeat(64)}])
  assert.throws(()=>helper.validateAuthority({...a,...patch},c.profile,c.binding,proof,0,c.saved.now));
 const directory=await mkdtemp(join(tmpdir(),'sc10-v6-controller-raw-fake-'));
 try{
  const authorityPath=join(directory,'authority.json'),raw=encode(a);await writeFile(authorityPath,raw,{mode:0o600});
  const packet={authority:a,authorityPath,authoritySha256:sha256(raw),createdAt:a.createdAt,expiresAt:a.expiresAt,
   fromPrefix:prefix,toPrefix:a.toPrefix,rows:c.profile.funding.slice(prefix,a.toPrefix),sixRows:c.profile.funding,
   bindings:c.binding,historySha256:proof.historySha256,prefixProofSha256:proof.prefixProofSha256};
  const python=spawnSync('/usr/bin/python3',['-I','-B','-c',
   "import json,sys,runpy; ns=runpy.run_path(sys.argv[1]); ns['select_ttl720_v6_candidate'](); data=json.load(sys.stdin); ns['check_packet'](data['packet'],data['proof'],400,clock=lambda:ns['epoch'](data['packet']['createdAt'])+1,timing_policy=data['policy'],setup=data['setup'])",
   join(root,'handoff/sc10-funding-222/dao-sc10-funding-222-controller.py')],
   {input:JSON.stringify({packet,proof,policy,setup:{sixRows:c.profile.funding,bindings:c.binding}}),
    encoding:'utf8',timeout:5000,env:{PATH:'/usr/bin:/bin',LANG:'C.UTF-8'}});
  assert.equal(python.status,0,python.stderr);
 }finally{await rm(directory,{recursive:true,force:true});}
});

test('V6 policy rejects route substitutions without changing historical V5 policy semantics',()=>{
 fundingTiming(policy);fundingTiming(v5policy);
 assert.deepEqual(policy.remainingPathBudgets,v5policy.remainingPathBudgets);
 for(const patch of [{installationFormat:'sc10-funding-222-approved-installation-v4'},{authorityFormat:'dao-budget-sc10-funding-segment-authority-v5'},
  {executionCommand:'execute-segment'},{sharedDeadlineFormat:'other'},{minimumSecondsBeforeExecute:399},
  {minimumSecondsBeforePrivateInput:299},{deadlineAdmission:{...policy.deadlineAdmission,beforeSignMs:119999}}])
  assert.throws(()=>fundingTiming({...policy,...patch}));
});

test('V6 external descriptor denial and route substitution stop before implementation load',async()=>{
 for(const format of ['sc10-funding-222-approved-installation-v3','sc10-funding-222-approved-installation-v4']){
  let loaded=false;
  await assert.rejects(startCandidate(['check'],{approve:()=>({...installation,format}),load:()=>{loaded=true;throw Error('MUST_NOT_LOAD');}}));
  assert.equal(loaded,false);
 }
 let loaded=false;
 await assert.rejects(startCandidate(['check'],{approve:()=>{throw Error('ABSENT_SYNTHETIC_DESCRIPTOR');},load:()=>{loaded=true;}}),/ABSENT_SYNTHETIC_DESCRIPTOR/);
 assert.equal(loaded,false);
 for(const patch of [{root:root+'/other'},{nodeExecutable:'/UNTRUSTED/NODE'}]){
  await assert.rejects(startCandidate(['check'],{approve:()=>({...installation,...patch}),load:()=>{throw Error('MUST_NOT_LOAD');}}),error=>!String(error).includes('MUST_NOT_LOAD'));
 }
});

test('V6 synthetic public verifier preserves original authority bytes and rejects repaired-envelope hash drift offline',async t=>{
 const directory=await mkdtemp(join(tmpdir(),'sc10-v6-public-fake-'));t.after(()=>rm(directory,{recursive:true,force:true}));
 const c=fundingFixture(2,PROFILE_TTL720),proof=await reconcileFundingCampaign(c.options);
 const proofPath=join(directory,'proof.json'),run=join(directory,'run');await mkdir(run,{mode:0o700});await writeFile(proofPath,encode(proof),{mode:0o600});
 const {main}=createPublicHelper({...dependencies,installation:{...installation,publicRoot:directory},quantity,uint,parsePublicJson,
  cli:{readPublic:readFile,outputNew:(path,bytes)=>writeFile(path,bytes,{flag:'wx',mode:0o600})},createRpc:()=>c.options.rpc,
  checkSetup:async()=>({input:c.options,context:{profile:c.profile,accounts:c.accounts},result:{timingPolicy:policy,bindings:c.binding,sixRows:c.profile.funding}})});
 const packet=await main(['authority','--proof',proofPath,'--run-directory',run]);
 const original=await readFile(packet.authorityPath),calls=c.saved.rpc.length;
 const verified=await main(['verify','--authority',packet.authorityPath,'--proof',proofPath,'--minimum-seconds','400']);
 assert.equal(verified.authoritySha256,sha256(original));assert.deepEqual(verified.authority,packet.authority);
 assert.equal(verified.expiresAt,packet.expiresAt);assert.deepEqual(await readFile(packet.authorityPath),original);
 assert.equal(c.saved.rpc.length,calls);assert.equal(c.saved.loads+c.saved.signs+c.saved.sends,0);
 await writeFile(packet.authorityPath,Buffer.concat([original,Buffer.from(' ')]));
 await assert.rejects(main(['verify','--authority',packet.authorityPath,'--proof',proofPath,'--minimum-seconds','0']));
 assert.equal(c.saved.rpc.length,calls);assert.equal(c.saved.loads+c.saved.signs+c.saved.sends,0);
 await assert.rejects(main(['check','--installation-version','v4']));
});
