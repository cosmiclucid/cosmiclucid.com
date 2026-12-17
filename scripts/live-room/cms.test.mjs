import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomBytes} from 'node:crypto';
import {WebSocket} from 'ws';

test('admin session, private drafts and covers, publish, conflict, logout and persistence',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'lucid-cms-'));
  process.env.LUCID_CALL_DATA_DIR=dir;
  const {changePassword}=await import('./admin.mjs');
  const {attachCallRoom}=await import('./signaling.mjs');
  const password=randomBytes(24).toString('hex');
  await changePassword(password);
  const server=createServer();
  server.on('request',attachCallRoom(server));
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(async()=>{
    await new Promise(resolve=>server.close(resolve));
    rmSync(dir,{recursive:true,force:true});
  });
  const host='127.0.0.1:'+server.address().port;
  const origin='http://'+host;
  async function account(msg){
    const ws=new WebSocket('ws://'+host+'/live-room/socket',{origin});
    await once(ws,'open');
    ws.send(JSON.stringify(msg));
    const [data]=await once(ws,'message');
    ws.close();
    return JSON.parse(data);
  }
  function call(route,token,body,from=origin){
    return fetch(origin+'/live-room/cms/'+route,{method:body?'POST':'GET',headers:{Origin:from,Authorization:'Bearer '+token},body});
  }
  const {token}=await account({type:'signin',username:'louislucid',password});
  const guest=await account({type:'register',username:'other',email:'other@example.invalid',password});
  assert.ok(guest.token&&token);
  for(const key of [undefined,guest.token,'louislucid']){
    assert.equal((await call('state',key)).status,403);
    assert.equal((await call('contacts',key)).status,403);
    assert.equal((await call('crm',key)).status,403);
    for(const action of ['contacts','contacts/delete','deals','deals/delete','activities','activities/delete','upload','save','publish']){
      assert.equal((await call(action,key,'{}')).status,403);
    }
  }
  assert.equal((await call('publish',token,'{}','https://other.invalid')).status,403);
  assert.equal((await call('upload',token,'fake')).status,400);
  const contact={name:'Privat',email:'crm@example.invalid',company:'',phone:'',stage:'Neu',notes:'intern',next:'',id:'',revision:0};
  const save=c=>call('contacts',token,JSON.stringify(c));
  assert.equal((await save({...contact,next:'2026-02-31'})).status,400);
  const [created]=await (await save(contact)).json();
  assert.ok(created.id);
  assert.equal((await save({...created,stage:'Kunde'})).status,200);
  assert.equal((await save(created)).status,409);
  for(const route of ['public','state'])assert.ok(!(await (await call(route,token)).text()).includes(contact.email));
  const [saved]=await (await call('contacts',token)).json();
  assert.equal(saved.stage,'Kunde');
  assert.deepEqual(await (await call('contacts/delete',token,JSON.stringify(saved))).json(),[]);
  const blob=new Blob([Buffer.from('UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA','base64')],{type:'image/webp'});
  const media=await (await call('upload',token,blob)).json();
  assert.ok(media.id);
  const image='image/'+media.id;
  const project={title:'Test',type:'Portfolio',path:'/amnesia',img:'/live-room/cms/'+image};
  const payload=(revision,path=project.path)=>JSON.stringify({revision,items:[{...project,path}]});
  for(const path of ['javascript:alert(1)','//example.org','/\\example.org'])assert.equal((await call('save',token,payload(0,path))).status,400);
  assert.equal((await call('save',token,payload(0))).status,200);
  assert.equal((await call(image,guest.token)).status,404);
  assert.equal((await call(image,token)).status,200);
  assert.deepEqual(await (await call('public')).json(),{items:[]});
  assert.equal((await call('publish',token,payload(0))).status,409);
  assert.equal((await call('publish',token,payload(1))).status,200);
  assert.equal((await call(image)).status,200);
  assert.deepEqual(await (await call('public')).json(),{items:[project]});
  await account({type:'logout',token});
  assert.equal((await call('state',token)).status,403);
  assert.equal((await call('crm',token)).status,403);
  const {createCMS}=await import('./cms.mjs');
  const second=createCMS(()=>false,dir);
  const {DatabaseSync}=await import('node:sqlite');
  const db=new DatabaseSync(join(dir,'portfolio.sqlite'));
  assert.equal(db.prepare('SELECT count(*) n FROM versions').get().n,2);
  db.close();second.close();
});

