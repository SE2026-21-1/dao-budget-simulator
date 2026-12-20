import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,chmod,rm} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {Wallet,encryptKeystoreJson} from 'ethers';
const loader=new URL('../scripts/sc10_case_signers.mjs',import.meta.url).href;
const roles=['deployer','funding','A','B','C','D'];const password='SYNTHETIC_ONLY_not_a_real_password';
async function fixture(t,stage='FUNDING'){
 const root=await mkdtemp('/tmp/sc10-synthetic-signers-');await chmod(root,0o700);t.after(()=>rm(root,{recursive:true}));
 const accounts={},signers={};for(const [i,role]of roles.entries()){const wallet=new Wallet('0x'+BigInt(i+101).toString(16).padStart(64,'0'));accounts[role]=wallet.address;if(stage==='BOOTSTRAP'||role==='deployer'){const path=root+'/'+role+'.json';await writeFile(path,await encryptKeystoreJson({address:wallet.address,privateKey:wallet.privateKey},password,{scrypt:{N:2,r:8,p:1}}),{mode:0o600});signers[role]={path};}}
 const context={profile:{caseId:'synthetic-signer-case',owner:'dung0611'},accountsSha256:'a'.repeat(64),accounts};const config={format:'dao-budget-sc10-case-signers-v1',caseId:context.profile.caseId,owner:'dung0611',deploymentSource:'e17ef61a8a51518005c38b0808cdc06fe7a68bbf',accountsSha256:context.accountsSha256,signers};const path=root+'/config.json';await writeFile(path,JSON.stringify(config),{mode:0o600});return {root,path,context,config};
}
async function run(f,stage='FUNDING',pass=password,anonymous=true,row){
 const code=`globalThis.fetch=()=>{throw Error('NETWORK_DENIED')};const net=await import('node:net');net.default.Socket.prototype.connect=function(){throw Error('NETWORK_DENIED')};const {loadCaseSigner}=await import(${JSON.stringify(loader)});const {Transaction}=await import('ethers');try{const context=JSON.parse(process.argv[1]);const sign=await loadCaseSigner({context,stage:process.argv[2],configPath:process.argv[3]},${JSON.stringify(row)});const role=process.argv[2]==='BOOTSTRAP'?'A':'deployer';const from=context.accounts[role];const raw=await sign({from,to:from,type:0,chainId:31337n,nonce:0,value:0n,gasLimit:21000n,gasPrice:1n,data:'0x'});console.log(JSON.stringify({from:Transaction.from(raw).from,signed:Transaction.from(raw).isSigned()}));}catch(error){console.log(JSON.stringify({error:error.code??'FAILED'}));process.exitCode=1;}`;
 const args=['--input-type=module','-e',code,JSON.stringify(f.context),stage,f.path];
 const child=anonymous?spawn('bash',['-c',row?'exec "$@" 5< <(cat)':'exec "$@" 3< <(cat)','synthetic-pipe',process.execPath,...args],{cwd:new URL('../',import.meta.url),stdio:['pipe','pipe','pipe']}):spawn(process.execPath,args,{cwd:new URL('../',import.meta.url),stdio:['ignore','pipe','pipe','ignore']});
 let out='',err='';child.stdout.on('data',b=>out+=b);child.stderr.on('data',b=>err+=b);if(anonymous){child.stdin.on('error',()=>{});child.stdin.end(pass+'\n');}const exit=await new Promise(resolve=>child.on('close',resolve));assert(!out.includes(password)&&!err.includes(password));return {exit,out,err,result:JSON.parse(out)};
}
test('SYNTHETIC funding decrypts only the bound deployer through anonymous FD3',async t=>{const f=await fixture(t);const r=await run(f);assert.equal(r.exit,0,r.err);assert.deepEqual(r.result,{from:f.context.accounts.deployer,signed:true});});
test('SYNTHETIC bootstrap loads all six bound encrypted signers and signs the selected role',async t=>{const f=await fixture(t,'BOOTSTRAP');const r=await run(f,'BOOTSTRAP');assert.equal(r.exit,0,r.err);assert.equal(r.result.from,f.context.accounts.A);});
test('TX-r1 row reads only its own key and dedicated pipe, not the entire stage', async t => {
  const f = await fixture(t, 'BOOTSTRAP');
  await chmod(f.config.signers.D.path, 0o644);
  const load = (role, fd) => run(f, 'BOOTSTRAP', password, true, { role, fd });
  assert.deepEqual((await load('A', 5)).result, { from: f.context.accounts.A, signed: true });
  assert.equal((await load('B', 5)).result.error, 'UNAPPROVED_SIGNER');
  assert.equal((await load('A', 3)).result.error, 'CASE_SIGNER_LOAD_FAILED');
});
test('SYNTHETIC wrong password fails closed with sanitized output',async t=>{const f=await fixture(t);const r=await run(f,'FUNDING','wrong');assert.equal(r.exit,1);assert.deepEqual(r.result,{error:'CASE_SIGNER_LOAD_FAILED'});});
test('SYNTHETIC wrong address, unsafe modes and excessive KDF are rejected before decryption',async t=>{for(const kind of ['address','mode','kdf']){const f=await fixture(t);if(kind==='address')f.context.accounts.deployer=f.context.accounts.A;if(kind==='mode')await chmod(f.config.signers.deployer.path,0o644);if(kind==='kdf'){const p=f.config.signers.deployer.path;const store=JSON.parse(await readFile(p));store.Crypto??=store.crypto;if(store.crypto)delete store.crypto;store.Crypto.kdfparams.n=1073741824;await writeFile(p,JSON.stringify(store));}const r=await run(f);assert.equal(r.exit,1);assert.deepEqual(r.result,{error:'CASE_SIGNER_LOAD_FAILED'});}});
test('SYNTHETIC non-anonymous FD and mismatched case binding never yield a signer',async t=>{const f=await fixture(t);assert.equal((await run(f,'FUNDING',password,false)).exit,1);f.context.profile.caseId='wrong-case';assert.equal((await run(f)).exit,1);});
