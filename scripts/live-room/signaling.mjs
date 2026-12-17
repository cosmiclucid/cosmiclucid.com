import { createCMS } from './cms.mjs';
import { accounts } from './accounts.mjs';
import { WebSocketServer, WebSocket } from 'ws';
import { randomBytes, createHmac } from 'node:crypto';
import { username, verify } from './admin.mjs';


function iceServers() {
  const { LUCID_TURN_URL, LUCID_TURN_SECRET } = process.env;
  if (!LUCID_TURN_URL || !LUCID_TURN_SECRET) return [];
  const username = Math.floor(Date.now()/1000 + 7200) + ':lucid';
  return [{ urls:LUCID_TURN_URL, username, credential:createHmac('sha1',LUCID_TURN_SECRET).update(username).digest('base64') }];
}

// Group rooms are invite-only. Keep public requests in the private-call queue.
// Only the account service signs grants. Never expose the invitation key as the room name.
function signGrant(video,sub){
  const now=Math.floor(Date.now()/1000);
  const encode=value=>Buffer.from(JSON.stringify(value)).toString('base64url');
  const body=encode({alg:'HS256',typ:'JWT'})+'.'+encode({
    iss:process.env.LUCID_LK_KEY,sub,nbf:now-5,exp:now+120,video
  });
  return body+'.'+createHmac('sha256',process.env.LUCID_LK_SECRET).update(body).digest('base64url');
}
function grant(room,id){
  if(!room.sfu)return undefined;
  return signGrant({room:room.sfu,roomJoin:true,canSubscribe:true,canPublish:true,
    canPublishSources:['camera','microphone'],canPublishData:true},'member-'+id);
}
async function prepareTest(room){
  const token=signGrant({roomCreate:true},'callroom');
  const response=await fetch('http://127.0.0.1:7880/twirp/livekit.RoomService/CreateRoom',{
    method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
    body:JSON.stringify({name:room,max_participants:12,empty_timeout:60}),signal:AbortSignal.timeout(3500)
  });
  if(!response.ok)throw Error('Test room unavailable');
  const result=await response.json();
  if(Number(result.max_participants??result.maxParticipants)!==12)throw Error('Room capacity unavailable');
  return Array.from({length:10},(_,i)=>signGrant({room,roomJoin:true,canSubscribe:false,
    canPublish:true,canPublishSources:['camera'],canPublishData:false},'demo-'+(i+1)));
}
function closeMedia(room){
  const token=signGrant({roomCreate:true},'callroom');
  fetch('http://127.0.0.1:7880/twirp/livekit.RoomService/DeleteRoom',{
    method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
    body:JSON.stringify({room}),signal:AbortSignal.timeout(3000)
  }).then(r=>{if(!r.ok && r.status!==404)console.warn('Media cleanup failed',r.status)})
    .catch(()=>console.warn('Media cleanup unavailable'));
}
function joinGroup(room, ws, send) {
  const id = room.nextId++;
  ws.member = id;
  send(ws,{type:'ready',self:ws.identity,group:true,id,mediaToken:grant(room,id),iceServers:iceServers()});
  for(const [other, client] of room.members) {
    send(ws,{type:'peer',id:other,offer:false,profile:client.identity});
    send(client,{type:'peer',id,offer:true,profile:ws.identity});
  }
  room.members.set(id,ws);
}
export function attachCallRoom(server) {
  const users = accounts(undefined,undefined,()=>sessions.clear());
  const cms = createCMS(users.admin);
  const sockets = new WebSocketServer({noServer:true,maxPayload:65536});
  const rooms = new Map();
  const waiting = new Map();
  let nextGuest = 0;
  function updateQueue(){
    for(const room of rooms.values()){
      if(!room.members && !room.guest && room.host.readyState===WebSocket.OPEN)
        room.host.send(JSON.stringify({type:'queue',ids:[...waiting.keys()],pending:room.pending}));
    }
  }
  function cancelRequest(room){
    clearTimeout(room.timer);
    const guest=waiting.get(room.pending);
    if(guest?.readyState===WebSocket.OPEN)guest.send(JSON.stringify({type:'cancelled'}));
    room.pending=null;
  }
  const watchers = new Set();
  const sessions = new Map();
  let attempts = [], authBusy = false;
  function presence() {
    const message = JSON.stringify({type:'presence',online:[...rooms.values()].some(room=>!room.members)});
    for(const ws of watchers)if(ws.readyState===WebSocket.OPEN)ws.send(message);
  }
  const heartbeat=setInterval(()=>{
    for(const ws of sockets.clients){
      if(ws.alive===false){ws.terminate();continue;}
      ws.alive=false;ws.ping();
    }
  },20000);
  heartbeat.unref();
  function upgrade(req,socket,head) {
    if (req.url !== '/live-room/socket') return;
    let origin;
    try { origin = new URL(req.headers.origin); } catch { socket.destroy(); return; }
    if (!['https:','http:'].includes(origin.protocol) || origin.host !== req.headers.host) { socket.destroy(); return; }
    sockets.handleUpgrade(req,socket,head,ws=>sockets.emit('connection',ws));
  }
  server.on('upgrade',upgrade);
  sockets.on('connection',ws=>{
    let room, role, ticket;
    ws.on('pong',()=>{ws.alive=true;});
    const send = (target,data) => { if(target?.readyState===WebSocket.OPEN) target.send(JSON.stringify(data)); };
    const timeout=setTimeout(()=>ws.close(1008,'Admission expired'),10000);
    ws.on('error',()=>ws.terminate());
    ws.on('message',async raw=>{
      try {
        const msg=JSON.parse(raw);
        if(ticket){
          const current=rooms.values().next().value;
          if(!current || current.members || current.pending!==ticket || current.guest || current.host.readyState!==WebSocket.OPEN)return;
          if(msg.type==='decline'){cancelRequest(current);updateQueue();return;}
          if(msg.type!=='accept')return;
          clearTimeout(current.timer);
          current.pending=null;
          waiting.delete(ticket);ticket=null;
          room=current;role='guest';room.guest=ws;
          send(ws,{type:'admitted',profile:room.host.identity});
          send(room.host,{type:'joined',profile:ws.identity});
          return;
        }
        if (!room) {
          if(msg.type==='wait'){
            ws.identity=users.callProfile(msg.accountToken);
            if(waiting.size>=50)return ws.close(1013,'Queue full');
            clearTimeout(timeout);
            ticket=++nextGuest;
            waiting.set(ticket,ws);
            send(ws,{type:'ready',self:ws.identity,ticket,iceServers:iceServers()});
            updateQueue();
            return;
          }
          if(['forgot-password','reset-password','profile-password'].includes(msg.type)){
            send(ws,await users.request(msg));
            ws.close();
            return;
          }
          if (['google','signin','register','profile','logout','save','avatar'].includes(msg.type)) {
            if (['google','signin','register'].includes(msg.type)) {
              attempts=attempts.filter(t=>Date.now()-t<60000);
              if (attempts.length>=12) {
                send(ws,{error:true,code:'rateLimit'});
                ws.close();
                return;
              }
              attempts.push(Date.now());
            }
            send(ws,await users.request(msg));
            ws.close();
            return;
          }
          if(msg.type==='presence'){
            clearTimeout(timeout); watchers.add(ws);
            send(ws,{type:'presence',online:[...rooms.values()].some(room=>!room.members)});return;
          }
          if(msg.type==='login'||msg.type==='change-password'){
            attempts=attempts.filter(t=>Date.now()-t<60000);
            if(authBusy || attempts.length>=12){send(ws,{type:'error',message:'Bitte kurz warten und erneut versuchen.'});return;}
            authBusy=true;
            try {
              attempts.push(Date.now());
              const start=users.revision();
              const valid=msg.username===username && (msg.type==='change-password'
                ? (await users.updateAdmin(msg)).ok : await verify(msg.password) && start===users.revision());
              if(!valid){
                send(ws,{type:'error',message:'Anmeldedaten ungültig.'});return;
              }
              for(const [key,until] of sessions)if(until<Date.now())sessions.delete(key);
              const token=randomBytes(32).toString('base64url');
              sessions.set(token,Date.now()+8*3600000);
              send(ws,{type:'authenticated',token});ws.close();
            } finally {authBusy=false;}
            return;
          }
          if(typeof msg.key!=='string') return ws.close(1008,'Invitation required');
          role=msg.type;
          ws.identity=users.callProfile(role==='host'?msg.key:msg.accountToken);
          if(role==='host'){
            if((!users.admin(msg.key) && !(sessions.get(msg.key)>Date.now())) || rooms.size) return ws.close(1008,'Host unavailable');
            const key=randomBytes(32).toString('base64url');
            if(msg.group===true && process.env.LUCID_LK_KEY && process.env.LUCID_LK_SECRET && msg.sfu!==true)return ws.close(1008,'Reload required');
            room={key,host:ws,expires:Date.now()+3600000};
            if(msg.group===true){
              if(process.env.LUCID_LK_KEY && process.env.LUCID_LK_SECRET){
                room.sfu=randomBytes(18).toString('base64url');
              }
              ws.member=0;
              room.members=new Map([[0,ws]]);
              room.nextId=1;
            }
            rooms.set(key,room);presence();
            let demoTokens;
            if(msg.demo===true && room.sfu && users.admin(msg.key)){
              room.demo=true;
              demoTokens=await prepareTest(room.sfu);
              if(ws.readyState!==WebSocket.OPEN){closeMedia(room.sfu);return}
            }
            send(ws,{type:'ready',demoTokens,self:ws.identity,invite:key,group:!!room.members,id:0,mediaToken:grant(room,0),iceServers:iceServers()});updateQueue();
          }else{
            const candidate=rooms.get(msg.key);
            if(role!=='guest'||!candidate||candidate.guest||Date.now()>candidate.expires) return ws.close(1008,'Room unavailable or invitation expired');
            if(!!candidate.members !== (msg.group===true)) return ws.close(1008,'Wrong invite type');
            if(candidate.members){
              if(candidate.sfu && msg.sfu!==true)return ws.close(1008,'Reload required');
              if(candidate.members.size>=(candidate.demo?2:candidate.sfu?8:4))return ws.close(1008,'Room full');
              room=candidate;
              clearTimeout(timeout);
              joinGroup(room,ws,send);
              return;
            }
            room=candidate;cancelRequest(room);room.guest=ws;
            send(ws,{type:'ready',self:ws.identity,profile:room.host.identity,iceServers:iceServers()});
            send(room.host,{type:'joined',profile:ws.identity});
          }
          clearTimeout(timeout);
          return;
        }
        if(room.members){
          if(room.sfu)return;
          const target=room.members.get(msg.to);
          if(!target || target===ws || !room.members.has(ws.member))return;
          if(msg.type==='candidate' || (msg.type==='offer' && ws.member<msg.to) ||
             (msg.type==='answer' && ws.member>msg.to)){
            send(target,{type:msg.type,from:ws.member,data:msg.data});
          }
          return;
        }
        if(role==='host' && msg.type==='admit' && !room.guest){
          const guest=waiting.get(msg.data);
          if(!guest || guest.readyState!==WebSocket.OPEN)return;
          cancelRequest(room);
          room.pending=msg.data;
          room.timer=setTimeout(()=>{cancelRequest(room);updateQueue();},60000);
          send(guest,{type:'requested'});
          updateQueue();
          return;
        }
        const target=role==='host'?room.guest:room.host;
        if(msg.type==='candidate'||(msg.type==='offer' && role==='host')||(msg.type==='answer' && role==='guest')) send(target,{type:msg.type,data:msg.data});
      } catch {ws.close(1008,'Invalid message');}
    });
    ws.on('close',()=>{
      clearTimeout(timeout);
      watchers.delete(ws);
      if(ticket){
        waiting.delete(ticket);
        for(const current of rooms.values())if(current.pending===ticket)cancelRequest(current);
        updateQueue();
      }
      if(!room)return;
      if(room.members){
        room.members.delete(ws.member);
        if(role==='guest'){
          for(const client of room.members.values())send(client,{type:'left',id:ws.member});
          return;
        }
        for(const client of room.members.values())client.close(1000,'Call ended');
        room.members.clear();
        if(room.sfu)closeMedia(room.sfu);
      }
      cancelRequest(room);
      rooms.delete(room.key);presence();
      (role==='host'?room.guest:room.host)?.close(1000,'Call ended');
    });
  });
  server.once('close',()=>{cms.close();users.close();clearInterval(heartbeat);sockets.clients.forEach(ws=>ws.terminate());sockets.close();});
  return cms.handle;
}
export function liveRoomPlugin() {
  const install = server => {
    server.middlewares.use((req,res,next)=>{
      if (req.url === '/live-room') {res.writeHead(308,{Location:'/live-room/'});res.end();return;}
      if (req.url === '/live-room/') req.url = '/live-room/index.html';
      next();
    });
    if(server.httpServer) {
      const handle=attachCallRoom(server.httpServer);
      server.middlewares.use((req,res,next)=>req.url.startsWith('/live-room/cms/')?handle(req,res):next());
    }
  };
  return { name:'lucid-live-room',configureServer:install,configurePreviewServer:install };
}
