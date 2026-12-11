import {constants} from 'node:fs';
import {open,lstat,realpath,readlink,statfs} from 'node:fs/promises';
import {dirname,isAbsolute,join,parse,resolve} from 'node:path';
import {Wallet,getAddress} from 'ethers';
import {parsePublicJson} from './sepolia_public_json.mjs';
import {CaseError,SOURCE} from './sc10_case_profile.mjs';
const BOOTSTRAP_SIGNERS=['deployer','funding','A','B','C','D'];
export const SIGNER_DIAGNOSTIC_CODES=Object.freeze([
 'PRIVATE_PLATFORM','PRIVATE_PATH','PRIVATE_ANCESTOR_DIRECTORY','PRIVATE_ANCESTOR_SYMLINK','PRIVATE_ANCESTOR_OWNER','PRIVATE_ANCESTOR_WRITABLE','PRIVATE_INSIDE_CHECKOUT',
 'PRIVATE_PARENT_OWNER','PRIVATE_PARENT_MODE','PRIVATE_PARENT_REALPATH','PRIVATE_FILESYSTEM','PRIVATE_FILE_TYPE','PRIVATE_FILE_LINKCOUNT','PRIVATE_FILE_OWNER','PRIVATE_FILE_MODE','PRIVATE_FILE_SIZE',
 'PRIVATE_NOT_FOUND','PRIVATE_NOT_DIRECTORY','PRIVATE_ACCESS_DENIED','PRIVATE_SYMLINK_LOOP','PRIVATE_IO_FAILED',
 'CONFIG_JSON','CONFIG_SCHEMA','CONFIG_FORMAT','CONFIG_CASE','CONFIG_OWNER','CONFIG_SOURCE','CONFIG_ACCOUNTS','CONFIG_ROLES','CONFIG_ROLE_SCHEMA','CONFIG_DUPLICATE_INODE','CONFIG_STAGE',
 'KEYSTORE_JSON','KEYSTORE_OBJECT','KEYSTORE_DUPLICATE_CASE','KEYSTORE_FORBIDDEN_METADATA','KEYSTORE_VERSION','KEYSTORE_ADDRESS_SHAPE','KEYSTORE_ADDRESS_MISMATCH',
 'KEYSTORE_CIPHER','KEYSTORE_CIPHERTEXT','KEYSTORE_MAC','KEYSTORE_IV','KEYSTORE_SALT','KEYSTORE_KDF',
 'PASSWORD_FD3_NOT_PIPE','PASSWORD_FD3_IO','PASSWORD_TIMEOUT','PASSWORD_SIZE','PASSWORD_FORMAT','KDF_DECRYPT_FAILED','KDF_ADDRESS_MISMATCH','UNCLASSIFIED'
]);
class SignerValidationFailure extends Error {constructor(reasonCode){super('SIGNER_VALIDATION_FAILED');this.reasonCode=reasonCode;}}
const requireSafe=(condition,code)=>{if(!condition)throw new SignerValidationFailure(code);};
function exact(value,names,code){requireSafe(value&&typeof value==='object'&&!Array.isArray(value),code);const keys=Object.keys(value).sort(),expected=[...names].sort();requireSafe(keys.length===expected.length&&keys.every((key,index)=>key===expected[index]),code);}
function ioFailure(error){
 const code={ENOENT:'PRIVATE_NOT_FOUND',ENOTDIR:'PRIVATE_NOT_DIRECTORY',EACCES:'PRIVATE_ACCESS_DENIED',EPERM:'PRIVATE_ACCESS_DENIED',ELOOP:'PRIVATE_SYMLINK_LOOP'}[error.code];
 return new SignerValidationFailure(code??'PRIVATE_IO_FAILED');
}
/** Same private-file guards; failures carry fixed codes only, never paths/data. */
export async function readCasePrivateFile(path){
 try{
  requireSafe(process.platform==='linux','PRIVATE_PLATFORM');
  requireSafe(typeof path==='string'&&isAbsolute(path)&&resolve(path)===path&&!/^\/mnt\/[a-z](?:\/|$)/i.test(path),'PRIVATE_PATH');
  let current=parse(path).root;
  for(const part of dirname(path).slice(current.length).split('/').filter(Boolean)){
   current=join(current,part);const info=await lstat(current);
   requireSafe(!info.isSymbolicLink(),'PRIVATE_ANCESTOR_SYMLINK');requireSafe(info.isDirectory(),'PRIVATE_ANCESTOR_DIRECTORY');
   requireSafe(info.uid===0||info.uid===process.getuid(),'PRIVATE_ANCESTOR_OWNER');
   requireSafe((info.mode&0o022)===0||(info.uid===0&&(info.mode&0o1000)!==0),'PRIVATE_ANCESTOR_WRITABLE');
   try{await lstat(join(current,'.git'));throw new CaseError('PRIVATE_INPUT_INSIDE_CHECKOUT');}catch(error){if(error.code!=='ENOENT')throw error;}
  }
  const parent=await lstat(dirname(path));requireSafe(parent.uid===process.getuid(),'PRIVATE_PARENT_OWNER');requireSafe((parent.mode&0o7777)===0o700,'PRIVATE_PARENT_MODE');
  requireSafe(await realpath(dirname(path))===dirname(path),'PRIVATE_PARENT_REALPATH');
  requireSafe([0xef53,0x01021994,0x794c7630,0x9123683e,0x58465342].includes(Number((await statfs(dirname(path))).type)>>>0),'PRIVATE_FILESYSTEM');
  const handle=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
  try{const s=await handle.stat();requireSafe(s.isFile(),'PRIVATE_FILE_TYPE');requireSafe(s.nlink===1,'PRIVATE_FILE_LINKCOUNT');requireSafe(s.uid===process.getuid(),'PRIVATE_FILE_OWNER');requireSafe((s.mode&0o7777)===0o600,'PRIVATE_FILE_MODE');requireSafe(s.size>0&&s.size<=1048576,'PRIVATE_FILE_SIZE');return await handle.readFile();}finally{await handle.close();}
 }catch(error){if(error instanceof SignerValidationFailure||error instanceof CaseError)throw error;throw ioFailure(error);}
}
function validateStore(bytes,expected){
 let store;try{store=parsePublicJson(bytes);}catch{throw new SignerValidationFailure('KEYSTORE_JSON');}
 const crypto=store?.crypto??store?.Crypto,k=crypto?.kdfparams;
 for(const object of [store,crypto,crypto?.cipherparams,k]){
  requireSafe(object&&typeof object==='object'&&!Array.isArray(object),'KEYSTORE_OBJECT');
  const keys=Object.keys(object).map(x=>x.toLowerCase());requireSafe(new Set(keys).size===keys.length,'KEYSTORE_DUPLICATE_CASE');
 }
 requireSafe(!Object.keys(store).some(key=>['privatekey','mnemonic','x-ethers'].includes(key.toLowerCase())),'KEYSTORE_FORBIDDEN_METADATA');
 requireSafe(store.version===3,'KEYSTORE_VERSION');requireSafe(typeof store.address==='string'&&/^[0-9a-f]{40}$/.test(store.address),'KEYSTORE_ADDRESS_SHAPE');
 requireSafe(getAddress('0x'+store.address)===expected,'KEYSTORE_ADDRESS_MISMATCH');
 requireSafe(crypto.cipher==='aes-128-ctr','KEYSTORE_CIPHER');requireSafe(typeof crypto.ciphertext==='string'&&/^[0-9a-f]{64}$/i.test(crypto.ciphertext),'KEYSTORE_CIPHERTEXT');
 requireSafe(typeof crypto.mac==='string'&&/^[0-9a-f]{64}$/i.test(crypto.mac),'KEYSTORE_MAC');requireSafe(typeof crypto.cipherparams.iv==='string'&&/^[0-9a-f]{32}$/i.test(crypto.cipherparams.iv),'KEYSTORE_IV');
 requireSafe(typeof k.salt==='string'&&/^[0-9a-f]{32,128}$/i.test(k.salt)&&k.salt.length%2===0,'KEYSTORE_SALT');
 const scrypt=crypto.kdf==='scrypt'&&Number.isSafeInteger(k.n)&&k.n>=2&&k.n<=1048576&&(BigInt(k.n)&BigInt(k.n-1))===0n&&Number.isSafeInteger(k.r)&&k.r>=1&&k.r<=32&&Number.isSafeInteger(k.p)&&k.p>=1&&k.p<=16&&k.dklen===32&&128*k.n*k.r<=512*1024*1024;
 const pbkdf2=crypto.kdf==='pbkdf2'&&Number.isSafeInteger(k.c)&&k.c>=1&&k.c<=10000000&&k.prf==='hmac-sha256'&&k.dklen===32;
 requireSafe(scrypt||pbkdf2,'KEYSTORE_KDF');return bytes.toString('utf8');
}
async function passwordFromAnonymousFd(){
 let h;const chunks=[];let size=0;
 try{
  requireSafe(/^pipe:\[\d+\]$/.test(await readlink('/proc/self/fd/3')),'PASSWORD_FD3_NOT_PIPE');
  h=await open('/proc/self/fd/3',constants.O_RDONLY|constants.O_NONBLOCK);requireSafe((await h.stat()).isFIFO(),'PASSWORD_FD3_NOT_PIPE');
  const deadline=Date.now()+30000;
  for(;;){requireSafe(Date.now()<deadline,'PASSWORD_TIMEOUT');const b=Buffer.alloc(1024);let bytesRead;
   try{({bytesRead}=await h.read(b,0,b.length,null));}catch(error){if(error.code==='EAGAIN'){await new Promise(r=>setTimeout(r,10));continue;}throw error;}
   if(!bytesRead)break;size+=bytesRead;requireSafe(size<=4096,'PASSWORD_SIZE');chunks.push(b.subarray(0,bytesRead));
  }
  const bytes=Buffer.concat(chunks);const text=bytes.toString('utf8').replace(/\r?\n$/,'');bytes.fill(0);requireSafe(text.length>0&&!/[\r\n\u0000]/.test(text),'PASSWORD_FORMAT');return text;
 }catch(error){if(error instanceof SignerValidationFailure)throw error;throw new SignerValidationFailure('PASSWORD_FD3_IO');}
 finally{for(const b of chunks)b.fill(0);if(h)await h.close();}
}
/** FUNDING only deployer; unchanged BOOTSTRAP six-wallet scope. */
export async function loadCaseSigner({context,stage,configPath}){
 let password;const texts=[];let phase='CONFIG';
 try{
  requireSafe(['FUNDING','BOOTSTRAP'].includes(stage),'CONFIG_STAGE');let config;
  const bytes=await readCasePrivateFile(configPath);try{config=parsePublicJson(bytes);}catch{throw new SignerValidationFailure('CONFIG_JSON');}
  exact(config,['format','caseId','owner','deploymentSource','accountsSha256','signers'],'CONFIG_SCHEMA');
  requireSafe(config.format==='dao-budget-sc10-case-signers-v1','CONFIG_FORMAT');requireSafe(config.caseId===context.profile.caseId,'CONFIG_CASE');requireSafe(config.owner===context.profile.owner,'CONFIG_OWNER');
  requireSafe(config.deploymentSource===SOURCE,'CONFIG_SOURCE');requireSafe(config.accountsSha256===context.accountsSha256,'CONFIG_ACCOUNTS');
  const roles=stage==='FUNDING'?['deployer']:BOOTSTRAP_SIGNERS;exact(config.signers,roles,'CONFIG_ROLES');const identities=new Set();
  phase='KEYSTORE';
  for(const role of roles){exact(config.signers[role],['path'],'CONFIG_ROLE_SCHEMA');const path=config.signers[role].path;const storeBytes=await readCasePrivateFile(path);const info=await lstat(path);const identity=`${info.dev}:${info.ino}`;requireSafe(!identities.has(identity),'CONFIG_DUPLICATE_INODE');identities.add(identity);texts.push({role,text:validateStore(storeBytes,context.accounts[role])});}
  phase='PASSWORD';password=await passwordFromAnonymousFd();const wallets=new Map();
  phase='KDF';
  for(const entry of texts){let wallet;try{wallet=await Wallet.fromEncryptedJson(entry.text,password);}catch{throw new SignerValidationFailure('KDF_DECRYPT_FAILED');}requireSafe(wallet.address===context.accounts[entry.role],'KDF_ADDRESS_MISMATCH');wallets.set(wallet.address,wallet);entry.text=undefined;}
  return async({from,...unsigned})=>{const wallet=wallets.get(from);if(!wallet)throw new CaseError('UNAPPROVED_SIGNER');return wallet.signTransaction(unsigned);};
 }catch(cause){const error=new CaseError('CASE_SIGNER_LOAD_FAILED');const reasonCode=cause instanceof CaseError&&cause.code==='PRIVATE_INPUT_INSIDE_CHECKOUT'?'PRIVATE_INSIDE_CHECKOUT':cause instanceof SignerValidationFailure&&SIGNER_DIAGNOSTIC_CODES.includes(cause.reasonCode)?cause.reasonCode:'UNCLASSIFIED';error.failureEvidence=Object.freeze({format:'dao-budget-sc10-signer-failure-v1',phase,reasonCode});throw error;}
 finally{password=undefined;for(const entry of texts)entry.text=undefined;}
}
