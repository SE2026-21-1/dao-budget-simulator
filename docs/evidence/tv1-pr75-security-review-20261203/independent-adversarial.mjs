import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { createCipheriv, pbkdf2Sync, randomBytes } from 'node:crypto';
import { mkdtemp, mkdir, writeFile, readFile, chmod, cp, lstat, readdir, rm, symlink, link } from 'node:fs/promises';
import { tmpdir } from 'node:os'; import { join, resolve } from 'node:path';
import { Wallet, keccak256, concat, encryptKeystoreJson } from '../source/node_modules/ethers/lib.esm/index.js';
const root = resolve(import.meta.dirname, '../source');
const originalRoot = resolve(import.meta.dirname, '../original');
const guard = join(import.meta.dirname, 'independent-guard.mjs');
const sourcePin = 'e17ef61a8a51518005c38b0808cdc06fe7a68bbf';
const roles = ['A','B','C','D','funding','deployer','caller','recipient','outsider'];
const boot = ['A','B','C','D','funding','deployer'];
const group = r => boot.includes(r) ? 'bootstrap' : 'demo';
const passwords = ['TV1-SYNTHETIC-bootstrap-741!','TV1-SYNTHETIC-demo-852!'];
const owner = 'TV1-independent-SYNTHETIC';
const wallets = Object.fromEntries(roles.map(r => [r, Wallet.createRandom()]));
const secrets = [...passwords, ...Object.values(wallets).flatMap(w => [w.privateKey, w.privateKey.slice(2), w.mnemonic.phrase])];
const parent = await mkdtemp(join(tmpdir(), 'TV1-SYNTHETIC-PR75-')); await chmod(parent, 0o700);
let serial = 0, passed = 0;
const fresh = prefix => join(parent, `${prefix}-${serial++}`);
const original = fresh('source'); await mkdir(original, { mode: 0o700 });
await mkdir(join(original,'bootstrap'), {mode:0o700}); await mkdir(join(original,'demo'), {mode:0o700});
await writeFile(join(original,'PREPARATION.json'), JSON.stringify({approvedSourceCommit:sourcePin,signerOwner:owner}), {mode:0o600});
function fixture(w,pw) {
 const salt=randomBytes(32), iv=randomBytes(16), key=pbkdf2Sync(pw,salt,19,32,'sha256');
 const c=createCipheriv('aes-128-ctr',key.subarray(0,16),iv);
 const ciphertext=Buffer.concat([c.update(Buffer.from(w.privateKey.slice(2),'hex')),c.final()]);
 const v={version:3,id:'TV1-SYNTHETIC',extension:{arbitrary:'preserve \\u0000 and whitespace'},crypto:{cipher:'aes-128-ctr',cipherparams:{iv:iv.toString('hex')},ciphertext:ciphertext.toString('hex'),kdf:'pbkdf2',kdfparams:{c:19,dklen:32,prf:'hmac-sha256',salt:salt.toString('hex')},mac:keccak256(concat([key.subarray(16),ciphertext])).slice(2)}};
 key.fill(0); return v;
}
for (const r of roles) await writeFile(join(original,group(r),r), ` \r\n${JSON.stringify(fixture(wallets[r],passwords[boot.includes(r)?0:1]),null,3)}\n`, {mode:0o600});
const map={format:'dao-budget-sepolia-accounts-v1',chainId:'11155111',approvedSourceCommit:sourcePin,signerOwner:owner,accounts:Object.fromEntries(roles.map(r=>[r,wallets[r].address]))};
const expected=fresh('expected')+'.json'; await writeFile(expected,JSON.stringify(map),{mode:0o600});
async function snap(path) { const result={}; for(const n of await readdir(path)){ const p=join(path,n), s=await lstat(p); result[n]=s.isDirectory()?await snap(p):s.isSymbolicLink()?'SYMLINK':s.isFile()?(await readFile(p)).toString('hex'):'NONREGULAR'; } return result; }
async function copy(){const p=fresh('copy');await cp(original,p,{recursive:true});return p;}
async function mutate(s,r,fn){ const p=join(s,group(r),r),v=JSON.parse(await readFile(p)); fn(v); await writeFile(p,JSON.stringify(v)); }
async function run(script,args,options={}) {
 const command=[process.execPath,'--import',guard,join(options.original?originalRoot:root,'scripts',script),...args];
 const shell=options.fileFd?'IFS= read -r a; IFS= read -r b; file="$1"; shift; exec "$@" 3<"$file" 4< <(printf "%s" "$b")':'IFS= read -r a; IFS= read -r b; exec "$@" 3< <(printf "%s" "$a") 4< <(printf "%s" "$b")';
 const env={...process.env,TV1_PARTIAL:options.partial?'1':'0'};
 for(const secret of secrets){ assert(!command.join('\0').includes(secret)); assert(!Object.values(env).some(v=>v.includes(secret))); }
 const child=spawn('bash',['--noprofile','--norc','-c',shell,'TV1-synthetic',...(options.fileFd?[expected]:[]),...command],{cwd:root,env,stdio:['pipe','pipe','pipe']});
 let out='',err='';child.stdout.on('data',d=>out+=d);child.stderr.on('data',d=>err+=d);child.stdin.on('error',()=>{});child.stdin.end((options.passwords??passwords).join('\n')+'\n');
 const timer=setTimeout(()=>child.kill('SIGKILL'),10000);
 const code=await new Promise((yes,no)=>{child.on('error',no);child.on('close',yes)});clearTimeout(timer);
 assert.notEqual(code,null,'timeout/signal');assert.notEqual(code,90,'network/signing attempt');
 for(const secret of [...secrets,...(options.passwords??[])]) assert(!(out+err).includes(secret),'secret in stdout/stderr');
 if(code!==0){assert.equal(out,'');assert.deepEqual(Object.keys(JSON.parse(err)).sort(),['code','recovery','status']);}
 console.log(JSON.stringify({script,code,stdout:out.trim(),stderr:err.trim()}));return {code,out,err};
}
const toolkit=s=>['--directory',s,'--approved-source',sourcePin,'--signer-owner',owner];
const args=(s,d,e=expected)=>['--source-directory',s,'--destination-directory',d,'--expected-map',e,'--approved-source',sourcePin,'--signer-owner',owner,'--password-fd','3','--demo-password-fd','4'];
const norm=(s,d,o,e)=>run('normalize_sepolia_keystores.mjs',args(s,d,e),o);
async function reject(s,options={},e=expected,expectedCode){const d=fresh('destination'),before=await snap(s),v=await norm(s,d,options,e);assert.equal(v.code,1);if(expectedCode)assert.equal(JSON.parse(v.err).code,expectedCode);assert.deepEqual(await snap(s),before);await assert.rejects(lstat(d),{code:'ENOENT'});}
async function check(name,fn){await fn();passed++;console.log('PASS '+name);}
try {
if (!process.argv.includes('--repro-only')) {
await check('A/I/J/K/L all nine roles, exact source/cipher preservation, ORIGINAL 01fe9d0 exporter-validator roundtrip',async()=>{
 const s=await copy(),d=fresh('normalized'),before=await snap(s);
 assert.equal((await run('prepare_sepolia_accounts.mjs',['export',...toolkit(s)],{original:true})).code,1);
 const r=await norm(s,d);assert.equal(r.code,0);assert.equal(JSON.parse(r.out).rolesVerified,9);assert.deepEqual(await snap(s),before);
 assert.deepEqual(await readFile(join(d,'PREPARATION.json')),await readFile(join(s,'PREPARATION.json')));
 for(const role of roles){const p=join(d,group(role),role),b=await readFile(p,'utf8'),old=await readFile(join(s,group(role),role),'utf8'),v=JSON.parse(b);assert.equal(b.replace(`"address":"${wallets[role].address.slice(2).toLowerCase()}",`,''),old);assert.deepEqual(v.crypto,JSON.parse(old).crypto);assert.equal((await lstat(p)).mode&0o7777,0o600);assert.equal((await lstat(p)).uid,process.getuid());}
 for(const p of [d,join(d,'bootstrap'),join(d,'demo')])assert.equal((await lstat(p)).mode&0o7777,0o700);
 assert.equal((await run('prepare_sepolia_accounts.mjs',['export',...toolkit(d)],{original:true})).code,0);
 assert.equal((await run('validate_sepolia_accounts.mjs',[...toolkit(d),'--password-fd','3','--demo-password-fd','4'],{original:true})).code,0);
 assert.deepEqual(JSON.parse(await readFile(join(d,'accounts.json'))),map);
});
await check('B wrong bootstrap AND demo passwords',async()=>{for(const p of [['TV1-wrong',passwords[1]],[passwords[0],'TV1-wrong']])await reject(await copy(),{passwords:p},expected,'UNLOCK_OR_ADDRESS_FAILED');});
await check('C wrong expected address',async()=>{const m=structuredClone(map);m.accounts.A=Wallet.createRandom().address;const e=fresh('map');await writeFile(e,JSON.stringify(m),{mode:0o600});await reject(await copy(),{},e,'DERIVED_ADDRESS_MISMATCH');});
await check('D swap encrypted role files with no address metadata',async()=>{const s=await copy(),a=join(s,'bootstrap/A'),b=join(s,'bootstrap/B'),av=await readFile(a),bv=await readFile(b);await writeFile(a,bv);await writeFile(b,av);await reject(s,{},expected,'DERIVED_ADDRESS_MISMATCH');});
await check('E malformed hostile crypto/KDF rejects BEFORE password read',async()=>{
 const mutations=[v=>v.crypto.kdfparams.c=10000001,v=>v.crypto.kdfparams.c=0,v=>v.crypto.kdfparams.c=1.5,v=>v.crypto.kdfparams.c='19',v=>v.crypto.kdfparams.dklen=64,v=>v.crypto.kdfparams.salt='ff'.repeat(65),v=>v.crypto.kdfparams.salt='zz',v=>v.crypto.kdfparams.prf='hmac-sha512',v=>v.crypto.cipher='aes-256-ctr',v=>v.crypto.mac='00',v=>v.crypto.cipherparams.iv='00',v=>v.crypto.kdfparams=null,v=>v.Crypto=v.crypto,v=>v.crypto.KDFPARAMS=v.crypto.kdfparams,v=>{v.crypto.kdf='scrypt';v.crypto.kdfparams={n:2**30,r:8,p:1,dklen:32,salt:'00'}},v=>{v.crypto.kdf='scrypt';v.crypto.kdfparams={n:3,r:8,p:1,dklen:32,salt:'00'}},v=>{v.crypto.kdf='scrypt';v.crypto.kdfparams={n:1048576,r:32,p:16,dklen:32,salt:'00'}}];
 for(const fn of mutations){const s=await copy();await mutate(s,'outsider',fn);const d=fresh('badkdf');const result=await norm(s,d,{fileFd:true});assert.equal(result.code,1);assert.notEqual(JSON.parse(result.err).code,'PASSWORD_PIPE_REQUIRED');await assert.rejects(lstat(d),{code:'ENOENT'});}
});
await check('E malformed JSON and invalid UTF8',async()=>{for(const bytes of [Buffer.from('{"bad":'),Buffer.from([0xff,0xfe])]){const s=await copy();await writeFile(join(s,'bootstrap/A'),bytes);await reject(s);}});
await check('existing address mismatch and encrypted key/metadata mismatch',async()=>{let s=await copy();await mutate(s,'A',v=>v.address=wallets.B.address.slice(2).toLowerCase());await reject(s,{},expected,'EXISTING_ADDRESS_MISMATCH');s=await copy();const other=JSON.parse(await readFile(join(s,'bootstrap/B'))).crypto;await mutate(s,'A',v=>{v.address=wallets.A.address.slice(2).toLowerCase();v.crypto=other});await reject(s,{},expected,'UNLOCK_OR_ADDRESS_FAILED');});
await check('I existing correct address whole bytes preserved',async()=>{const s=await copy(),d=fresh('existing-address');await mutate(s,'A',v=>v.address=wallets.A.address.slice(2).toLowerCase());const bytes=await readFile(join(s,'bootstrap/A'));assert.equal((await norm(s,d)).code,0);assert.deepEqual(await readFile(join(d,'bootstrap/A')),bytes);});
await check('F unsafe modes and foreign uid when root',async()=>{for(const change of [s=>chmod(s,0o755),s=>chmod(join(s,'demo'),0o750),s=>chmod(join(s,'bootstrap/A'),0o640)]){const s=await copy();await change(s);await reject(s);}if(process.getuid()===0){const s=await copy();execFileSync('chown',['65534',join(s,'bootstrap/A')]);await reject(s);}else console.log('LIMIT: foreign uid test unavailable without privilege; fstat uid predicate reviewed');});
await check('G symlink/hardlink/FIFO source entries',async()=>{for(const change of [async s=>{const p=join(s,'bootstrap/A');await rm(p);await symlink(join(original,'bootstrap/A'),p)},async s=>link(join(s,'bootstrap/A'),fresh('hardlink')),async s=>{const p=join(s,'bootstrap/A');await rm(p);execFileSync('mkfifo',['-m','600',p])}]){const s=await copy();await change(s);await reject(s);}});
await check('G path traversal, alias/nesting, symlink ancestor, existing destination and dangling symlink',async()=>{const s=await copy(),before=await snap(s);for(const d of [s,join(s,'nested'),parent,`${parent}/foo/../new`])assert.equal((await norm(s,d)).code,1);const alias=fresh('alias');await symlink(s,alias);assert.equal((await norm(alias,fresh('out'))).code,1);const d=fresh('existing');await mkdir(d,{mode:0o700});await writeFile(join(d,'sentinel'),'unchanged');assert.equal((await norm(s,d)).code,1);assert.equal(await readFile(join(d,'sentinel'),'utf8'),'unchanged');const dangling=fresh('dangling');await symlink(fresh('missing'),dangling);assert.equal((await norm(s,dangling)).code,1);assert.deepEqual(await snap(s),before);});
await check('FD3 refuses regular-file password transport',async()=>await reject(await copy(),{fileFd:true},expected,'PASSWORD_PIPE_REQUIRED'));
await check('H injected MID-file write failure keeps truncated destination and source exact; retry refuses',async()=>{const s=await copy(),d=fresh('partial'),before=await snap(s);assert.equal((await norm(s,d,{partial:true})).code,1);assert.deepEqual(await snap(s),before);assert.equal((await lstat(join(d,'bootstrap/B'))).size,19);assert.equal((await lstat(join(d,'bootstrap/B'))).mode&0o7777,0o600);await assert.rejects(lstat(join(d,'bootstrap/C')),{code:'ENOENT'});const partial=await snap(d);assert.equal((await norm(s,d)).code,1);assert.deepEqual(await snap(d),partial);});
}
// Characterization assertions below CONFIRM defects; exit 0 is not product acceptance.
for (const size of [1048523, 1048524, 1048576, 1048577]) {
 const s=await copy(),d=fresh('size-limit'),path=join(s,'bootstrap/A'),bytes=await readFile(path);
 await writeFile(path,Buffer.concat([bytes,Buffer.alloc(size-bytes.length,0x20)]));
 const before=await snap(s),n=await norm(s,d);assert.deepEqual(await snap(s),before);
 if(size>1048576){assert.equal(n.code,1);await assert.rejects(lstat(d),{code:'ENOENT'});console.log(`SIZE_BOUNDARY source=${size} normalization=rejected`);continue;}
 assert.equal(n.code,0);const outputSize=(await lstat(join(d,'bootstrap/A'))).size;assert.equal(outputSize,size+53);
 const exported=await run('prepare_sepolia_accounts.mjs',['export',...toolkit(d)],{original:true});
 assert.equal(exported.code,size+53>1048576?1:0);
 if(exported.code!==0)assert.equal(JSON.parse(exported.err).code,'PRIVATE_FILE_REQUIRED');
 console.log(`SIZE_BOUNDARY source=${size} destination=${outputSize} normalize_exit=${n.code} original_export_exit=${exported.code}`);
}
console.log('CONFIRMED F-02: normalization success can create output rejected by original exporter size limit');
{
 const s=await copy(),d=fresh('malicious-x-ethers'),role='outsider',w=wallets[role];
 const value=JSON.parse(await encryptKeystoreJson({address:w.address,privateKey:w.privateKey},passwords[1]));
 delete value.address;
 value['x-ethers']={version:'0.1',locale:'en',path:"m/44'/60'/0'/0/0",mnemonicCounter:'00'.repeat(16),mnemonicCiphertext:'00'};
 await writeFile(join(s,'demo',role),JSON.stringify(value));
 const before=await snap(s);assert.equal((await norm(s,d)).code,0);assert.deepEqual(await snap(s),before);
 assert.equal((await run('prepare_sepolia_accounts.mjs',['export',...toolkit(d)],{original:true})).code,0);
 const result=await run('validate_sepolia_accounts.mjs',[...toolkit(d),'--password-fd','3','--demo-password-fd','4'],{original:true});
 assert.equal(result.code,1);assert.equal(JSON.parse(result.err).code,'DEMO_UNLOCK_OR_ADDRESS_FAILED');
 console.log('CONFIRMED F-03: malformed x-ethers entropy accepted by normalization/export; original validator rejects');
}
console.log(`RESULT ${passed} independent groups PASS; all CLI success/failure output secret-scanned; guarded no network/signing attempts`);
} finally { await rm(parent,{recursive:true,force:true}); }
