#!/usr/bin/env node
// Builtins only until the external approval, exact HEAD/clean tree and executable gate passes.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const ROOT=resolve(fileURLToPath(new URL('../../',import.meta.url)));
function approve(){
 const controller=fileURLToPath(new URL('./dao-sc10-funding-222-controller.py',import.meta.url));
 return JSON.parse(execFileSync('/usr/bin/python3',['-I',controller,'installation'],{
  cwd:ROOT,stdio:['ignore','pipe','pipe'],env:{PATH:'/usr/bin:/bin',LANG:'C.UTF-8'}
 }).toString());
}
async function load(installation){
 const [{createPublicHelper},cli,engine,{createRpc},{ENDPOINT,quantity,uint},{parsePublicJson}]=await Promise.all([
  import('./public-core.mjs'),import('../../scripts/sc10_case_cli.mjs'),
  import('../../scripts/sc10_case_execution.mjs'),import('../../scripts/governance_local.mjs'),
  import('../../scripts/sc10_case_profile.mjs'),import('../../scripts/sepolia_public_json.mjs')
 ]);
 return createPublicHelper({installation,cli,engine,createRpc,ENDPOINT,quantity,uint,parsePublicJson});
}
// In-process dependency seam for synthetic tests; no CLI/environment overrides exist.
export async function start(argv,dependencies={}){
 const installation=await (dependencies.approve??approve)();
 assert.equal(installation.root,ROOT);
 assert.equal(process.version,'v24.15.0');
 assert.equal(process.execPath,installation.nodeExecutable);
 const helper=await (dependencies.load??load)(installation);
 return helper.main(argv);
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{console.log(JSON.stringify(await start(process.argv.slice(2))));}
 catch{console.error(JSON.stringify({status:'FAIL_STOP',error:'APPROVED_PUBLIC_HANDOFF_VALIDATION_FAILED'}));process.exitCode=1;}
}
