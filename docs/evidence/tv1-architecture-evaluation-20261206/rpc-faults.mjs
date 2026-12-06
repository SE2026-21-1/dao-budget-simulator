// Actual loopback HTTP faults against the existing read-only indexer transport.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=process.env.TV1_CANDIDATE_ROOT;assert(root);
const {HttpRpc}=await import(pathToFileURL(join(root,'indexer/rpc.ts')));
let mode,requests=[],count=0;const backoffs=[];
const server=createServer(async(req,res)=>{let body='';for await(const chunk of req)body+=chunk;const p=JSON.parse(body);requests.push(p);count++;
 if(mode==='reset'){req.socket.destroy();return;}
 if(mode==='timeout')return;
 if(mode==='rate-limit'&&count<3){res.writeHead(429,{'retry-after':'1'});res.end();return;}
 res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({jsonrpc:'2.0',id:p.id,result:'0x1'}));
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const url=`http://127.0.0.1:${server.address().port}`;
const report={classification:'LOOPBACK_HTTP_FAULTS_ONLY_BACKOFF_SLEEP_RECORDED_NOT_ELAPSED',cases:[]};
try{
 for(mode of ['rate-limit','timeout','reset']){
  requests=[];count=0;backoffs.length=0;const t=performance.now();
  const rpc=new HttpRpc(url,30,{maxAttempts:mode==='rate-limit'?4:2,random:()=>0,sleep:async delay=>backoffs.push(delay)});
  if(mode==='rate-limit'){assert.equal(await rpc.call('eth_blockNumber',[]),'0x1');assert.equal(count,3);assert.deepEqual(backoffs,[1000,1000]);}
  else {await assert.rejects(rpc.call('eth_blockNumber',[]),e=>e.code==='RPC_UNAVAILABLE');assert.equal(count,2);}
  assert.equal(new Set(requests.map(p=>p.id)).size,1);
  report.cases.push({mode,attempts:count,elapsedMs:performance.now()-t,backoffDelaysMs:[...backoffs],sameLogicalRequestId:true});
 }
 report.status='PASS';
}catch(error){report.status='FAIL';report.error=error.stack;throw error;}finally{server.closeAllConnections();await new Promise(r=>server.close(r));await writeFile(resolve('docs/evidence/tv1-architecture-evaluation-20261206/rpc-fault-results.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));}
