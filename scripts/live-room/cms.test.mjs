import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer,request} from 'node:http';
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
  const password=randomBytes(24).toString('hex')+'!';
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
    for(const action of ['contacts','contacts/delete','deals','deals/delete','activities','activities/delete',
      'tasks','tasks/delete','inquiries/accept','inquiries/delete','upload','save','publish']){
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

async function startCRM(t,dir=mkdtempSync(join(tmpdir(),'lucid-crm-'))){
  const {createCMS}=await import('./cms.mjs');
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
  async function submit(data,status=202,headers={}){
    const res=await fetch(origin+'/live-room/cms/inquiry',{
      method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...headers},
      body:typeof data==='string'?data:JSON.stringify(data)
    });
    assert.equal(res.status,status);
    assert.equal(res.headers.get('cache-control'),'private, no-store');
    assert.deepEqual(await res.json(),status===202?{ok:true}:{error:true});
  }
  return {send,submit,origin,restart(){cms.close();cms=open()}};
}

test('CRM relations, revisions, activity ordering, isolation and persistence across restarts',async t=>{
  const {send,restart}=await startCRM(t);
  const empty={contacts:[],deals:[],activities:[],tasks:[],inquiries:[]};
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
  assert.deepEqual(result,{contacts:[second,first],deals:[updated],activities:[meeting,saved],tasks:[],inquiries:[]});
  for(const route of ['public','state']){
    const json=JSON.stringify(await send(route));
    assert.ok(!json.includes(deal.title)&&!json.includes(note.body));
  }
  restart();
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

test('CRM tasks preserve existing contacts, require valid input and protect revisions across restarts',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'lucid-tasks-'));
  const {DatabaseSync}=await import('node:sqlite');
  const db=new DatabaseSync(join(dir,'portfolio.sqlite'));
  const content={name:'Kunde',company:'',email:'',phone:'',stage:'Neu',next:'',notes:''};
  const first={id:'legacy',revision:3,...content};
  db.exec('CREATE TABLE contacts(id TEXT PRIMARY KEY, revision INTEGER NOT NULL, content TEXT NOT NULL)');
  db.prepare('INSERT INTO contacts VALUES(?,?,?)').run(first.id,first.revision,JSON.stringify(content));
  db.close();
  const {send,restart}=await startCRM(t,dir);
  const initial={contacts:[first],deals:[],activities:[],tasks:[],inquiries:[]};
  assert.deepEqual(await send('crm'),initial);
  const task={id:'',revision:0,contactId:first.id,title:'Rückruf planen',next:'2028-02-29',priority:'Normal',done:false};
  await send('tasks',task,403,'https://other.invalid');
  for(const patch of [{id:null},{revision:'0'},{revision:1},{contactId:''},{contactId:'unknown'},
    {title:'  '},{title:'x'.repeat(161)},{next:''},{next:undefined},{next:'2027-02-29'},{next:'2028-2-29'},
    {next:'2028-02-29T12:00Z'},{priority:'Medium'},{done:0},{done:'false'},{done:undefined}]){
    await send('tasks',{...task,...patch},400);
  }
  const result=await send('tasks',{...task,title:'  '+task.title+'  '});
  const [created]=result.tasks;
  assert.ok(created.id);
  assert.deepEqual(result,{...initial,tasks:[{...task,id:created.id,revision:1}]});
  await send('contacts/delete',first,409);
  for(const route of ['public','state','contacts']){
    assert.ok(!JSON.stringify(await send(route)).includes(task.title));
  }
  const [second]=await send('contacts',{...content,id:'',revision:0,name:'Partner'});
  const update={...created,title:'x'.repeat(160),contactId:second.id,priority:'Hoch',next:'2028-03-01',done:true};
  const {tasks:[updated]}=await send('tasks',update);
  assert.deepEqual(updated,{...update,revision:2});
  await send('tasks',created,409);
  await send('tasks/delete',created,409);
  await send('tasks/delete',{id:updated.id},400);
  await send('tasks/delete',updated,403,'https://other.invalid');
  assert.deepEqual(await send('contacts/delete',first),[second]);
  await send('contacts/delete',second,409);
  restart();
  const persisted={...initial,contacts:[second],tasks:[updated]};
  assert.deepEqual(await send('crm'),persisted);
  const {tasks:[reopened]}=await send('tasks',{...updated,priority:'Niedrig',done:false});
  assert.deepEqual(reopened,{...updated,priority:'Niedrig',done:false,revision:3});
  const key={id:reopened.id,revision:reopened.revision};
  assert.deepEqual(await send('tasks/delete',key),{...persisted,tasks:[]});
  await send('tasks/delete',key,409);
  await send('tasks',reopened,409);
  assert.deepEqual(await send('contacts/delete',second),[]);
});

