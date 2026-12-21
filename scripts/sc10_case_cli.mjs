#!/usr/bin/env node
import assert from 'node:assert/strict';
import {constants} from 'node:fs';
import {open,lstat,realpath,readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {dirname,isAbsolute,join,parse,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {buildCaseProfile,validateCaseProfile,sha256,CaseError,SOURCE,ENDPOINT} from './sc10_case_profile.mjs';
import {executeCaseStage,reconcileCaseStage,proposeCaseStageSuffix,inspectCaseAttempt,copyFundingCampaignEvidenceBytes} from './sc10_case_execution.mjs';
import {createCaseReservations,CASE_ATTEMPT_LEDGER_DIRECTORY} from './sc10_case_journal.mjs';
import {auditCaseBootstrapPrefix} from './sc10_case_bootstrap.mjs';
import {loadCaseSigner,readCasePrivateFile} from './sc10_case_signers.mjs';
import {parsePublicJson} from './sepolia_public_json.mjs';
import {createRpc,loadProject} from './governance_local.mjs';
import {readLogPages} from './sc10_log_pages.mjs';
const helperRoot=fileURLToPath(new URL('../',import.meta.url));
const reviewed=['governance_sepolia.mjs','governance_local.mjs','governance_operations.mjs','receipt.mjs','deploy_sepolia.mjs','check_roles_sepolia.mjs','preflight_sepolia.mjs','sepolia_cli.mjs','check_sepolia_readonly.mjs','smoke_lifecycle.mjs'];
const readMethods=new Set(['eth_chainId','eth_blockNumber','eth_getBlockByNumber','eth_getBlockByHash','eth_getTransactionByHash','eth_getTransactionReceipt','eth_getBalance','eth_getTransactionCount','eth_getCode','eth_getStorageAt','eth_getLogs','eth_call']);
const encode=value=>Buffer.from(JSON.stringify(value,null,2)+'\n');
async function canonicalParent(path){
 assert(isAbsolute(path)&&resolve(path)===path);let current=parse(path).root;
 for(const part of dirname(path).slice(current.length).split('/').filter(Boolean)){current=join(current,part);const s=await lstat(current);assert(s.isDirectory()&&!s.isSymbolicLink());assert(s.uid===0||s.uid===process.getuid());assert((s.mode&0o022)===0||(s.uid===0&&(s.mode&0o1000)!==0));}
 assert.equal(await realpath(dirname(path)),dirname(path));
}
async function readPublic(path){
 await canonicalParent(path);assert.equal(await realpath(path),path);const h=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
 try{const s=await h.stat();assert(s.isFile()&&s.nlink===1&&s.size>0&&s.size<=4*1024*1024);const bytes=await h.readFile();assert(bytes.length<=4*1024*1024);return bytes;}finally{await h.close();}
}
async function outputNew(path,bytes){
 await canonicalParent(path);assert(!(path===CASE_ATTEMPT_LEDGER_DIRECTORY||path.startsWith(CASE_ATTEMPT_LEDGER_DIRECTORY+'/')));const h=await open(path,constants.O_WRONLY|constants.O_CREAT|constants.O_EXCL|constants.O_NOFOLLOW,0o600);
 try{await h.writeFile(bytes);await h.sync();}finally{await h.close();}const d=await open(dirname(path),'r');try{await d.sync();}finally{await d.close();}
}
async function verifySource(context,root){
 assert(isAbsolute(root)&&resolve(root)===root&&await realpath(root)===root);
 const git=args=>execFileSync('git',args,{cwd:root,stdio:['ignore','pipe','ignore']});assert.equal(git(['rev-parse','HEAD']).toString().trim(),SOURCE);git(['diff','--quiet','HEAD','--']);
 for(const name of reviewed)assert((await readFile(join(root,'scripts',name))).equals(await readFile(join(helperRoot,'scripts',name))));
 const project=await loadProject(root);assert.deepEqual(project.provenance,context.profile.manifestTemplate.provenance);
}
function verifyHelper(head){assert.match(head,/^[0-9a-f]{40}$/);const git=args=>execFileSync('git',args,{cwd:helperRoot,stdio:['ignore','pipe','ignore']});assert.equal(git(['rev-parse','HEAD']).toString().trim(),head);git(['diff','--quiet','HEAD','--']);for(const name of ['profile','execution','journal','bootstrap','signers','cli'])git(['ls-files','--error-unmatch',`scripts/sc10_case_${name}.mjs`]);git(['ls-files','--error-unmatch','scripts/sc10_log_pages.mjs']);}
function flags(argv,required,optional=[]){const out={};assert.equal(argv.length%2,0);for(let i=0;i<argv.length;i+=2){assert([...required,...optional].includes(argv[i])&&!Object.hasOwn(out,argv[i])&&argv[i+1]);out[argv[i]]=argv[i+1];}for(const key of required)assert(out[key]);return out;}
async function common(args){const profileBytes=await readPublic(args['--profile']),accountsBytes=await readPublic(args['--accounts']);const input={profileBytes,accountsBytes,approvedProfileSha256:args['--approve-profile-sha256'],approvedAccountsSha256:args['--approve-accounts-sha256']};const context=validateCaseProfile(input);await verifySource(context,args['--source-root']);return {input,context};}
const commonFlags=['--profile','--accounts','--approve-profile-sha256','--approve-accounts-sha256','--source-root'];
// Only simultaneous numbered eth_call reads share a POST. Never queue a write,
// actor observation, receipt, header, or latest/pending request. No retries.
function caseRpc(execute) {
  const single = createRpc(ENDPOINT);
  function read(method, params) {
    return single(method, params).catch(error => {
      // The pinned e17 transport asserts HTTP status before parsing JSON.
      if (error.code === 'ERR_ASSERTION' && error.message === `${method}: HTTP 429`) error.status = 429;
      throw error;
    });
  }
  let queue, nextId = 0;
  async function flush(entries) {
    try {
      const response = await fetch(ENDPOINT, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, redirect: 'error',
        signal: AbortSignal.timeout(15000), body: JSON.stringify(entries.map(entry => entry.request)),
      });
      if (!response.ok) throw Object.assign(new CaseError('RPC_BATCH_HTTP_FAILURE'), { status: response.status });
      const rows = await response.json();
      const remaining = new Map(entries.map(entry => [entry.request.id, entry]));
      if (!Array.isArray(rows) || rows.length !== entries.length) throw new CaseError('INVALID_RPC_BATCH');
      for (const row of rows) {
        const entry = remaining.get(row?.id);
        if (!entry || row.jsonrpc !== '2.0' || Object.hasOwn(row, 'error') || typeof row.result !== 'string')
          throw new CaseError('INVALID_RPC_BATCH');
        entry.result = row.result;
        remaining.delete(row.id);
      }
      for (const entry of entries) entry.resolve(entry.result);
    } catch (error) {
      for (const entry of entries) entry.reject(error);
    }
  }
  return (method, params = []) => {
    if (!readMethods.has(method) && !(execute && ['eth_gasPrice', 'eth_estimateGas', 'eth_sendRawTransaction'].includes(method)))
      throw new CaseError(execute ? 'EXECUTION_METHOD_DENIED' : 'READ_ONLY_METHOD_DENIED');
    if (method === 'eth_getLogs') return readLogPages(read, params);
    if (method === 'eth_sendRawTransaction') return single(method, params);
    if (method !== 'eth_call' || !/^0x(?:0|[1-9a-f][0-9a-f]*)$/.test(params[1])) return read(method, params);
    if (!queue) {
      queue = new Map();
      queueMicrotask(() => {
        // Forget the entire turn before dispatch. An identical request in
        // the next pass is a fresh observation even if this POST is pending.
        const entries = [...queue.values()];
        queue = undefined;
        for (let i = 0; i < entries.length; i += 8)
          void flush(entries.length <= 8 ? entries : entries.slice(i, i + 8));
      });
    }
    const key = JSON.stringify(params);
    if (!queue.has(key)) queue.set(key, { ...Promise.withResolvers(),
      request: { jsonrpc: '2.0', id: ++nextId, method, params: JSON.parse(key) } });
    return queue.get(key).promise;
  };
}
function readonlyRpc() { return caseRpc(false); }
function executionRpc() { return caseRpc(true); }
function publicJournal(bytes){
 const j=parsePublicJson(bytes);
 if(j.format==='dao-budget-sc10-funding-campaign-evidence-v1')return copyFundingCampaignEvidenceBytes(bytes);
 assert.equal(j.format,'dao-budget-sc10-case-journal-v1');const allowed=new Set(['format','caseId','stage','profileSha256','accountsSha256','authoritySha256','authorityRaw','helperSha','deploymentSource','chainId','confirmations','prerequisiteJournalSha256','prerequisiteJournalRaw','initialBalancesWei','records','receipts','status','failure']);assert(Object.keys(j).every(k=>allowed.has(k)));assert.equal(j.deploymentSource,SOURCE);assert(Array.isArray(j.records)&&Array.isArray(j.receipts));
 function scan(v){if(v&&typeof v==='object')for(const [k,x]of Object.entries(v)){assert(!['password','privatekey','mnemonic','seed','keystore','signedraw','rawtransaction'].includes(k.toLowerCase()));scan(x);}}
 scan(j);for(const key of ['authorityRaw','prerequisiteJournalRaw'])if(j[key])scan(parsePublicJson(j[key]));return bytes;
}
export async function main(argv){
 try{
  if(argv.length===1&&argv[0]==='--help'){console.log('SC10 case-profile adapter candidate; NO authority from this CLI. Commands: profile, validate, execute, reconcile, inspect-attempt, propose-suffix, export-journal. profile builds new profile-v2/TTL480; validate retains historical profile-v1/TTL300 support. No accepted profile/hash/helper/campaign is migrated. profile/validate never sign or connect to RPC. execute needs exact profile/map/authority/helper approvals, stage FUNDING or BOOTSTRAP, source-root e17, NEW journal and fixed durable attempt ledger; BOOTSTRAP additionally needs approved complete funding evidence and six-signer trust. New case-authority-v2 binds TTL480; historical case-authority-v1 stays TTL300 without extension. Password ONLY anonymous pipe FD3 after durable attempt+journal. No ledger override, retry/resume/replacement or DEMO execution. Readonly reconciliation never unlocks/signs/sends; suffix output is NOT authority. TIMING_NO_GO; no installation or real execution authority.');return 0;}
  const [command,...rest]=argv;
  if(command==='profile'){
   const names=['--case-id','--accounts','--basis','--provenance','--manifest','--approve-accounts-sha256','--approve-basis-sha256','--approve-provenance-sha256','--approve-manifest-sha256','--source-root','--output'];const a=flags(rest,names);
   const accountsBytes=await readPublic(a['--accounts']);const profile=buildCaseProfile({caseId:a['--case-id'],accountsBytes,basisBytes:await readPublic(a['--basis']),provenanceBytes:await readPublic(a['--provenance']),manifestBytes:await readPublic(a['--manifest']),approvedAccountsSha256:a['--approve-accounts-sha256'],approvedBasisSha256:a['--approve-basis-sha256'],approvedProvenanceSha256:a['--approve-provenance-sha256'],approvedManifestSha256:a['--approve-manifest-sha256']});
   const bytes=encode(profile),context=validateCaseProfile({profileBytes:bytes,accountsBytes,approvedProfileSha256:sha256(bytes),approvedAccountsSha256:a['--approve-accounts-sha256']});await verifySource(context,a['--source-root']);await outputNew(a['--output'],bytes);console.log(JSON.stringify({status:'PROFILE_BUILT_NOT_AUTHORITY',caseId:profile.caseId,profileSha256:sha256(bytes)}));return 0;
  }
  if(command==='validate'){const a=flags(rest,commonFlags);const {context}=await common(a);console.log(JSON.stringify({status:'PROFILE_VALID_NOT_AUTHORITY',caseId:context.profile.caseId,profileSha256:context.profileSha256}));return 0;}
  if(command==='execute'){
   const required=[...commonFlags,'--stage','--authority','--approve-authority-sha256','--approve-helper-head','--journal','--signer-config'];const a=flags(rest,required,['--funding-journal','--approve-funding-journal-sha256']);assert(['FUNDING','BOOTSTRAP'].includes(a['--stage']));
   const {input,context}=await common(a);verifyHelper(a['--approve-helper-head']);const authorityBytes=await readPublic(a['--authority']);
   if(a['--stage']==='BOOTSTRAP')assert(a['--funding-journal']&&a['--approve-funding-journal-sha256']);else assert(!a['--funding-journal']&&!a['--approve-funding-journal-sha256']);
   const prerequisiteJournalBytes=a['--funding-journal']?publicJournal(await readPublic(a['--funding-journal'])):undefined;
   const inputPaths=[a['--profile'],a['--accounts'],a['--authority'],...(a['--funding-journal']?[a['--funding-journal']]:[])];
   const reservations=await createCaseReservations({journalPath:a['--journal'],inputPaths,caseId:context.profile.caseId,profileSha256:context.profileSha256,stage:a['--stage'],deployer:context.accounts.deployer});
   const result=await executeCaseStage({...input,stage:a['--stage'],helperSha:a['--approve-helper-head'],authorityBytes,approvedAuthoritySha256:a['--approve-authority-sha256'],prerequisiteJournalBytes,approvedPrerequisiteJournalSha256:a['--approve-funding-journal-sha256'],rpc:executionRpc(),...reservations,bootstrapAudit:options=>auditCaseBootstrapPrefix({...options,root:a['--source-root']}),loadSigner:signingContext=>loadCaseSigner({context:signingContext,stage:a['--stage'],configPath:a['--signer-config']})});
   console.log(JSON.stringify({status:result.status,caseId:context.profile.caseId,stage:a['--stage'],confirmed:result.receipts.length,recovery:'No rerun; reconcile the preserved journal. Funding grants no bootstrap authority.'}));return 0;
  }
  if(command==='reconcile'||command==='propose-suffix'){
   const required=[...commonFlags,'--stage','--public-journal','--approve-journal-sha256','--output',...(command==='propose-suffix'?['--authority','--approve-authority-sha256']:[])];const a=flags(rest,required);const {input}=await common(a);
   const options={...input,stage:a['--stage'],journalBytes:publicJournal(await readPublic(a['--public-journal'])),approvedJournalSha256:a['--approve-journal-sha256'],rpc:readonlyRpc(),bootstrapAudit:x=>auditCaseBootstrapPrefix({...x,root:a['--source-root']})};
   if(command==='propose-suffix'){options.authorityBytes=await readPublic(a['--authority']);options.approvedAuthoritySha256=a['--approve-authority-sha256'];}
   const result=command==='reconcile'?await reconcileCaseStage(options):await proposeCaseStageSuffix(options);await outputNew(a['--output'],encode(result));console.log(JSON.stringify({status:result.status,canSign:false,canSend:false,canResume:false}));return 0;
  }
  if(command==='inspect-attempt'){
   const a=flags(rest,[...commonFlags,'--stage','--public-attempt','--approve-attempt-sha256','--output']);const {input}=await common(a);const result=inspectCaseAttempt({...input,stage:a['--stage'],attemptBytes:await readPublic(a['--public-attempt']),approvedAttemptSha256:a['--approve-attempt-sha256']});await outputNew(a['--output'],encode(result));console.log(JSON.stringify(result));return 0;
  }
  if(command==='export-journal'){
   const a=flags(rest,['--private-journal','--approve-journal-sha256','--output']);const bytes=await readCasePrivateFile(a['--private-journal']);assert.equal(sha256(bytes),a['--approve-journal-sha256']);await outputNew(a['--output'],publicJournal(bytes));console.log(JSON.stringify({status:'PUBLIC_JOURNAL_EXPORTED_NO_AUTHORITY',sha256:sha256(bytes)}));return 0;
  }
  throw new CaseError('UNKNOWN_CASE_COMMAND');
 }catch(error){console.error(JSON.stringify({status:'FAIL_STOP',error:error instanceof CaseError?error.code:'CASE_CLI_FAILED',failureEvidence:error instanceof CaseError?error.failureEvidence??null:null,recovery:'Preserve attempts, journals and identities. No resend, rerun, guard reset or automatic resume.'}));return 1;}
}
// Shared boundary helpers; continuation commands retain the same source/private/RPC gates.
export { common, commonFlags, flags, verifyHelper, readPublic, outputNew, readonlyRpc, executionRpc };
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))process.exitCode=await main(process.argv.slice(2));
