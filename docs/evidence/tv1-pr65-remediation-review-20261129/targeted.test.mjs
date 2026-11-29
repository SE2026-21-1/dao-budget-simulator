import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { createApiServer } from '/tmp/dao-pr65-tv1-remediation-a9f9053/indexer/api/server.ts';
import { responseValidator } from '/tmp/dao-pr65-tv1-remediation-a9f9053/tests/api/contract.mjs';
const spec=JSON.parse(await readFile('/tmp/dao-pr65-tv1-remediation-a9f9053/indexer/api/openapi.json','utf8'));
test('TV1 remediation: six endpoint parameter sets, corrected wording and all schema examples',async()=>{
 const expected={
  '/api/summary':['chainId','deploymentId','asOfBlock','asOfBlockHash'],
  '/api/proposals':['chainId','deploymentId','asOfBlock','asOfBlockHash','state','proposalId','limit','cursor'],
  '/api/proposals/{id}':['chainId','deploymentId','asOfBlock','asOfBlockHash','id'],
  '/api/proposals/{id}/votes':['chainId','deploymentId','asOfBlock','asOfBlockHash','id','limit','cursor'],
  '/api/treasury/transfers':['chainId','deploymentId','asOfBlock','asOfBlockHash','direction','proposalId','limit','cursor'],
  '/api/health':['chainId','deploymentId'],
 };
 assert.deepEqual(Object.keys(spec.paths).sort(),Object.keys(expected).sort());
 for(const[p,keys]of Object.entries(expected)) assert.deepEqual(spec.paths[p].get.parameters.map(r=>spec.components.parameters[r.$ref.split('/').at(-1)].name).sort(),keys.sort());
 for(const p of ['/api/summary','/api/proposals/{id}']) {
  const d=spec.paths[p].get.description;
  assert.doesNotMatch(d,/cursor's snapshot/);assert.match(d,/does not accept a cursor/);
  assert.match(d,/asOfBlock and asOfBlockHash/);
 }
 for(const p of ['/api/proposals','/api/proposals/{id}/votes','/api/treasury/transfers']) assert.ok(expected[p].includes('cursor'));
 const validate=await responseValidator(spec);let count=0;
 for(const[p,{get}]of Object.entries(spec.paths))for(const[status,r]of Object.entries(get.responses)){
  const resolved=r.$ref?spec.components.responses[r.$ref.split('/').at(-1)]:r;
  const ex=resolved.content['application/json'].example;
  if(ex!==undefined){validate(p,status,ex);count++;}
 }
 console.log('Validated response examples:',count);assert.equal(count,23);
});
test('TV1 remediation: local docs assets, headers, same-origin spec, validator and HTTP guards',async(t)=>{
 const server=createApiServer({pool:{connect(){throw Error('Review-only offline database');}},cursorSecret:'x'.repeat(32),corsOrigins:'https://review.invalid'});
 t.after(()=>new Promise(r=>server.close(r)));server.listen(0,'127.0.0.1');await once(server,'listening');
 const base='http://127.0.0.1:'+server.address().port;
 const r=await fetch(base+'/docs',{redirect:'manual'});assert.equal(r.status,308);assert.equal(r.headers.get('location'),'/docs/');
 for(const p of ['/docs/','/docs/init.js','/docs/swagger-ui.css','/docs/swagger-ui-bundle.js','/openapi.json']){
  const r=await fetch(base+p);assert.equal(r.status,200,p);
  assert.equal(r.headers.get('x-content-type-options'),'nosniff');assert.equal(r.headers.get('cache-control'),'no-cache');
  const b=await r.text();assert.equal(Buffer.byteLength(b),Number(r.headers.get('content-length')));
  if(p==='/docs/') {assert.doesNotMatch(b,/https?:\/\//);assert.equal([...b.matchAll(/(?:src|href)="/g)].length,3);}
  if(p==='/docs/init.js'){assert.match(b,/url: '\.\.\/openapi.json'/);assert.match(b,/validatorUrl: null/);}
 }
 assert.equal((await fetch(base+'/docs/not-allowed.js')).status,404);
 assert.equal((await fetch(base+'/docs/',{method:'POST'})).status,405);
 assert.equal((await fetch(base+'/docs/',{headers:{origin:'https://denied.invalid'}})).status,403);
 const allowed=await fetch(base+'/openapi.json',{headers:{origin:'https://review.invalid'}});
 assert.equal(allowed.headers.get('access-control-allow-origin'),'https://review.invalid');
 for(const p of ['/api/summary','/api/proposals/1']){
  const r=await fetch(base+p+'?chainId=31337&deploymentId=review&cursor=unsupported');
  assert.equal(r.status,400);assert.equal((await r.json()).error.code,'INVALID_ARGUMENT');
 }
});
