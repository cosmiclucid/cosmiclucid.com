import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {generateKeyPair,SignJWT} from 'jose';
import {googleIdentity} from './google.mjs';
import {accounts} from './accounts.mjs';
import {DatabaseSync} from 'node:sqlite';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {WebSocket} from 'ws';
import {attachCallRoom} from './signaling.mjs';

// Solid 192×192 test swatches from libwebp and libjpeg.
const webp = 'data:image/webp;base64,';
const lossless = webp+'UklGRiYAAABXRUJQVlA4TBkAAAAvv8AvAAdQnuK1uf8BIUHC//cmI/qf9r8/AA==';
const lossy = webp+'UklGRooAAABXRUJQVlA4IH4AAAAwCwCdASrAAMAAPm02mUmkIyKhIEgAgA2JaW7hdrEe3AAAJ7Xoq4QZBDVUmu20XCDIIaqk122i4QZBDVUmu20XCDIIaqk122i4QZBDVUmu20XCDIIaqk122i4QZBDVUmugAAD+/1ZV///oSf/BJ/8En7p//1qF22gAAAAAAAA=';
const jpeg = 'data:image/jpeg;base64,/9j/2wBDAAYGBgYHBgcICAcKCwoLCg8ODAwODxYQERAREBYiFRkVFRkVIh4kHhweJB42KiYmKjY+NDI0PkxERExfWl98fKf/2wBDAQYGBgYHBgcICAcKCwoLCg8ODAwODxYQERAREBYiFRkVFRkVIh4kHhweJB42KiYmKjY+NDI0PkxERExfWl98fKf/wgARCADAAMADASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAb/xAAWAQEBAQAAAAAAAAAAAAAAAAAABQf/2gAMAwEAAhADEAAAAJIanYAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA//EABQQAQAAAAAAAAAAAAAAAAAAAJD/2gAIAQEAAT8AED//xAAUEQEAAAAAAAAAAAAAAAAAAABw/9oACAECAQE/ABD/xAAUEQEAAAAAAAAAAAAAAAAAAABw/9oACAEDAQE/ABD/2Q==';

test('legacy database, tag/email login, restart and sign-out',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'lucid-test-'));
  process.env.LUCID_CALL_DATA_DIR=dir;
  const legacy=new DatabaseSync(join(dir,'accounts.sqlite'));
  legacy.exec('CREATE TABLE accounts (name TEXT PRIMARY KEY, email TEXT UNIQUE, salt TEXT, hash BLOB, prefs TEXT)');
  legacy.close();
  let db=accounts();
  t.after(()=>{db.close();rmSync(dir,{recursive:true})});
  const data={username:'@Studio',email:'studio@example.org',password:'only-a-test-value'};
  for(const password of ['short!','LongButNoSymbol123','spaces only 123','a'.repeat(256)+'!']){
    assert.equal((await db.request({...data,type:'register',password})).code,'passwordInvalid');
  }
  const created=await db.request({...data,type:'register'});
  assert.equal(created.name,'studio');
  assert.equal(created.avatar,'');
  assert.equal((await db.request({type:'avatar',token:created.token,avatar:lossless})).avatar,lossless);
  assert.equal(db.admin(created.token),false);
  for(const [username,code] of [['STUDIO','tagTaken'],['@LouisLucid','tagReserved'],['a b','tagInvalid']]){
    assert.deepEqual(await db.request({...data,type:'register',username,email:'other@example.org'}),{error:true,code});
  }
  assert.equal((await db.request({...data,type:'register',username:'another',email:'STUDIO@example.org'})).code,'emailTaken');
  db.close();
  db=accounts();
  for(const username of ['@studio','Studio','STUDIO@example.org']){
    const login=await db.request({...data,type:'signin',username});
    assert.equal(login.name,'studio');
    assert.equal(login.avatar,lossless);
    await db.request({type:'logout',token:login.token});
    assert.ok((await db.request({type:'profile',token:login.token})).error);
  }
  assert.ok((await db.request({...data,type:'signin',password:'wrong'})).error);
});

