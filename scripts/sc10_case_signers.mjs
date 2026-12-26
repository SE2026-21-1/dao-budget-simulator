import assert from 'node:assert/strict';
import {constants} from 'node:fs';
import {open,lstat,realpath,readlink,statfs} from 'node:fs/promises';
import {dirname,isAbsolute,join,parse,resolve} from 'node:path';
import {Wallet,getAddress} from 'ethers';
import {parsePublicJson} from './sepolia_public_json.mjs';
import {CaseError,SOURCE} from './sc10_case_profile.mjs';
const BOOTSTRAP_SIGNERS=['deployer','funding','A','B','C','D'];
function exact(value,names){assert(value&&typeof value==='object'&&!Array.isArray(value));assert.deepEqual(Object.keys(value).sort(),[...names].sort());}
/** Only a future HUMAN execution callback calls this. Tests use disposable synthetic files. */
export async function readCasePrivateFile(path){
 assert.equal(process.platform,'linux');assert(isAbsolute(path)&&resolve(path)===path&&!/^\/mnt\/[a-z](?:\/|$)/i.test(path));
 let current=parse(path).root;
 for(const part of dirname(path).slice(current.length).split('/').filter(Boolean)){
  current=join(current,part);const info=await lstat(current);assert(info.isDirectory()&&!info.isSymbolicLink());assert(info.uid===0||info.uid===process.getuid());assert((info.mode&0o022)===0||(info.uid===0&&(info.mode&0o1000)!==0));
  try{await lstat(join(current,'.git'));throw new CaseError('PRIVATE_INPUT_INSIDE_CHECKOUT');}catch(error){if(error.code!=='ENOENT')throw error;}
 }
 const parent=await lstat(dirname(path));assert(parent.uid===process.getuid()&&(parent.mode&0o7777)===0o700);assert(await realpath(dirname(path))===dirname(path));assert([0xef53,0x01021994,0x794c7630,0x9123683e,0x58465342].includes(Number((await statfs(dirname(path))).type)>>>0));
 const handle=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
 try{const s=await handle.stat();assert(s.isFile()&&s.nlink===1&&s.uid===process.getuid()&&(s.mode&0o7777)===0o600&&s.size>0&&s.size<=1048576);return await handle.readFile();}finally{await handle.close();}
}
function validateStore(bytes,expected){
 const store=parsePublicJson(bytes),crypto=store.crypto??store.Crypto,k=crypto?.kdfparams;
 for(const object of [store,crypto,crypto?.cipherparams,k]){assert(object&&typeof object==='object'&&!Array.isArray(object));const keys=Object.keys(object).map(x=>x.toLowerCase());assert.equal(new Set(keys).size,keys.length);}
 assert(!Object.keys(store).some(k=>['privatekey','mnemonic','x-ethers'].includes(k.toLowerCase())));
 assert(store.version===3&&typeof store.address==='string'&&/^[0-9a-f]{40}$/.test(store.address)&&getAddress('0x'+store.address)===expected);
 assert(crypto.cipher==='aes-128-ctr'&&/^[0-9a-f]{64}$/i.test(crypto.ciphertext)&&/^[0-9a-f]{64}$/i.test(crypto.mac)&&/^[0-9a-f]{32}$/i.test(crypto.cipherparams.iv)&&typeof k.salt==='string'&&/^[0-9a-f]{32,128}$/i.test(k.salt)&&k.salt.length%2===0);
 const scrypt=crypto.kdf==='scrypt'&&Number.isSafeInteger(k.n)&&k.n>=2&&k.n<=1048576&&(BigInt(k.n)&BigInt(k.n-1))===0n&&Number.isSafeInteger(k.r)&&k.r>=1&&k.r<=32&&Number.isSafeInteger(k.p)&&k.p>=1&&k.p<=16&&k.dklen===32&&128*k.n*k.r<=512*1024*1024;
 const pbkdf2=crypto.kdf==='pbkdf2'&&Number.isSafeInteger(k.c)&&k.c>=1&&k.c<=10000000&&k.prf==='hmac-sha256'&&k.dklen===32;assert(scrypt||pbkdf2);return bytes.toString('utf8');
}
async function passwordFromAnonymousFd(fd){
 const path=`/proc/self/fd/${fd}`;
 assert(/^pipe:\[\d+\]$/.test(await readlink(path)));const h=await open(path,constants.O_RDONLY|constants.O_NONBLOCK);const chunks=[];let size=0;
 try{assert((await h.stat()).isFIFO());const deadline=Date.now()+30000;for(;;){assert(Date.now()<deadline);const b=Buffer.alloc(1024);let bytesRead;try{({bytesRead}=await h.read(b,0,b.length,null));}catch(error){if(error.code==='EAGAIN'){await new Promise(r=>setTimeout(r,10));continue;}throw error;}if(!bytesRead)break;size+=bytesRead;assert(size<=4096);chunks.push(b.subarray(0,bytesRead));}const bytes=Buffer.concat(chunks);const text=bytes.toString('utf8').replace(/\r?\n$/,'');bytes.fill(0);assert(text.length>0&&!/[\r\n\u0000]/.test(text));return text;}finally{for(const b of chunks)b.fill(0);await h.close();}
}
/** Legacy stage load or one row. DEMO additionally needs caller and is row-only. */
export async function loadCaseSigner({context,stage,configPath},row){
 let password;const texts=[];
 try{
  assert(['FUNDING','BOOTSTRAP'].includes(stage)||(stage==='DEMO'&&row?.fd===3));const config=parsePublicJson(await readCasePrivateFile(configPath));exact(config,['format','caseId','owner','deploymentSource','accountsSha256','signers']);
  assert.equal(config.format,'dao-budget-sc10-case-signers-v1');assert.equal(config.caseId,context.profile.caseId);assert.equal(config.owner,context.profile.owner);assert.equal(config.deploymentSource,SOURCE);assert.equal(config.accountsSha256,context.accountsSha256);
  const roles=stage==='FUNDING'?['deployer']:stage==='DEMO'?[...BOOTSTRAP_SIGNERS,'caller']:BOOTSTRAP_SIGNERS;
  exact(config.signers,roles);const identities=new Set();
  // A TX-r1 load gets only this row's key and its own EOF-delimited pipe.
  if(row)assert(roles.includes(row.role)&&Number.isInteger(row.fd)&&row.fd>=3&&row.fd<=5);
  for(const role of row?[row.role]:roles){exact(config.signers[role],['path']);const path=config.signers[role].path;const bytes=await readCasePrivateFile(path);const info=await lstat(path);const identity=`${info.dev}:${info.ino}`;assert(!identities.has(identity));identities.add(identity);texts.push({role,text:validateStore(bytes,context.accounts[role])});}
  password=await passwordFromAnonymousFd(row?.fd??3);const wallets=new Map();
  for(const entry of texts){const wallet=await Wallet.fromEncryptedJson(entry.text,password);assert.equal(wallet.address,context.accounts[entry.role]);wallets.set(wallet.address,wallet);entry.text=undefined;}
  return async({from,...unsigned})=>{const wallet=wallets.get(from);if(!wallet)throw new CaseError('UNAPPROVED_SIGNER');return wallet.signTransaction(unsigned);};
 }catch{throw new CaseError('CASE_SIGNER_LOAD_FAILED');}
 finally{password=undefined;for(const entry of texts)entry.text=undefined;}
}
