import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { username, verify } from './admin.mjs';

import { googleIdentity } from './google.mjs';

const validTag = name => /^[a-z0-9_.-]{3,32}$/.test(name) && ![username,'louis','admin','louiskuschnir'].includes(name);
const validEmail = email => email.length<=254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
const derive = promisify(scrypt);
const webpPrefix = 'data:image/webp;base64,';
const jpegPrefix = 'data:image/jpeg;base64,';
const avatarLimit = 32 * 1024;
const avatarSize = 192;

// Canvas falls back to JPEG on browsers without a WebP encoder.
function jpegFrame(bytes) {
  if (bytes.readUInt16BE(0) !== 0xffd8 || bytes.readUInt16BE(bytes.length - 2) !== 0xffd9) return;
  let frame = false;
  for (let offset = 2; offset + 4 <= bytes.length;) {
    if (bytes[offset] !== 0xff) return;
    const marker = bytes[offset+1];
    const length = bytes.readUInt16BE(offset+2);
    if (length < 2 || offset + 2 + length > bytes.length - 2) return;
    if (marker === 0xc0 || marker === 0xc2) {
      if (frame || length < 11 || bytes[offset+4] !== 8 ||
          bytes.readUInt16BE(offset+5) !== avatarSize || bytes.readUInt16BE(offset+7) !== avatarSize) return;
      frame = true;
    } else if (marker === 0xda) {
      return frame && length >= 8 ? bytes : undefined;
    } else if (!(marker >= 0xe0 && marker <= 0xef) && ![0xc4,0xdb,0xdd,0xfe].includes(marker)) return;
    offset += 2 + length;
  }
}

// Accept the static WebP envelope emitted by the profile cropper. Inspect both
// the canvas and the encoded frame size without decoding pixels on the server.
function webpFrame(bytes) {
  if (bytes.toString('latin1',0,4) !== 'RIFF' || bytes.readUInt32LE(4) !== bytes.length - 8 ||
      bytes.toString('latin1',8,12) !== 'WEBP') return;

  let extended = false;
  for (let offset = 12; offset + 8 <= bytes.length;) {
    const type = bytes.toString('latin1',offset,offset+4);
    const length = bytes.readUInt32LE(offset+4);
    const start = offset + 8;
    const end = start + length + (length & 1);
    if (!length || end > bytes.length) return;
    if (type === 'VP8X') {
      if (offset !== 12 || length !== 10 || (bytes[start] & 0x02) ||
          bytes.readUIntLE(start+4,3)+1 !== avatarSize || bytes.readUIntLE(start+7,3)+1 !== avatarSize) return;
      extended = true;
    } else if (type === 'VP8 ') {
      if (end === bytes.length && length > 10 && !(bytes[start] & 1) &&
          bytes.readUIntBE(start+3,3) === 0x9d012a &&
          bytes.readUInt16LE(start+6) === avatarSize && bytes.readUInt16LE(start+8) === avatarSize) return bytes;
      return;
    } else if (type === 'VP8L') {
      if (end !== bytes.length || length <= 5 || bytes[start] !== 0x2f) return;
      const bits = bytes.readUInt32LE(start+1);
      if (!(bits >>> 29) && (bits & 0x3fff)+1 === avatarSize && ((bits >>> 14) & 0x3fff)+1 === avatarSize) return bytes;
      return;
    } else if (!extended || !['ALPH','ICCP'].includes(type)) return;
    offset = end;
  }
}

function avatarBytes(value) {
  if (typeof value !== 'string') return;
  const prefix = value.startsWith(jpegPrefix) ? jpegPrefix : webpPrefix;
  if (!value.startsWith(prefix)) return;
  const encoded = value.slice(prefix.length);
  if (encoded.length > Math.ceil(avatarLimit / 3) * 4) return;
  const bytes = Buffer.from(encoded, 'base64');
  if (bytes.length > avatarLimit || bytes.length < 26 || bytes.toString('base64') !== encoded) return;
  return prefix === jpegPrefix ? jpegFrame(bytes) : webpFrame(bytes);
}

