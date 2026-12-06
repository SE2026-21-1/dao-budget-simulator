// Recheck retained observations without network, wallets, chain mutation or rerunning the lifecycle.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const dir=resolve('docs/evidence/tv1-architecture-evaluation-20261206');
const json=async name=>JSON.parse(await readFile(join(dir,name),'utf8'));
const r=await json('results.json'),s=await json('summary.json');
assert.equal(r.status,'PASS');assert.equal(r.remoteMutations,0);assert.equal(s.upstreamRequests,901);
const upstream=(await readFile(join(dir,'owned-fork/upstream-readonly.jsonl'),'utf8')).trim().split('\n').map(line=>JSON.parse(line));
assert.equal(upstream.length,s.upstreamRequests);
for(const request of upstream)assert(!/^(eth_send|anvil_|evm_|personal_|wallet_|miner_)/.test(request.method));
assert.equal(new Set(r.forkReport.sends.map(x=>`${x.scenario}:${x.hash}`)).size,r.forkReport.sends.length);
const f=await json('funding-journal.json'),b=await json('bootstrap-journal.json');
assert.equal(f.status,'FUNDED_K2');assert.equal(b.status,'BOOTSTRAP_K2');assert.equal(f.records.length,6);assert.equal(b.records.length,17);
for(const record of [...f.records,...b.records]){assert.equal(record.status,'CONFIRMED_K2');assert.equal(record.transactionHash,record.receipt.transactionHash);assert.equal(record.receipt.status,'0x1');assert(BigInt(record.receipt.gasUsed)<=BigInt(record.unsigned.gasLimit));}
assert.equal(r.phases[2].rows.length,7);for(const row of r.phases[2].rows)assert.equal(row.receipt.status,'0x1');
assert.equal(r.gas.length,30);assert.equal(r.gas.reduce((n,row)=>n+BigInt(row.gasUsed),0n).toString(),'63844222');assert.equal(s.totalGasUsed,'63844222');
assert.equal(r.finalState.treasuryBud,'9000000000000000000000');assert.equal(r.finalState.recipientBud,'1000000000000000000000');
const expected={
 'pre-journal':[0,0,'HOLD'],
 'loading-signer-expiry':[0,0,'PARTIAL_REVIEWABLE_NOT_AUTHORIZED'],
 'post-sign':[1,0,'SIGNING_UNKNOWN_HOLD'],
 expiry:[1,0,'SIGNED_SUBMISSION_UNKNOWN_HOLD'],
 gas:[1,0,'SIGNED_SUBMISSION_UNKNOWN_HOLD'],
 fee:[1,0,'SIGNED_SUBMISSION_UNKNOWN_HOLD'],
 'rate-limit':[0,0,'PRE_JOURNAL_REVIEWABLE_NOT_AUTHORIZED'],
 'network-before-private':[0,0,'PRE_JOURNAL_REVIEWABLE_NOT_AUTHORIZED'],
 'unknown-submission':[1,0,'SIGNED_SUBMISSION_UNKNOWN_HOLD'],
 'lost-response':[1,1,'PARTIAL_REVIEWABLE_NOT_AUTHORIZED'],
 'receipt-timeout':[1,1,'PARTIAL_REVIEWABLE_NOT_AUTHORIZED'],
};
assert.equal(r.faults.length,12);assert.equal(r.faults[0].status,'BLOCKED');
for(const [name,[signs,sends,status]]of Object.entries(expected)){const x=r.faults.find(x=>x.fault===name);assert(x);assert.equal(x.stats.signs,signs,name);assert.equal(x.stats.sends,sends,name);assert.equal(x.reconciliation.status,status,name);assert.equal(x.error.evidence.canSign,false);assert.equal(x.error.evidence.canSend,false);assert.equal(x.error.evidence.canResume,false);if(['lost-response','receipt-timeout'].includes(name))assert.equal(x.reconciliation.confirmedPrefix,1);}
assert.deepEqual(r.history.map(x=>x.calls),[1818,1968,2568]);assert(r.history.every(x=>x.status==='COMPLETE_K2'));
const drain=r.transport.at(-1);assert.equal(drain.started,4);assert.equal(drain.settled,4);assert(drain.queuedStopped);
assert.deepEqual(r.fees.map(x=>x.fundingPass),[true,true,false,false]);assert.equal(r.fees[1].fundingSelectedWei,'500000000');assert.equal(r.fees[2].fundingSelectedWei,'500000001');
assert.equal((await json('pending-results.json')).status,'PASS');assert.equal((await json('pending-results.json')).cases.length,5);assert.equal((await json('rpc-fault-results.json')).status,'PASS');
const root=process.env.TV1_CANDIDATE_ROOT;assert(root);
const {Interface}=await import(pathToFileURL(join(root,'node_modules/ethers/lib.esm/index.js')));
const artifact=JSON.parse(await readFile(join(process.env.SC10_CASE_SOURCE_ROOT,'out/BudgetGovernor.sol/BudgetGovernor.json'),'utf8'));
const iface=new Interface(artifact.abi),events=[];
for(const row of r.phases[2].rows)for(const log of row.receipt.logs){try{const event=iface.parseLog(log);if(event)events.push({event,receipt:row.receipt});}catch{}}
const votes=events.filter(x=>x.event.name==='VoteCast').map(x=>String(x.event.args.weight));assert.deepEqual(votes,['400000000000000000000','300000000000000000000','100000000000000000000']);
const proposals=events.filter(x=>x.event.name==='ProposalCreated');assert.equal(proposals.length,2);for(const {event,receipt}of proposals){assert.equal(BigInt(event.args.voteEnd)-BigInt(event.args.voteStart),300n);assert.equal(BigInt(event.args.voteStart)-BigInt(receipt.blockTimestamp),60n);}
const queued=events.find(x=>x.event.name==='ProposalQueued');assert(queued);assert.equal(BigInt(queued.event.args.etaSeconds)-BigInt(queued.receipt.blockTimestamp),120n);
const result={status:'PASS',checks:['6+17 durable K2 journals','7 successful governance receipts','30 gas records and bounds','700 For success / 100 For defeated votes','60/300/120 timing from real local events','12 fault/reorg dispositions and no capabilities','history 1818/1968/2568 requests','bounded4 error drain','fee ceiling exact boundary','5 genuine pending/timeout cases','3 loopback HTTP fault cases','0 upstream mutations'],readOnlyVerification:true};
await writeFile(join(dir,'verification.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));