const inquiry={name:'Testperson',email:'Lead@example.invalid',subject:'Videodreh',message:'Interne Anfrage\nfür eine Produktion'};

test('public inquiry is write-only, origin restricted, validated, private and deduplicated',async t=>{
  const {send,submit,origin,restart}=await startCRM(t);
  const empty=await send('crm');
  for(const path of ['inquiry','inquiries','crm']){
    assert.equal((await fetch(origin+'/live-room/cms/'+path)).status,403);
  }
  await submit(inquiry,403,{Origin:'https://other.invalid'});
  await submit(inquiry,403,{Origin:'http://localhost:9009'});
  await submit(inquiry,415,{'Content-Type':'text/plain'});
  await submit(inquiry,415,{'Content-Type':'application/jsonp'});
  await submit('x'.repeat(32769),413);
  await submit('{',400);
  for(const patch of [{id:'client'},{name:'  '},{name:'x'.repeat(121)},{email:'invalid'},
    {email:'x'.repeat(250)+'@a.org'},{subject:'x'.repeat(181)},{subject:''},{subject:'a\nb'},
    {message:true},{message:undefined},{message:'   '},{message:'a\u0000b'},{message:'x'.repeat(4001)}]){
    await submit({...inquiry,...patch},400);
  }
  assert.deepEqual(await send('crm'),empty);
  await submit({...inquiry,name:'  '+inquiry.name+' ',message:inquiry.message+'  '},202,{'Content-Type':'application/json; charset=utf-8'});
  const result=await send('crm');
  const [pending]=result.inquiries;
  assert.ok(pending.id&&pending.stamp>0);
  assert.deepEqual(result,{...empty,inquiries:[{...inquiry,id:pending.id,stamp:pending.stamp}]});
  restart();
  await submit(inquiry);
  assert.deepEqual(await send('crm'),result);
  for(const path of ['public','state','contacts']){
    const data=JSON.stringify(await send(path));
    assert.ok(!data.includes(inquiry.email)&&!data.includes(inquiry.subject)&&!data.includes(pending.id));
  }
  for(const [from,status] of [['https://louislucid.com',202],['https://www.louislucid.com',202],
    ['https://louislucid.com.invalid',403],['http://louislucid.com',403]]){
    const req=request(origin+'/live-room/cms/inquiry',{
      method:'POST',headers:{Host:'louislucid.com',Origin:from,'Content-Type':'application/json'}
    });
    const response=once(req,'response');
    req.end(JSON.stringify(inquiry));
    const [res]=await response;
    res.resume();
    assert.equal(res.statusCode,status);
  }
  assert.deepEqual(await send('crm'),result);
  await submit({...inquiry,subject:'Zweite Anfrage'});
  const [second,first]=(await send('crm')).inquiries;
  assert.equal(second.subject,'Zweite Anfrage');
  assert.deepEqual(first,pending);
  await send('inquiries/delete',{id:second.id},403,'https://other.invalid');
  assert.deepEqual(await send('inquiries/delete',{id:second.id}),result);
  await send('inquiries/delete',{id:second.id},409);
  assert.deepEqual(await send('inquiries/delete',{id:first.id}),empty);
  restart();
  assert.deepEqual(await send('crm'),empty);
});

