import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { access, readFile } from 'node:fs/promises';
import { createApiServer } from './production/dist/indexer/api/server.js';
test('production-only compiled API imports packaged JSON and serves docs without dev dependencies',async(t)=>{
 await assert.rejects(access(new URL('./production/node_modules/tsx',import.meta.url)));
 const source=JSON.parse(await readFile('/tmp/dao-pr65-tv1-remediation-a9f9053/indexer/api/openapi.json','utf8'));
 const server=createApiServer({pool:{connect(){throw Error('Review-only offline database');}},cursorSecret:'x'.repeat(32)});
 t.after(()=>new Promise(r=>server.close(r)));server.listen(0,'127.0.0.1');await once(server,'listening');
 const base='http://127.0.0.1:'+server.address().port;
 for(const p of ['/docs/','/docs/init.js','/docs/swagger-ui.css','/docs/swagger-ui-bundle.js','/openapi.json']) {
  const r=await fetch(base+p);assert.equal(r.status,200,p);
  if(p==='/openapi.json')assert.deepEqual(await r.json(),source);
 }
 const r=await fetch(base+'/api/health?chainId=31337&deploymentId=review');assert.equal(r.status,503);
 assert.equal((await r.json()).data.database,'down');
 console.log('Compiled JSON bytes and runtime spec agree; local offline health503 is synthetic, no chain/DB proof.');
});
