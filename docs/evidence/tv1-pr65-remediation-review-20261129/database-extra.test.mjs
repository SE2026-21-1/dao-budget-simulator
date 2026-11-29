// Review-only harness: original tests/source are imported unchanged at exact HEAD.
import '/tmp/dao-pr65-tv1-remediation-a9f9053/tests/api/server.test.mjs';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import pg from '/tmp/dao-pr65-tv1-remediation-a9f9053/node_modules/pg/lib/index.js';
import { createApiServer } from '/tmp/dao-pr65-tv1-remediation-a9f9053/indexer/api/server.ts';
test('TV1 remediation: summary/detail cursor rejection and paired snapshot pins on owned PostgreSQL',async(t)=>{
 const pool=new pg.Pool({connectionString:process.env.BE05_TEST_DATABASE_URL});
 const server=createApiServer({pool,cursorSecret:'review-only-cursor-secret-'.repeat(2)});
 t.after(async()=>{await new Promise(r=>server.close(r));await pool.end();});
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const base='http://127.0.0.1:'+server.address().port;
 const scope={chainId:'31337',deploymentId:'be05-http-integration'};
 const get=async(p,q={})=>{const r=await fetch(base+p+'?'+new URLSearchParams({...scope,...q}));return{status:r.status,body:await r.json()};};
 const summary=await get('/api/summary');assert.equal(summary.status,200,JSON.stringify(summary.body));
 const list=await get('/api/proposals',{limit:'1'});assert.equal(list.status,200);
 const detail='/api/proposals/'+list.body.data[0].proposalId;
 const pins={asOfBlock:summary.body.context.asOfBlock,asOfBlockHash:summary.body.context.asOfBlockHash};
 for(const p of ['/api/summary',detail]){
  assert.equal((await get(p)).status,200);
  const pinned=await get(p,pins);assert.equal(pinned.status,200);assert.equal(pinned.body.context.asOfBlockHash,pins.asOfBlockHash);
  for(const q of [{cursor:'abc.def'},{asOfBlock:pins.asOfBlock},{asOfBlockHash:pins.asOfBlockHash},{...pins,asOfBlockHash:'invalid'}]){
   const r=await get(p,q);assert.equal(r.status,400,JSON.stringify({p,q,r}));assert.equal(r.body.error.code,'INVALID_ARGUMENT');
  }
 }
 console.log('Pinned summary/detail at H/hash:',JSON.stringify(pins));
});
