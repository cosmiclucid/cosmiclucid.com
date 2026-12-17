import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {existsSync,mkdtempSync,readFileSync,rmSync,statSync,unlinkSync,writeFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createCMS} from './cms.mjs';

// Only the CMS is running. Stand in for the VPS worker via its private file handoff.
async function fixture(t){
  const dir=mkdtempSync(join(tmpdir(),'lucid-parser-http-'));
  const token=randomBytes(32).toString('base64url');
  const open=()=>createCMS(key=>key===token,dir);
  let cms=open();
  const server=createServer((req,res)=>cms.handle(req,res));
  t.after(async()=>{
    await new Promise(resolve=>server.close(resolve));
    cms.close();
    rmSync(dir,{recursive:true,force:true});
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const origin='http://127.0.0.1:'+server.address().port;
  async function send(route,data,status=200,{auth=token,from=origin}={}){
    const headers={'Content-Type':'application/json'};
    if(auth)headers.Authorization='Bearer '+auth;
    if(from)headers.Origin=from;
    const res=await fetch(origin+'/live-room/cms/'+route,{
      method:data===undefined?'GET':'POST',headers,body:JSON.stringify(data),redirect:'error'
    });
    const result=await res.json();
    assert.equal(res.status,status,route+' returned '+res.status+' instead of '+status);
    assert.equal(res.headers.get('cache-control'),'private, no-store');
    if(status>=400)assert.deepEqual(result,{error:true});
    return result;
  }
  const file=key=>join(dir,'parser'+(key?'-'+key:'')+'.json');
  const write=(key,data)=>writeFileSync(file(key),JSON.stringify(data));
  const queued=()=>JSON.parse(readFileSync(file('request'),'utf8'));
  const snapshot=(...runs)=>write('',{scripts:['private fixture'],runs});
  snapshot();
  return {send,file,queued,snapshot,write,restart(){cms.close();cms=open()}};
}

const start={mode:'web',country:'DE',term:'Zimmerei'};
const day=new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Berlin'});
const firm={id:'123456789012',name:'Beispiel Zimmerei',country:'DE',score:85,
  phone:'+493055501234',website:'https://example.com/kontakt',reason:'Kein Telefonlink'};
const coach={id:'profile_'+'b'.repeat(24),name:'Beispiel Studio',handle:'fitness_example',
  theme:'Profilimport',source:'https://www.instagram.com/fitness_example/'};
const run={id:randomUUID(),date:day,status:'done',prospects:[firm],accounts:[coach]};
const web={kind:'web',runId:run.id,id:firm.id};
const fitness={kind:'fitness',runId:run.id,id:coach.id};

test('only the owner can read, only same-origin owner requests can mutate',async t=>{
  const {send,file,snapshot}=await fixture(t);
  snapshot(run);
  const actions={start,import:{kind:'fitness',text:'Studio;@example'},review:{...web,reviewed:true},save:web};
  for(const auth of ['',randomBytes(32).toString('base64url')]){
    await send('parser',undefined,403,{auth});
    for(const [route,data] of Object.entries(actions))await send('parser/'+route,data,403,{auth});
  }
  for(const from of ['','https://other.invalid']){
    for(const [route,data] of Object.entries(actions))await send('parser/'+route,data,403,{from});
  }
  assert.equal(existsSync(file('request')),false);
  assert.deepEqual((await send('parser')).reviewed,[]);
  assert.deepEqual(await send('contacts'),[]);
  assert.deepEqual(await send('public',undefined,200,{auth:''}),{items:[]});
});

test('invalid criteria and unsupported actions have no queue or CRM side effects',async t=>{
  const {send,file}=await fixture(t);
  for(const patch of [{mode:'other'},{country:'US'},{term:4},{term:'a\nb'},{term:'x'.repeat(61)}]){
    await send('parser/start',{...start,...patch},400);
  }
  for(const text of ['','Incomplete','Missing;;','<name>;@studio','Name;@direct','Name;bad..id',
    'Name;;http://example.com','Name;;https://instagram.com/xyz','Name;;https://localhost/',
    'Name;;https://example.com:8888','Name;studio;https://example.com;extra','Name;studio\n'.repeat(13)]){
    await send('parser/import',{kind:'web',text},400);
  }
  await send('parser/import',{kind:'fitness',text:'Studio;;https://example.com'},400);
  await send('parser/import',{kind:'all',text:'Studio;@example'},400);
  await send('parser/start',{...start,term:'x'.repeat(17000)},413);
  await send('parser/unknown',start,404);
  await send('parser/start',undefined,403);
  unlinkSync(file(''));
  await send('parser',undefined,503);
  await send('parser/start',start,503);
  assert.equal(existsSync(file('request')),false);
  assert.deepEqual(await send('contacts'),[]);
});

test('one queued job, conflict while active, independent same-day results after completion',async t=>{
  const {send,file,queued,write,snapshot,restart}=await fixture(t);
  const {id}=await send('parser/start',{...start,term:' Zimmerei ',id:'ignored',trigger:'other',
    command:'ignored',url:'https://example.com',profiles:[coach]},202);
  const job=queued();
  assert.match(id,/^[a-f0-9-]{36}$/);
  assert.deepEqual(job,{...start,id,status:'queued',trigger:'manual',phase:job.phase,started:job.started});
  assert.ok(Number.isFinite(Date.parse(job.started)));
  assert.equal(statSync(file('request')).mode&0o077,0);
  await send('parser/start',start,409);
  assert.deepEqual(queued(),job);
  restart();
  assert.deepEqual((await send('parser')).current,job);
  write('active',{...job,status:'running'});
  unlinkSync(file('request'));
  assert.equal((await send('parser')).current.status,'running');
  await send('parser/import',{kind:'fitness',text:'Studio;@example'},409);
  const first={...job,date:day,status:'done',created:2,duplicates:0};
  snapshot(first);
  unlinkSync(file('active'));
  assert.equal((await send('parser')).current,null);
  const next=await send('parser/start',start,202);
  assert.notEqual(next.id,id);
  const second={...queued(),date:day,status:'done',created:0,duplicates:2};
  snapshot(second,first);
  unlinkSync(file('request'));
  restart();
  const state=await send('parser');
  assert.deepEqual(state.runs,[second,first]);
  assert.equal(state.current,null);
});

test('stale pending request reports failure and a fresh attempt can replace it',async t=>{
  const {send,write,queued}=await fixture(t);
  const id=randomUUID();
  write('request',{...start,id,status:'queued',started:new Date(Date.now()-3600000).toISOString()});
  const {runs,current}=await send('parser');
  assert.equal(current,null);
  assert.equal(runs[0].status,'error');
  assert.equal(runs[0].id,id);
  assert.equal(runs[0].created,undefined);
  const next=await send('parser/start',start,202);
  assert.notEqual(next.id,id);
  assert.equal(queued().id,next.id);
});

test('profile import normalizes handles, removes tracking, accepts website-only firms and limits public status',async t=>{
  const {send,queued}=await fixture(t);
  const text='Studio;@Example_01\r\nStudio;example_01\nFirma;;https://example.com/kontakt?ref=test#section';
  const {id}=await send('parser/import',{kind:'web',country:'AT',text},202);
  const job=queued();
  assert.equal(job.id,id);
  assert.deepEqual([job.trigger,job.country,job.mode],['import','AT','web']);
  assert.deepEqual(job.profiles.map(({name,handle,url})=>[name,handle,url]),
    [['Studio','example_01',''],['Firma','','https://example.com/kontakt']]);
  for(const p of job.profiles)assert.match(p.id,/^profile_[a-f0-9]{24}$/);
  assert.notEqual(job.profiles[0].id,job.profiles[1].id);
  assert.equal('profiles' in (await send('parser')).current,false);
  assert.deepEqual(await send('contacts'),[]);
});

test('mark and undo survive CMS restart, remain independent of manual CRM saves',async t=>{
  const {snapshot,send,restart}=await fixture(t);
  snapshot(run);
  await send('parser/review',{...web,reviewed:'true'},400);
  await send('parser/review',{...web,kind:'fitness',reviewed:true},404);
  for(const item of [web,fitness,web])await send('parser/review',{...item,reviewed:true});
  restart();
  assert.deepEqual((await send('parser')).reviewed.sort(),['fitness:'+coach.id,'web:'+firm.id]);
  await send('parser/review',{...web,reviewed:false});
  restart();
  assert.deepEqual((await send('parser')).reviewed,['fitness:'+coach.id]);
  assert.deepEqual(await send('contacts'),[]);
});

test('manual import uses only verified server fields and preserves duplicate CRM records',async t=>{
  const {snapshot,send,restart}=await fixture(t);
  const alias={...firm,id:'123456789013',name:'Zimmerei Zweigname'};
  const missing={...firm,id:'123456789014',phone:''};
  snapshot({...run,prospects:[firm,alias,missing]});
  await send('parser/save',{...web,id:'missing'},400);
  await send('parser/save',{...web,runId:randomUUID()},404);
  await send('parser/save',{...web,id:missing.id,phone:firm.phone},400);
  await send('parser/save',{...web,kind:'fitness'},404);
  assert.deepEqual(await send('contacts'),[]);
  const client={...web,phone:'+43123456789',score:100,name:'Ignored',notes:'Ignored'};
  assert.deepEqual(await send('parser/save',client),{ok:true,created:true});
  const [record]=await send('contacts');
  assert.deepEqual([record.name,record.phone,record.stage],[firm.name,firm.phone,'Neu']);
  assert.ok(record.notes.includes(firm.website)&&record.notes.includes(firm.reason));
  assert.match(record.notes,/Score 85\/100/);
  assert.match(record.notes,/Keine Kontaktfreigabe/);
  const edited=await send('contacts',{...record,stage:'Kunde',notes:record.notes+'\nEigene Notiz'});
  restart();
  for(const id of [firm.id,alias.id])assert.deepEqual(await send('parser/save',{...web,id}),{ok:true,created:false});
  assert.deepEqual(await send('contacts'),edited);
  const state=await send('parser');
  assert.ok(state.saved.includes('web:'+firm.id));
  assert.equal(state.leads[0].score,firm.score);
});

test('fitness business accounts remain separate from web qualification, with no supplied phone or score',async t=>{
  const {send,snapshot,queued}=await fixture(t);
  const {id}=await send('parser/import',{kind:'fitness',text:coach.name+';@'+coach.handle},202);
  const job=queued();
  assert.equal(job.mode,'fitness');
  const account={...coach,id:job.profiles[0].id};
  snapshot({...run,id,accounts:[account]});
  const save={kind:'fitness',id:account.id,runId:id,phone:firm.phone,score:firm.score};
  assert.equal((await send('parser/save',save)).created,true);
  assert.equal((await send('parser/save',save)).created,false);
  const {leads,saved}=await send('parser');
  assert.deepEqual(saved,['fitness:'+account.id]);
  assert.equal(leads.length,1);
  assert.equal(leads[0].phone,'');
  assert.equal(leads[0].score,null);
  assert.ok(leads[0].notes.startsWith('[Lucid Parser fitness:'));
  assert.ok(leads[0].notes.includes(coach.source));
  assert.match(leads[0].notes,/Kooperationsprüfung/);
});

test('private review cards survive report rollover and promote once with a pitch',async t=>{
  const {send,write}=await fixture(t);
  const x={...firm,date:day,started:new Date().toISOString(),pitch:'Welche Pläne brauchen Sie?'};
  write('review',[x]);
  await send('parser/list',undefined,403,{auth:''});
  const [a]=await send('parser/list');
  assert.equal(a.reviewed,false);
  await send('parser/review',{...web,reviewed:true});
  for(const created of [true,false])assert.equal((await send('parser/save',{...web,runId:'review'})).created,created);
  const [b]=await send('parser/list');
  assert.ok(b.contactId&&b.reviewed);
  assert.ok((await send('contacts'))[0].notes.includes(x.pitch));
});
