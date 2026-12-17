import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { WebSocket } from 'ws';

test('invite-only groups, routing, departures and private call isolation', {timeout:10000}, async t=>{
  const dir=mkdtempSync(join(tmpdir(),'lucid-group-'));
  process.env.LUCID_CALL_DATA_DIR=dir;
  const {changePassword}=await import('./admin.mjs');
  const {attachCallRoom}=await import('./signaling.mjs');
  const password=randomBytes(24).toString('hex')+'!';
  await changePassword(password);
  const server=createServer();
  attachCallRoom(server);
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const clients=[];
  t.after(async()=>{
    clients.forEach(ws=>ws.terminate());
    await new Promise(resolve=>server.close(resolve));
    rmSync(dir,{recursive:true,force:true});
  });
  const host='127.0.0.1:'+server.address().port;
  async function connect(data){
    const ws=new WebSocket('ws://'+host+'/live-room/socket',{origin:'http://'+host});
    clients.push(ws);
    const queue=[];
    ws.on('message',raw=>queue.push(JSON.parse(raw)));
    ws.next=async()=>{
      if(!queue.length)await once(ws,'message');
      return queue.shift();
    };
    ws.done=once(ws,'close').then(([code])=>code);
    await once(ws,'open');
    ws.send(JSON.stringify(data));
    return ws;
  }
  const login=await connect({type:'signin',username:'louislucid',password});
  const {token}=await login.next();
  const open={type:'host',key:token,group:true};
  const louis=await connect(open);
  const {invite}=await louis.next();
  const guest={type:'guest',key:invite,group:true};
  assert.equal(await (await connect({...guest,group:false})).done,1008);
  const a=await connect({...guest,accountToken:'invalid',profile:{name:'louislucid'}});
  const b=await connect(guest);
  const c=await connect(guest);
  assert.equal(await (await connect(guest)).done,1008);
  for(const client of [a,b,c])assert.equal((await client.next()).type,'ready');
  for(const id of [1,2,3])assert.deepEqual(await louis.next(),{type:'peer',id,offer:true});
  for(const id of [0,1,3])assert.equal((await b.next()).id,id);
  a.send(JSON.stringify({type:'offer',to:2,from:0,data:'offer'}));
  assert.deepEqual(await b.next(),{type:'offer',from:1,data:'offer'});
  a.close();
  assert.deepEqual(await b.next(),{type:'left',id:1});
  assert.equal((await (await connect(guest)).next()).id,4);
  louis.close();
  assert.equal(await b.done,1000);
  assert.equal(await c.done,1000);
  assert.equal(await (await connect(guest)).done,1008);
  process.env.LUCID_LK_KEY='test';
  process.env.LUCID_LK_SECRET=randomBytes(32).toString('hex');
  const conference=await connect({...open,sfu:true});
  const readyHost=await conference.next();
  const claims=jwt=>JSON.parse(Buffer.from(jwt.split('.')[1],'base64url'));
  const owner=claims(readyHost.mediaToken);
  assert.equal(owner.sub,'member-0');
  assert.notEqual(owner.video.room,readyHost.invite);
  const groupJoin={...guest,key:readyHost.invite,sfu:true};
  for(let id=1;id<=7;id++){
    const current=claims((await (await connect(groupJoin)).next()).mediaToken);
    assert.equal(current.sub,'member-'+id);
    assert.equal(current.video.room,owner.video.room);
    assert.equal(current.video.roomAdmin,undefined);
    assert.equal(current.exp-current.nbf,125);
  }
  assert.equal(await (await connect(groupJoin)).done,1008);
  const closed=Promise.withResolvers();
  t.mock.method(globalThis,"fetch",async()=>{closed.resolve();return {ok:true}});
  conference.close();
  await conference.done;
  await closed.promise;


  const finished=Promise.withResolvers();
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    if(url.endsWith('/CreateRoom')){
      const body=JSON.parse(options.body);
      assert.equal(body.max_participants,12);
      return {ok:true,json:async()=>body};
    }
    finished.resolve();
    return {ok:true};
  });
  const demoHost=await connect({...open,sfu:true,demo:true});
  const demo=await demoHost.next();
  assert.equal(demo.demoTokens.length,10);
  const ids=new Set();
  for(const jwt of demo.demoTokens){
    const bot=claims(jwt);
    ids.add(bot.sub);
    assert.deepEqual(bot.video.canPublishSources,['camera']);
    assert.equal(bot.video.canSubscribe,false);
    assert.equal(bot.video.canPublishData,false);
    assert.equal(bot.video.room,claims(demo.mediaToken).video.room);
  }
  assert.equal(ids.size,10);
  const testInvite={...groupJoin,key:demo.invite,demo:true};
  const participantReady=await (await connect(testInvite)).next();
  assert.equal(participantReady.type,'ready');
  assert.equal(participantReady.demoTokens,undefined);
  assert.equal(await (await connect(testInvite)).done,1008);
  demoHost.close();
  await finished.promise;
  const privateHost=await connect({...open,group:false});
  const privateInvite=(await privateHost.next()).invite;
  assert.equal(await (await connect({...guest,key:privateInvite})).done,1008);
  const direct={type:'guest',key:privateInvite};
  const registration=await connect({type:'register',username:'studio',email:'studio@example.org',password});
  const accountToken=(await registration.next()).token;
  for(const type of ['presence','wait','guest']){
    assert.equal(await (await connect({type})).done,1008);
  }
  const avatar='data:image/webp;base64,UklGRiYAAABXRUJQVlA4TBkAAAAvv8AvAAdQnuK1uf8BIUHC//cmI/qf9r8/AA==';
  const upload=await connect({type:'avatar',token:accountToken,avatar});
  assert.equal((await upload.next()).avatar,avatar);
  const participant=await connect({...direct,accountToken});
  const ready=await participant.next();
  assert.deepEqual(ready.profile,{name:'louislucid',avatar:''});
  assert.deepEqual(ready.self,{name:'studio',avatar});
  assert.deepEqual(await privateHost.next(),{type:'joined',profile:ready.self});
  assert.equal(await (await connect(direct)).done,1008);
});
