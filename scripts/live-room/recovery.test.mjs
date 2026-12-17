import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setImmediate as tick} from 'node:timers/promises';
import {recovery,smtp} from './recovery.mjs';

test('expiry, retry limits, cooldown and unavailable mail',async()=>{
  let now=1000000;
  const sent=[];
  const codes=recovery((email,code)=>sent.push(code),()=>now);
  assert.deepEqual(recovery(smtp({})).issue('x','user'),{unavailable:true});
  codes.issue('a','user');codes.issue('a','user');
  await tick();
  assert.equal(sent.length,1);
  now+=900000;
  assert.equal(codes.consume('a',sent[0]),undefined);
  codes.issue('a','user');
  await tick();
  for(let i=0;i<5;i++)codes.consume('a','wrong');
  assert.equal(codes.consume('a',sent[1]),undefined);
});

test('password change and email reset isolate users and revoke sessions',async t=>{
  const dir=process.env.LUCID_CALL_DATA_DIR=mkdtempSync(join(tmpdir(),'reset-test-'));
  const {accounts}=await import('./accounts.mjs');
  const sent=[];
  const db=accounts(async()=>({email:'google@example.org',subject:'123'}),(email,code)=>sent.push({email,code}));
  t.after(()=>{db.close();rmSync(dir,{recursive:true})});
  const req=(type,data)=>db.request({type,...data});
  const email='alice@example.org',password='first-test-password',next='second-test-password';
  const {token}=await req('register',{username:'alice',email,password});
  const bob=await req('register',{username:'bob',email:'bob@example.org',password});
  const google=await req('google',{username:'googleuser'});
  assert.equal(google.googleOnly,true);
  assert.ok((await req('profile-password',{password,next})).error);
  assert.ok((await req('profile-password',{token,password:'wrong',next})).error);
  assert.equal((await req('profile-password',{token,password,next:'missingSymbol123'})).code,'passwordInvalid');
  assert.ok((await req('profile-password',{token,password,next})).ok);
  assert.ok((await req('profile',{token})).error);
  assert.ok((await req('signin',{username:email,password})).error);
  const login=await req('signin',{username:email,password:next});
  assert.equal(login.name,'alice');
  for(const address of ['unknown@example.org','google@example.org',email]){
    assert.deepEqual(await req('forgot-password',{email:address}),{ok:true});
  }
  await tick();
  assert.equal(sent.length,1);
  const reset={email,code:sent[0].code,next:'third-test-password'};
  assert.ok((await req('reset-password',{...reset,email:'bob@example.org'})).error);
  assert.equal((await req('reset-password',{...reset,next:'missingSymbol123'})).code,'passwordInvalid');
  assert.ok((await req('reset-password',reset)).ok);
  assert.ok((await req('reset-password',reset)).error);
  assert.ok((await req('profile',{token:login.token})).error);
  assert.equal((await req('profile',{token:bob.token})).name,'bob');
  assert.equal((await req('signin',{username:email,password:reset.next})).name,'alice');
});

test('a concurrent reset invalidates Google linking and login only for the affected account',async t=>{
  const dir=process.env.LUCID_CALL_DATA_DIR=mkdtempSync(join(tmpdir(),'reset-link-'));
  const {accounts}=await import('./accounts.mjs');
  const db=accounts(async credential=>credential);
  t.after(()=>{db.close();rmSync(dir,{recursive:true})});
  const create=username=>db.request({type:'register',username,email:username+'@example.org',password:'first-test-password'});
  const {token}=await create('alice');
  await create('bob');
  const alice={email:'alice@example.org',subject:'alice'};
  const bob={email:'bob@example.org',subject:'bob'};
  const google=(credential,password)=>db.request({type:'google',credential,password});
  const reset=(token,password,next)=>db.request({type:'profile-password',token,password,next});
  const held=Promise.withResolvers();
  const inFlight=google(held.promise,'first-test-password');
  const unrelated=google(held.promise.then(()=>bob),'first-test-password');
  assert.ok((await reset(token,'first-test-password','second-test-password')).ok);
  held.resolve(alice);
  assert.equal((await inFlight).code,'linkFailed');
  assert.equal((await unrelated).name,'bob');
  assert.ok((await google(alice)).needsLink);
  const linked=await google(alice,'second-test-password');
  const verification=Promise.withResolvers();
  const oldLogin=google(verification.promise);
  assert.ok((await reset(linked.token,'second-test-password','third-test-password')).ok);
  verification.resolve(alice);
  assert.equal((await oldLogin).code,'badLogin');
  assert.equal((await google(alice)).name,'alice');
});