export function accounts(verifyGoogle = googleIdentity) {
  const dir = process.env.LUCID_CALL_DATA_DIR || join(homedir(),'Library/Application Support/Lucid Callroom');
  mkdirSync(dir,{recursive:true,mode:0o700});
  const db = new DatabaseSync(join(dir,'accounts.sqlite'));
  db.exec('CREATE TABLE IF NOT EXISTS accounts (name TEXT PRIMARY KEY, email TEXT UNIQUE, salt TEXT, hash BLOB, prefs TEXT)');
  const columns = db.prepare('PRAGMA table_info(accounts)').all().map(col=>col.name);
  if (!columns.includes('google_sub')) db.exec('ALTER TABLE accounts ADD COLUMN google_sub TEXT');
  if (!columns.includes('avatar')) db.exec('ALTER TABLE accounts ADD COLUMN avatar BLOB');
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS google_identity ON accounts(google_sub)');
  const byTag = db.prepare('SELECT name,salt,hash FROM accounts WHERE name=?');
  const byEmail = db.prepare('SELECT name,salt,hash FROM accounts WHERE email=?');
  const lookup = db.prepare('SELECT prefs,avatar FROM accounts WHERE name=?');
  function profile(name) {
    const {prefs,avatar} = lookup.get(name);
    const prefix = avatar?.[0] === 0xff ? jpegPrefix : webpPrefix;
    return {name,prefs:JSON.parse(prefs),avatar:avatar ? prefix + Buffer.from(avatar).toString('base64') : ''};
  }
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
    if (['google','signin','register'].includes(msg.type)) {
      name = String(msg.username ?? '').trim().toLowerCase().replace(/^@/,'');
      if (msg.type==='google') {
        const identity = await verifyGoogle(msg.credential).catch(()=>null);
        if (!identity || !validEmail(identity.email)) return {error:true};
        const existing = db.prepare('SELECT name FROM accounts WHERE google_sub=?').get(identity.subject);
        if (existing) name = existing.name;
        else {
          if (!name) return {needsTag:true};
          if (!validTag(name)) return {error:true};
          const result = db.prepare('INSERT OR IGNORE INTO accounts(name,email,google_sub) VALUES(?,?,?)')
            .run(name,identity.email,identity.subject);
          if (!result.changes) return {error:true};
        }
      } else {
        if (typeof msg.password!=='string' || msg.password.length>256) return {error:true};
        if (msg.type==='register') {
          const email = String(msg.email ?? '').trim().toLowerCase();
          if (!validTag(name) || msg.password.length<12 || !validEmail(email)) return {error:true};
          const salt = randomBytes(16).toString('hex');
          const hash = await derive(msg.password,salt,32);
          const result = db.prepare('INSERT OR IGNORE INTO accounts(name,email,salt,hash) VALUES(?,?,?,?)').run(name,email,salt,hash);
          if (!result.changes) return {error:true};
        } else if (name===username) {
          if (!await verify(msg.password)) return {error:true};
          db.prepare('INSERT OR IGNORE INTO accounts(name) VALUES(?)').run(name);
        } else {
          const row = (name.includes('@') ? byEmail : byTag).get(name);
          const hash = await derive(msg.password,row?.salt ?? 'unused',32);
          if (!row?.hash || row.name===username || !timingSafeEqual(row.hash,hash)) return {error:true};
          name = row.name;
        }
      }
      for (const token of sessions.keys()) user(token);
      const token = randomBytes(32).toString('base64url');
      sessions.set(token,{name,expires:Date.now()+28800000});
      return {token,...profile(name)};
    }
    if (!name) return {error:true};
    if (msg.type==='avatar') {
      const bytes = msg.avatar === '' ? null : avatarBytes(msg.avatar);
      if (bytes === undefined) return {error:true};
      db.prepare('UPDATE accounts SET avatar=? WHERE name=?').run(bytes,name);
    }
    if (msg.type==='save') {
      const {language,fx,intensity,enabled,volume,sfxVolume}=msg.prefs;
      if (!['en','de','es','ru'].includes(language)||!['on','off','auto'].includes(fx)||typeof enabled!=='boolean'||![volume,sfxVolume,intensity].every(n=>Number.isFinite(n)&&n>=0&&n<=100)) return {error:true};
      db.prepare('UPDATE accounts SET prefs=? WHERE name=?').run(JSON.stringify({language,fx,intensity,enabled,volume,sfxVolume}),name);
    }
    return profile(name);
  }
  return {request,admin:token=>user(token)===username,clear:()=>sessions.clear(),close:()=>db.close()};
}
