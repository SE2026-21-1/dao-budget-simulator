// Supplement: genuine pending/included/K2 on a new un-forked owned Anvil; public fake key only.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createServer} from 'node:net';
import {mkdir,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=process.env.TV1_CANDIDATE_ROOT;assert(root);
const {Wallet,id,toQuantity,keccak256}=await import(pathToFileURL(join(root,'node_modules/ethers/lib.esm/index.js')));
const {waitConfirmed}=await import(pathToFileURL(join(root,'scripts/governance_sepolia.mjs')));
const {waitForReceipt}=await import(pathToFileURL(join(root,'scripts/receipt.mjs')));
const output=resolve(process.env.TV1_OUTPUT??'docs/evidence/tv1-architecture-evaluation-20261206');
await mkdir(output,{recursive:true});
const server=createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));const port=server.address().port;await new Promise(r=>server.close(r));
const args=['--host','127.0.0.1','--port',String(port),'--chain-id','31337','--accounts','0','--no-mining','--base-fee','0','--silent'];
const child=spawn(process.env.SC10_CASE_ANVIL,args,{stdio:['ignore','pipe','pipe']});let diagnostics='';child.stderr.on('data',b=>diagnostics+=b);
const endpoint=`http://127.0.0.1:${port}`;
async function rpc(method,params=[]){assert.equal(new URL(endpoint).hostname,'127.0.0.1');assert.equal(child.exitCode,null);const r=await fetch(endpoint,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params}),signal:AbortSignal.timeout(1000)});const p=await r.json();if(p.error)throw new Error(JSON.stringify(p.error));return p.result;}
const report={classification:'OWNED_UNFORKED_ANVIL_31337_ONLY_NOT_OPERATIONAL_AUTHORITY',args,cases:[]};
try{
 for(let n=0;;n++){assert(n<100,'Anvil startup');try{if(await rpc('eth_chainId')==='0x7a69')break;}catch{}await new Promise(r=>setTimeout(r,20));}
 const wallet=new Wallet(id('TV1_PENDING_PUBLIC_TEST_KEY_ONLY'));await rpc('anvil_setBalance',[wallet.address,toQuantity(10n**18n)]);
 const initial=await rpc('evm_snapshot');
 const raw=await wallet.signTransaction({type:0,chainId:31337,nonce:0,to:wallet.address,value:0,gasLimit:500000,gasPrice:500000000});const hash=keccak256(raw);
 assert.equal(await rpc('eth_sendRawTransaction',[raw]),hash);assert.equal(await rpc('eth_getTransactionReceipt',[hash]),null);assert.equal((await rpc('eth_getTransactionByHash',[hash])).blockHash,null);
 await assert.rejects(waitConfirmed(rpc,hash,{pollMs:2,timeoutMs:40}),e=>e.code==='RECEIPT_TIMEOUT');report.cases.push({case:'genuine-pending',result:'RECEIPT_TIMEOUT',sends:1});
 await rpc('evm_mine');const included=await rpc('eth_getTransactionReceipt',[hash]);assert.equal(included.status,'0x1');
 await assert.rejects(waitConfirmed(rpc,hash,{pollMs:2,timeoutMs:40}),/K=2 timeout/);report.cases.push({case:'included-zero-descendants',result:'K2_TIMEOUT_NO_RESEND',sends:1});
 await rpc('anvil_mine',['0x2']);const confirmed=await waitConfirmed(rpc,hash,{pollMs:2,timeoutMs:100});assert.equal(confirmed.blockHash,included.blockHash);report.cases.push({case:'two-descendants',result:'CANONICAL_K2',receipt:confirmed,sends:1});
 await assert.rejects(waitForReceipt(()=>new Promise(()=>{}),hash,{pollIntervalMs:2,timeoutMs:30}),e=>e.code==='RECEIPT_TIMEOUT');report.cases.push({case:'hung-receipt-rpc',result:'BOUNDED_TIMEOUT'});
 assert.equal(await rpc('evm_revert',[initial]),true);assert.equal(await rpc('eth_getTransactionReceipt',[hash]),null);report.cases.push({case:'receipt-disappears-after-real-revert',result:'NO_RECEIPT_NOT_SUCCESS'});
 report.status='PASS';
}catch(error){report.status='FAIL';report.error=error.stack;throw error;}finally{child.kill('SIGTERM');await new Promise(r=>child.once('exit',r));report.stopped=true;report.diagnostics=diagnostics;await writeFile(join(output,'pending-results.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({status:report.status,cases:report.cases.length,stopped:report.stopped}));}
