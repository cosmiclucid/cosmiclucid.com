import { mkdirSync, readFileSync, writeFileSync, renameSync, unlinkSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { pathToFileURL } from 'node:url';

const directory = process.env.LUCID_CALL_DATA_DIR || join(homedir(), 'Library/Application Support/Lucid Callroom');
const file = join(directory, 'admin.json');
const derive = promisify(scrypt);
export const username = 'louislucid';
export async function verify(password) {
  if(typeof password !== 'string' || password.length > 256)return false;
  const {salt,hash,expiresAt}=JSON.parse(readFileSync(file,'utf8'));
  if(expiresAt !== undefined && !(Date.now()<expiresAt))return false;
  return timingSafeEqual(await derive(password,salt,32),Buffer.from(hash,'hex'));
}
async function record(password) {
  const salt=randomBytes(16).toString('hex');
  return JSON.stringify({salt,hash:(await derive(password,salt,32)).toString('hex')});
}
export async function changePassword(password) {
  const temp=file+'.'+randomBytes(8).toString('hex');
  writeFileSync(temp,await record(password),{mode:0o600,flag:'wx'});
  renameSync(temp,file);
  try { unlinkSync(join(directory,'Startpasswort.txt')); } catch(e) { if(e.code!=='ENOENT')throw e; }
}
async function provision(){
  mkdirSync(directory,{recursive:true,mode:0o700});
  const initial=randomBytes(18).toString('base64url');
  writeFileSync(file,await record(initial),{mode:0o600,flag:'wx'});
  writeFileSync(join(directory,'Startpasswort.txt'),initial+'\n',{mode:0o600,flag:'wx'});
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) provision().catch(e=>{console.error(e.message);process.exitCode=1;});
