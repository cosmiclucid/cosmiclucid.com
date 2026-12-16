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
    for(const action of ['contacts','contacts/delete','upload','save','publish'])assert.equal((await call(action,key,'{}')).status,403);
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
  const {createCMS}=await import('./cms.mjs');
  const second=createCMS(()=>false,dir);
  const {DatabaseSync}=await import('node:sqlite');
  const db=new DatabaseSync(join(dir,'portfolio.sqlite'));
  assert.equal(db.prepare('SELECT count(*) n FROM versions').get().n,2);
  db.close();second.close();
});
