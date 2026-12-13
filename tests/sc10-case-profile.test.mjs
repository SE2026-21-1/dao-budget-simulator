import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Interface} from 'ethers';
import {buildCaseProfile,validateCaseProfile,sha256,uint,quantity} from '../scripts/sc10_case_profile.mjs';
const dir=new URL('../docs/evidence/sc10-new-case-adapter-20261205/',import.meta.url);
const accountsBytes=await readFile(new URL('accounts.json',dir));
const basisBytes=await readFile(new URL('basis-report.json',dir));
const provenanceBytes=await readFile(new URL('artifact-provenance.json',dir));
const manifestBytes=await readFile(new URL('simulation-manifest.json',dir));
const inputs={caseId:'sc10-new-20261205t083534z',accountsBytes,basisBytes,provenanceBytes,manifestBytes,approvedAccountsSha256:sha256(accountsBytes),approvedBasisSha256:sha256(basisBytes),approvedProvenanceSha256:sha256(provenanceBytes),approvedManifestSha256:sha256(manifestBytes)};
const make=()=>buildCaseProfile(inputs);
function validate(p,raw=Buffer.from(JSON.stringify(p)),map=accountsBytes){return validateCaseProfile({profileBytes:raw,accountsBytes:map,approvedProfileSha256:sha256(raw),approvedAccountsSha256:sha256(map)});}
test('actual public new-case basis binds complete source plan without creating authority',()=>{const p=make();const context=validate(p);assert.equal(context.profile.fundingOutflowCapWei,'2887513800000000');assert.equal(context.profile.totalBudgetWei,'40572133875000000');assert.equal(context.profile.reserveAfterFundingWei,'37684620075000000');assert.deepEqual(context.profile.creates.map(x=>x.nonce),['6','7','8','9','10']);assert.deepEqual(context.profile.funding.map(x=>x.recipientRole),['A','B','C','D','funding','caller']);assert.equal(Object.hasOwn(p,'expiresAt'),false);assert.deepEqual(p.manifestTemplate.receipts,[]);assert.deepEqual(p.manifestTemplate.transactions,[]);assert(Object.values(p.manifestTemplate.contracts).every(c=>!Object.hasOwn(c,'transactionHash')&&!Object.hasOwn(c,'deploymentBlock')));});
test('wrong constructor bytecode and arguments are rejected despite recomputed approval hash',()=>{for(const mutate of [p=>{p.bootstrap[0].data=p.bootstrap[0].data.slice(0,10)+'00'+p.bootstrap[0].data.slice(12);},p=>{const s=p.bootstrap[4].data;p.bootstrap[4].data=s.slice(0,-40)+JSON.parse(accountsBytes).accounts.outsider.slice(2).toLowerCase();}]){const p=structuredClone(make());mutate(p);assert.throws(()=>validate(p),/INVALID_CASE_PROFILE/);}});
test('role escalation, missing demo costs and funding cap drift cannot hide behind raw checksums',()=>{for(const mutate of [p=>{p.bootstrap[5].data=new Interface(['function grantRole(bytes32,address)']).encodeFunctionData('grantRole',['0x'+'0'.repeat(64),JSON.parse(accountsBytes).accounts.outsider]);},p=>p.demo.pop(),p=>{p.fundingOutflowCapWei=String(BigInt(p.fundingOutflowCapWei)+1n);},p=>{p.funding[1].nonce='0';}]){const p=structuredClone(make());mutate(p);assert.throws(()=>validate(p));}});
test('duplicate JSON fields fail before trusting hash-bound approval',()=>{const p=make(),bytes=Buffer.from(JSON.stringify(p).replace('"owner":"dung0611"','"owner":"other","owner":"dung0611"'));assert.throws(()=>validate(p,bytes),/DUPLICATE_PUBLIC_JSON_KEY/);});
test('offset byte views preserve approved bytes and returned contexts resist mutation',()=>{const p=make(),bytes=Buffer.from(JSON.stringify(p)),wrapped=Buffer.concat([Buffer.from('prefix'),bytes,Buffer.from('suffix')]),view=new Uint8Array(wrapped.buffer,wrapped.byteOffset+6,bytes.length);const c=validate(p,view);assert.equal(c.profileSha256,sha256(bytes));assert.throws(()=>{c.profile.owner='changed';},TypeError);assert.throws(()=>{c.profile.funding[0].valueWei='1';},TypeError);wrapped.fill(0);assert.equal(c.profile.owner,'dung0611');});
test('mixed-map source/manifest bindings and a stripped bootstrap record fail intake',()=>{const manifest=JSON.parse(manifestBytes);manifest.manifest.roleMap.signerOwner='other';const altered=Buffer.from(JSON.stringify(manifest));assert.throws(()=>buildCaseProfile({...inputs,manifestBytes:altered,approvedManifestSha256:sha256(altered)}));const basis=JSON.parse(basisBytes);basis.steps[6].localTransaction.nonce='0x7';const alteredBasis=Buffer.from(JSON.stringify(basis));assert.throws(()=>buildCaseProfile({...inputs,basisBytes:alteredBasis,approvedBasisSha256:sha256(alteredBasis)}));});
test('canonical quantities and uint256 boundaries stay exact',()=>{assert.equal(uint(((1n<<256n)-1n).toString()),(1n<<256n)-1n);for(const x of ['01','-1',(1n<<256n).toString()])assert.throws(()=>uint(x));for(const x of ['','0x','0x00','0X1','1','0x+1','0x01'])assert.throws(()=>quantity(x));assert.equal(quantity('0x0'),0n);});
test('new profiles explicitly bind TTL480 while historical profiles retain their exact TTL300 policy',()=>{
 const current=make(),legacy=buildCaseProfile({...inputs,profileFormat:'dao-budget-sc10-case-profile-v1'});
 assert.equal(current.format,'dao-budget-sc10-case-profile-v2');assert.equal(current.policy.ttlSeconds,480);
 assert.equal(legacy.policy.ttlSeconds,300);assert.notEqual(validate(current).profileSha256,validate(legacy).profileSha256);
 const historical=structuredClone(current);historical.format=legacy.format;historical.policy=structuredClone(legacy.policy);
 assert.deepEqual(historical,legacy);
 for(const p of [current,legacy])for(const ttl of [299,300,480,481]){
  if(ttl===p.policy.ttlSeconds)continue;
  const changed=structuredClone(p);changed.policy.ttlSeconds=ttl;assert.throws(()=>validate(changed),/INVALID_CASE_PROFILE/);
 }
 const unknown=structuredClone(current);unknown.format='dao-budget-sc10-case-profile-v3';assert.throws(()=>validate(unknown),/INVALID_CASE_PROFILE/);
});