test('signed Google fixtures, password confirmation before linking, no privileged tags',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'lucid-google-'));
  process.env.LUCID_CALL_DATA_DIR=dir;
  process.env.LUCID_GOOGLE_CLIENT_ID='local-test';
  const {publicKey,privateKey}=await generateKeyPair('RS256');
  const db=accounts(token=>googleIdentity(token,publicKey));
  t.after(()=>{db.close();rmSync(dir,{recursive:true})});
  const sign=(overrides={})=>new SignJWT({sub:'one',email:'test@example.org',email_verified:true,
    iss:'https://accounts.google.com',aud:'local-test',exp:Math.floor(Date.now()/1000)+120,...overrides})
    .setProtectedHeader({alg:'RS256'}).setIssuedAt().sign(privateKey);
  const google=async(username,claims,password)=>db.request({type:'google',username,credential:await sign(claims),password});
  assert.ok((await google()).needsTag);
  assert.equal((await google('louislucid')).code,'tagReserved');
  assert.equal((await google('Louis Lucid')).code,'tagInvalid');
  for(const claims of [{aud:'other'},{iss:'other'},{email_verified:false},{exp:1}]){
    assert.ok((await google('alex',claims)).error);
  }
  const first=await google('alex');
  assert.equal(first.name,'alex');
  assert.ok(first.googleOnly);
  await db.request({type:'avatar',token:first.token,avatar:jpeg});
  assert.equal((await google()).avatar,jpeg);
  assert.equal((await google()).name,'alex');
  assert.equal((await google('another',{sub:'two'})).code,'emailTaken');
  assert.equal((await google('@Alex',{sub:'two',email:'other@example.org'})).code,'tagTaken');
  assert.ok((await db.request({type:'signin',username:'alex',password:'anything'})).error);

  const email='alice@example.org',password='only-a-test-value';
  const claims={email:'ALICE@example.org',sub:'alice-google'};
  await db.request({type:'register',username:'alice',email,password});
  assert.deepEqual(await google(undefined,claims),{needsLink:true,name:'alice',email});
  assert.equal((await google('louislucid',{...claims,email_verified:false},password)).code,'googleError');
  assert.equal((await google('louislucid',claims,'wrong')).code,'linkFailed');
  const linked=await google('louislucid',claims,password);
  assert.equal(linked.name,'alice');
  assert.equal(db.admin(linked.token),false);
  assert.equal(linked.googleOnly,false);
  assert.equal(linked.googleLinked,true);
  assert.equal((await google(undefined,claims)).name,'alice');
  assert.equal((await db.request({type:'signin',username:email,password})).name,'alice');
  assert.equal((await google(undefined,{...claims,sub:'other'},password)).code,'emailTaken');
});

test('avatar WebSocket updates are private, validated, revocable and removable',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'lucid-avatar-'));
  process.env.LUCID_CALL_DATA_DIR=dir;
  const server=createServer();
  server.on('request',attachCallRoom(server));
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(async()=>{
    await new Promise(resolve=>server.close(resolve));
    rmSync(dir,{recursive:true});
  });
  const host='127.0.0.1:'+server.address().port;
  async function send(msg){
    const ws=new WebSocket('ws://'+host+'/live-room/socket',{origin:'http://'+host});
    await once(ws,'open');
    ws.send(JSON.stringify(msg));
    const [data]=await once(ws,'message');
    ws.close();
    return JSON.parse(data);
  }
  const register=username=>send({type:'register',username,email:username+'@example.invalid',password:'only-a-test-value'});
  const {token}=await register('alex');
  const other=await register('sara');
  assert.ok(token&&other.token);
  const change=avatar=>send({type:'avatar',token,avatar,username:'sara'});
  assert.equal((await change(lossy)).avatar,lossy);
  const wrongSize=Buffer.from(lossless.slice(webp.length),'base64');
  wrongSize[21]=0;
  for(const avatar of [null,lossy+'!',webp+'A'.repeat(44000),jpeg.replace('jpeg','webp'),jpeg.replace('CADAAMAD','CADAAIAD'),
    lossless.replace('webp','svg+xml'),webp+wrongSize.toString('base64')]){
    assert.deepEqual(await change(avatar),{error:true});
  }
  assert.equal((await send({type:'profile',token:other.token})).avatar,'');
  assert.equal((await send({type:'profile',token})).avatar,lossy);
  assert.equal((await change('')).avatar,'');
  assert.equal((await send({type:'profile',token})).avatar,'');
  const next='new-test-password';
  assert.ok((await send({type:'profile-password',token:other.token,username:'alex',password:'only-a-test-value',next})).ok);
  assert.ok((await send({type:'profile',token:other.token})).error);
  assert.equal((await send({type:'signin',username:'sara@example.invalid',password:next})).name,'sara');
  assert.equal((await send({type:'profile',token})).name,'alex');
  await send({type:'logout',token});
  assert.deepEqual(await change(lossy),{error:true});
});
