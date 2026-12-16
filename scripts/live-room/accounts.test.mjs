import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {generateKeyPair,SignJWT} from 'jose';
import {googleIdentity} from './google.mjs';
import {accounts} from './accounts.mjs';
import {DatabaseSync} from 'node:sqlite';

test('legacy database, tag/email login, restart and sign-out',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'lucid-test-'));
  process.env.LUCID_CALL_DATA_DIR=dir;
  const legacy=new DatabaseSync(join(dir,'accounts.sqlite'));
  legacy.exec('CREATE TABLE accounts (name TEXT PRIMARY KEY, email TEXT UNIQUE, salt TEXT, hash BLOB, prefs TEXT)');
  legacy.close();
  let db=accounts();
  t.after(()=>{db.close();rmSync(dir,{recursive:true})});
  const data={username:'@Studio',email:'studio@example.org',password:'only-a-test-value'};
  const created=await db.request({...data,type:'register'});
  assert.equal(created.name,'studio');
  assert.equal(db.admin(created.token),false);
  for(const username of ['studio','@LouisLucid','a b']){
    assert.ok((await db.request({...data,type:'register',username,email:'other@example.org'})).error);
  }
  db.close();
  db=accounts();
  for(const username of ['@studio','STUDIO@example.org']){
    const login=await db.request({...data,type:'signin',username});
    assert.equal(login.name,'studio');
    await db.request({type:'logout',token:login.token});
    assert.ok((await db.request({type:'profile',token:login.token})).error);
  }
  assert.ok((await db.request({...data,type:'signin',password:'wrong'})).error);
});

test('signed Google fixtures, no email linking, no privileged tags',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'lucid-google-'));
  process.env.LUCID_CALL_DATA_DIR=dir;
  process.env.LUCID_GOOGLE_CLIENT_ID='local-test';
  const {publicKey,privateKey}=await generateKeyPair('RS256');
  const db=accounts(token=>googleIdentity(token,publicKey));
  t.after(()=>{db.close();rmSync(dir,{recursive:true})});
  const sign=(overrides={})=>new SignJWT({sub:'one',email:'test@example.org',email_verified:true,
    iss:'https://accounts.google.com',aud:'local-test',exp:Math.floor(Date.now()/1000)+120,...overrides})
    .setProtectedHeader({alg:'RS256'}).setIssuedAt().sign(privateKey);
  const google=async(username,claims)=>db.request({type:'google',username,credential:await sign(claims)});
  assert.ok((await google()).needsTag);
  assert.ok((await google('louislucid')).error);
  for(const claims of [{aud:'other'},{iss:'other'},{email_verified:false},{exp:1}]){
    assert.ok((await google('alex',claims)).error);
  }
  assert.equal((await google('alex')).name,'alex');
  assert.equal((await google()).name,'alex');
  assert.ok((await google('another',{sub:'two'})).error);
  assert.ok((await db.request({type:'signin',username:'alex',password:'anything'})).error);
});