test('CRM relations, revisions, activity ordering, isolation and persistence across restarts',async t=>{
  const {createCMS}=await import('./cms.mjs');
  const dir=mkdtempSync(join(tmpdir(),'lucid-crm-'));
  const token=randomBytes(32).toString('base64url');
  const open=()=>createCMS(key=>key===token,dir);
  let cms=open();
  const server=createServer((req,res)=>cms.handle(req,res));
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(async()=>{
    await new Promise(resolve=>server.close(resolve));
    cms.close();
    rmSync(dir,{recursive:true,force:true});
  });
  const origin='http://127.0.0.1:'+server.address().port;
  async function send(route,data,status=200,from=origin){
    const res=await fetch(origin+'/live-room/cms/'+route,{
      method:data?'POST':'GET',headers:{Origin:from,Authorization:'Bearer '+token},body:JSON.stringify(data)
    });
    assert.equal(res.status,status,route);
    assert.equal(res.headers.get('cache-control'),'private, no-store');
    return res.json();
  }
  const empty={contacts:[],deals:[],activities:[]};
  assert.deepEqual(await send('crm'),empty);
  const contact={id:'',revision:0,name:'Kunde',company:'',email:'',phone:'',stage:'Neu',next:'',notes:''};
  const [first]=await send('contacts',contact);
  const [second]=await send('contacts',{...contact,name:'Partner'});
  const deal={id:'',revision:0,contactId:first.id,title:'Filmlizenz',stage:'Anfrage',amount:12345,next:'2028-02-29'};
  await send('deals',deal,403,'https://other.invalid');
  for(const patch of [{stage:'unknown'},{contactId:'absent'},{title:' '},{title:'x'.repeat(121)},
    {next:'2027-02-29'},{next:null},{amount:-1},{amount:100000000000},{amount:3.14},{amount:'150'}]){
    await send('deals',{...deal,...patch},400);
  }
  const {deals:[created]}=await send('deals',deal);
  assert.ok(created.id);
  assert.deepEqual(created,{...deal,id:created.id,revision:1});
  await send('contacts/delete',first,409);
  const {deals:[updated]}=await send('deals',{...created,stage:'Angebot',contactId:second.id});
  assert.deepEqual(updated,{...created,revision:2,stage:'Angebot',contactId:second.id});
  await send('deals',created,409);
  await send('deals/delete',created,409);

  const note={contactId:first.id,kind:'Notiz',body:'Interne Nachricht'};
  for(const patch of [{kind:'unknown'},{contactId:''},{body:'  '},{body:'x'.repeat(4001)}]){
    await send('activities',{...note,...patch},400);
  }
  const {activities:[saved]}=await send('activities',{...note,id:'client',stamp:1});
  assert.ok(saved.id&&saved.id!=='client'&&saved.stamp>1);
  const result=await send('activities',{...note,contactId:second.id,kind:'Meeting'});
  const [meeting]=result.activities;
  assert.deepEqual(result,{contacts:[second,first],deals:[updated],activities:[meeting,saved]});
  for(const route of ['public','state']){
    const json=JSON.stringify(await send(route));
    assert.ok(!json.includes(deal.title)&&!json.includes(note.body));
  }
  cms.close();
  cms=open();
  assert.deepEqual(await send('crm'),result);
  assert.deepEqual(await send('contacts/delete',first),[second]);
  assert.deepEqual((await send('crm')).activities,[meeting]);
  await send('contacts/delete',second,409);
  assert.deepEqual((await send('activities/delete',{id:meeting.id})).activities,[]);
  await send('activities/delete',{id:meeting.id},409);
  assert.deepEqual((await send('deals/delete',updated)).deals,[]);
  assert.deepEqual(await send('contacts/delete',second),[]);
  assert.deepEqual(await send('crm'),empty);
});
