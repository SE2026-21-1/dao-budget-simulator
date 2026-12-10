#!/usr/bin/env node
// Candidate descriptor approval precedes every implementation import.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const ROOT=resolve(fileURLToPath(new URL('../../',import.meta.url)));
export async function startCandidate(argv) {
  const controller=fileURLToPath(new URL('./dao-sc10-funding-222-ttl720-controller.py',import.meta.url));
  const installation=JSON.parse(execFileSync('/usr/bin/python3',['-I','-B',controller,'installation'],{
    cwd:ROOT,stdio:['ignore','pipe','pipe'],env:{PATH:'/usr/bin:/bin',LANG:'C.UTF-8'}
  }).toString());
  assert.equal(installation.format,'sc10-funding-222-approved-installation-v4');
  const {start}=await import('./dao-sc10-funding-222-public.mjs');
  return start(argv,{approve:()=>installation});
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  try {console.log(JSON.stringify(await startCandidate(process.argv.slice(2))));}
  catch {console.error(JSON.stringify({status:'FAIL_STOP',error:'CANDIDATE_INSTALLATION_NOT_APPROVED'}));process.exitCode=1;}
}
