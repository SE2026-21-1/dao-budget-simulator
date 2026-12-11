import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createPublicHelper} from '../handoff/sc10-funding-222/public-core.mjs';
import {fundingTiming,checkAuthorityTiming,FUNDING_DEADLINE_ADMISSION} from '../handoff/sc10-funding-222/funding-timing.mjs';
import {fundingFixture,encode} from './helpers/sc10-funding-synthetic.mjs';
import {reconcileFundingCampaign,executeFundingSegment} from '../scripts/sc10_case_execution.mjs';
import {PROFILE_TTL720} from '../scripts/sc10_authority_policy.mjs';
import {sha256} from '../scripts/sc10_case_profile.mjs';
const policy=JSON.parse(await readFile(new URL('../handoff/sc10-funding-222/dao-sc10-funding-222-ttl720-timing-policy.json',import.meta.url)));
const oldPolicy=JSON.parse(await readFile(new URL('../handoff/sc10-funding-222/dao-sc10-funding-222-timing-policy.json',import.meta.url)));
const helper=createPublicHelper({installation:{root:'/synthetic',publicRoot:'/synthetic',sourceRoot:'/synthetic',format:'sc10-funding-222-approved-installation-v4'},cli:{},engine:{},createRpc:()=>{throw Error('NO_NETWORK');}});
for(let prefix=0;prefix<6;prefix++)test(`TTL720 producer start${prefix}: exact range, immutable expiry, policy rejection and engine caller`,async()=>{
 const c=fundingFixture(2,PROFILE_TTL720);
 // A public proof fixture tests producer arithmetic only; engine history cases live in ttl720 engine suite.
 const proof=await reconcileFundingCampaign(c.options);
 const records=Array.from({length:prefix},(_,i)=>({operationId:'synthetic-'+i}));
 const p={...proof,confirmedPrefix:prefix,records};
 p.prefixProofSha256=sha256(JSON.stringify({...c.binding,records,initialBalancesWei:p.initialBalancesWei}));
 const a=helper.buildAuthority(c.profile,c.binding,p,{number:'10',hash:'0x'+'aa'.repeat(32)},c.saved.now,FUNDING_DEADLINE_ADMISSION);
 assert.equal(a.format,'dao-budget-sc10-funding-segment-authority-v5');assert.equal(a.maxAgeSeconds,720);
 assert.equal(a.fromPrefix,prefix);assert.equal(a.toPrefix,Math.floor(prefix/2)*2+2);
 assert.equal(Date.parse(a.expiresAt)-Date.parse(a.createdAt),720000);
 checkAuthorityTiming(a,policy);assert.throws(()=>checkAuthorityTiming(a,oldPolicy));
 for(const elapsed of [720000,720001,-1])assert.throws(()=>helper.validateAuthority(a,c.profile,c.binding,p,0,c.saved.now+elapsed));
 assert.equal(helper.validateAuthority(a,c.profile,c.binding,p,400,c.saved.now+319999),400.001);
 assert.throws(()=>helper.validateAuthority(a,c.profile,c.binding,p,400,c.saved.now+320000));
 for(const patch of [{maxAgeSeconds:480},{format:'dao-budget-sc10-funding-segment-authority-v4'},
  {expiresAt:new Date(c.saved.now+721000).toISOString()},{deadlineAdmission:{...FUNDING_DEADLINE_ADMISSION,beforeSignMs:119999}}])
  assert.throws(()=>{const changed={...a,...patch};checkAuthorityTiming(changed,policy);helper.validateAuthority(changed,c.profile,c.binding,p,0,c.saved.now);});
 if(prefix===0){let claims=0;const bytes=encode(a);await assert.rejects(executeFundingSegment({...c.options,
  store:{readHistory:async()=>[],claim:async()=>{claims++;throw Error('STOP_BEFORE_PRIVATE');}},authorityBytes:bytes,approvedAuthoritySha256:sha256(bytes)}));
  assert.equal(claims,1);assert.equal(c.saved.signs,0);assert.equal(c.saved.sends,0);}
});
test('candidate profile differs only in version/lifetime and production policy remains480',async()=>{
 const old=JSON.parse(await readFile(new URL('../docs/evidence/pr88-readiness-preparation/profile-candidate.json',import.meta.url)));
 const next=JSON.parse(await readFile(new URL('../docs/evidence/pr88-readiness-preparation/profile-ttl720-candidate.json',import.meta.url)));
 const expected=structuredClone(old);expected.format=PROFILE_TTL720;expected.policy.ttlSeconds=720;assert.deepEqual(next,expected);
 assert.equal(oldPolicy.targetAuthorityTtlSeconds,480);fundingTiming(oldPolicy);fundingTiming(policy);
 for(const p of [{...policy,format:oldPolicy.format},{...oldPolicy,targetAuthorityTtlSeconds:720},
 {...policy,minimumSecondsBeforeExecute:399},{...policy,deadlineAdmission:{...policy.deadlineAdmission,beforeDispatchMs:29999}}])assert.throws(()=>fundingTiming(p));
});
