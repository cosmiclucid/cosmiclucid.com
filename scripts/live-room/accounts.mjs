import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { username, verify } from './admin.mjs';

const derive = promisify(scrypt);
export function accounts() {
  const dir = process.env.LUCID_CALL_DATA_DIR || join(homedir(),'Library/Application Support/Lucid Callroom');
  mkdirSync(dir,{recursive:true,mode:0o700});
  const db = new DatabaseSync(join(dir,'accounts.sqlite'));
  db.exec('CREATE TABLE IF NOT EXISTS accounts (name TEXT PRIMARY KEY, email TEXT UNIQUE, salt TEXT, hash BLOB, prefs TEXT)');
  const lookup = db.prepare('SELECT * FROM accounts WHERE name=?');
  const sessions = new Map();
  function user(token) {
    const session = sessions.get(token);
    if (session?.expires > Date.now()) return session.name;
    sessions.delete(token);
  }
  async function request(msg) {
    let name = user(msg.token);
    if (msg.type==='logout') {
      sessions.delete(msg.token);
      return {ok:true};
    }
    if (msg.type==='register' || msg.type==='signin') {
      name = String(msg.username).trim().toLowerCase();
      if (!/^[a-z0-9_.-]{3,32}$/.test(name) || typeof msg.password!=='string' || msg.password.length>256) return {error:true};
      const row = lookup.get(name);
      if (msg.type==='register') {
        const email = String(msg.email).trim().toLowerCase();
        if (row || ['louislucid','louis','admin','louiskuschnir'].includes(name) || msg.password.length<12 || email.length>254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return {error:true};
        const salt = randomBytes(16).toString('hex');
        const hash = await derive(msg.password,salt,32);
        const result = db.prepare('INSERT OR IGNORE INTO accounts VALUES(?,?,?,?,NULL)').run(name,email,salt,hash);
        if (!result.changes) return {error:true};
      } else if (name===username) {
        if (!await verify(msg.password)) return {error:true};
        db.prepare('INSERT OR IGNORE INTO accounts(name) VALUES(?)').run(name);
      } else if (!row || !timingSafeEqual(row.hash,await derive(msg.password,row.salt,32))) return {error:true};
      for (const token of sessions.keys()) user(token);
      const token = randomBytes(32).toString('base64url');
      sessions.set(token,{name,expires:Date.now()+28800000});
      return {token,name,prefs:JSON.parse(lookup.get(name).prefs)};
    }
    if (!name) return {error:true};
    if (msg.type==='save') {
      const {language,fx,intensity,enabled,volume,sfxVolume}=msg.prefs;
      if (!['en','de','es','ru'].includes(language)||!['on','off','auto'].includes(fx)||typeof enabled!=='boolean'||![volume,sfxVolume,intensity].every(n=>Number.isFinite(n)&&n>=0&&n<=100)) return {error:true};
      db.prepare('UPDATE accounts SET prefs=? WHERE name=?').run(JSON.stringify({language,fx,intensity,enabled,volume,sfxVolume}),name);
    }
    return {name,prefs:JSON.parse(lookup.get(name).prefs)};
  }
  return {request,admin:token=>user(token)===username,clear:()=>sessions.clear(),close:()=>db.close()};
}