test('admin accepts an inquiry once and creates a contact, dated activity and open task atomically',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'lucid-inquiry-'));
  const {send,submit,restart}=await startCRM(t,dir);
  const lead={...inquiry,subject:'x'.repeat(180),message:'y'.repeat(4000)};
  await submit(lead);
  const before=await send('crm');
  const [{id,stamp}]=before.inquiries;
  const accept={id,contactId:'',next:'2028-02-29'};
  await send('inquiries/accept',accept,403,'https://other.invalid');
  await send('inquiries/accept',{...accept,next:'2027-02-29'},400);
  await send('inquiries/accept',{...accept,next:''},400);
  await send('inquiries/accept',{...accept,contactId:undefined},400);
  await send('inquiries/accept',{...accept,contactId:'lost'},409);
  assert.deepEqual(await send('crm'),before);

  // Force the last write to fail, after the inquiry, contact and activity have changed.
  const {DatabaseSync}=await import('node:sqlite');
  const db=new DatabaseSync(join(dir,'portfolio.sqlite'));
  db.exec("CREATE TRIGGER fail_task BEFORE INSERT ON tasks BEGIN SELECT RAISE(ABORT,'test'); END");
  await send('inquiries/accept',accept,400);
  assert.deepEqual(await send('crm'),before);
  db.exec('DROP TRIGGER fail_task');
  db.close();

  const {acceptedContactId:contactId,...accepted}=await send('inquiries/accept',accept);
  const [activity]=accepted.activities;
  const [task]=accepted.tasks;
  assert.ok(contactId&&task.id&&activity.id);
  assert.deepEqual(accepted,{
    contacts:[{id:contactId,revision:1,name:lead.name,email:lead.email,company:'',phone:'',stage:'Neu',next:'',notes:''}],
    activities:[{id:activity.id,contactId,kind:'Anfrage',body:lead.subject+'\n\n'+lead.message,stamp}],
    tasks:[{id:task.id,revision:1,contactId,title:('Antwort auf '+lead.subject).slice(0,160),next:accept.next,priority:'Normal',done:false}],
    inquiries:[],deals:[]
  });
  restart();
  await send('inquiries/accept',accept,409);
  await send('inquiries/delete',{id},409);
  assert.deepEqual(await send('crm'),accepted);
});

test('accept requires the current email match and never overwrites private contact fields',async t=>{
  const {send,submit}=await startCRM(t);
  await submit(inquiry);
  const [{id}]=(await send('crm')).inquiries;
  const contact={id:'',revision:0,name:'Bestandskunde',email:inquiry.email.toLowerCase(),company:'Studio',
    phone:'123',stage:'Kunde',next:'2028-03-01',notes:'Privat'};
  const [existing]=await send('contacts',contact);
  const [other]=await send('contacts',{...contact,email:'other@example.invalid'});
  const prior=await send('crm');
  const accept={id,contactId:existing.id,next:'2028-03-08'};
  await send('inquiries/accept',{...accept,contactId:''},409);
  await send('inquiries/accept',{...accept,contactId:other.id},409);
  assert.deepEqual(await send('crm'),prior);
  const result=await send('inquiries/accept',accept);
  assert.deepEqual(result.contacts,prior.contacts);
  assert.equal(result.acceptedContactId,existing.id);
  assert.equal(result.tasks[0].contactId,existing.id);
  assert.equal(result.activities[0].contactId,existing.id);
  assert.deepEqual(result.inquiries,[]);
  await send('inquiries/accept',accept,409);
});

test('public inquiry intake limits bursts and pending volume without evicting records',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'lucid-inquiry-limit-'));
  const {send,submit,restart}=await startCRM(t,dir);
  for(let i=0;i<20;i++)await submit(inquiry);
  await submit({...inquiry,name:'Another'},429,{'X-Forwarded-For':'192.0.2.1'});
  assert.equal((await send('crm')).inquiries.length,1);
  const {DatabaseSync}=await import('node:sqlite');
  const db=new DatabaseSync(join(dir,'portfolio.sqlite'));
  db.exec("WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i<249) INSERT INTO inquiries SELECT i,1,'Test','queue@example.invalid',i,'test' FROM n");
  db.close();
  const full=await send('crm');
  assert.equal(full.inquiries.length,250);
  restart();
  await submit({...inquiry,subject:'Full'},503);
  assert.deepEqual(await send('crm'),full);
  await send('inquiries/delete',{id:full.inquiries[0].id});
  await submit({...inquiry,subject:'Free again'});
  assert.equal((await send('crm')).inquiries[0].subject,'Free again');
});
