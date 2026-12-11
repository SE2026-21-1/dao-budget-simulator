#!/usr/bin/env node
// Builtins only until this route's external installation approval succeeds.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const ROOT=resolve(fileURLToPath(new URL('../../',import.meta.url)));
function approve(){
  const controller=fileURLToPath(new URL('./dao-sc10-funding-222-ttl720-v6-controller.py',import.meta.url));
  return JSON.parse(execFileSync('/usr/bin/python3',['-I','-B',controller,'installation'],{
    cwd:ROOT,stdio:['ignore','pipe','pipe'],env:{PATH:'/usr/bin:/bin',LANG:'C.UTF-8'}
  }).toString());
}
// Object dependencies are synthetic-test seams, never command-line/environment selectors.
export async function startCandidate(argv,dependencies={}){
  const installation=await (dependencies.approve??approve)();
  assert.equal(installation.format,'sc10-funding-222-approved-installation-v5');
  const {start}=await import('./dao-sc10-funding-222-public.mjs');
  return start(argv,{approve:()=>installation,...(dependencies.load?{load:dependencies.load}:{})});
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{console.log(JSON.stringify(await startCandidate(process.argv.slice(2))));}
  catch{console.error(JSON.stringify({status:'FAIL_STOP',error:'V6_CANDIDATE_INSTALLATION_NOT_APPROVED'}));process.exitCode=1;}
}
