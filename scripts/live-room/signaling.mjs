import { accounts } from './accounts.mjs';
import { WebSocketServer, WebSocket } from 'ws';
import { randomBytes, createHmac } from 'node:crypto';
import { username, verify, changePassword } from './admin.mjs';


function iceServers() {
  const { LUCID_TURN_URL, LUCID_TURN_SECRET } = process.env;
  if (!LUCID_TURN_URL || !LUCID_TURN_SECRET) return [];
  const username = Math.floor(Date.now()/1000 + 7200) + ':lucid';
  return [{ urls:LUCID_TURN_URL, username, credential:createHmac('sha1',LUCID_TURN_SECRET).update(username).digest('base64') }];
}

// One host and one invited guest, following the BEVOR signaling sequence.
export function attachCallRoom(server) {
  const users = accounts();
  const sockets = new WebSocketServer({noServer:true,maxPayload:65536});
  const rooms = new Map();
  const waiting = new Map();
  let nextGuest = 0;
  function updateQueue(){
    for(const room of rooms.values()){
      if(!room.guest && room.host.readyState===WebSocket.OPEN)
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
    const message = JSON.stringify({type:'presence',online:rooms.size>0});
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
          if(!current || current.pending!==ticket || current.guest || current.host.readyState!==WebSocket.OPEN)return;
          if(msg.type==='decline'){cancelRequest(current);updateQueue();return;}
          if(msg.type!=='accept')return;
          clearTimeout(current.timer);
          current.pending=null;
          waiting.delete(ticket);ticket=null;
          room=current;role='guest';room.guest=ws;
          send(ws,{type:'admitted'});
          send(room.host,{type:'joined'});
          return;
        }
        if (!room) {
          if(msg.type==='wait'){
            if(waiting.size>=50)return ws.close(1013,'Queue full');
            clearTimeout(timeout);
            ticket=++nextGuest;
            waiting.set(ticket,ws);
            send(ws,{type:'ready',ticket,iceServers:iceServers()});
            updateQueue();
            return;
          }
          if (['signin','register','profile','logout','save'].includes(msg.type)) {
            if (['signin','register'].includes(msg.type)) {
              attempts=attempts.filter(t=>Date.now()-t<60000);
              if (attempts.length>=12) return send(ws,{error:true});
              attempts.push(Date.now());
            }
            send(ws,await users.request(msg));
            ws.close();
            return;
          }
          if(msg.type==='presence'){
            clearTimeout(timeout); watchers.add(ws);
            send(ws,{type:'presence',online:rooms.size>0});return;
          }
          if(msg.type==='login'||msg.type==='change-password'){
            attempts=attempts.filter(t=>Date.now()-t<60000);
            if(authBusy || attempts.length>=12){send(ws,{type:'error',message:'Bitte kurz warten und erneut versuchen.'});return;}
            authBusy=true;
            try {
              attempts.push(Date.now());
              if(msg.username!==username || !await verify(msg.password)){
                send(ws,{type:'error',message:'Anmeldedaten ungültig.'});return;
              }
              if(msg.type==='change-password'){
                if(typeof msg.next!=='string'||msg.next.length<12||msg.next.length>256){send(ws,{type:'error',message:'Bitte 12 bis 256 Zeichen verwenden.'});return;}
                await changePassword(msg.next); sessions.clear(); users.clear();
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
          if(role==='host'){
            if((!users.admin(msg.key) && !(sessions.get(msg.key)>Date.now())) || rooms.size) return ws.close(1008,'Host unavailable');
            const key=randomBytes(32).toString('base64url');
            room={key,host:ws,expires:Date.now()+3600000};
            rooms.set(key,room);presence();
            send(ws,{type:'ready',invite:key,iceServers:iceServers()});updateQueue();
          }else{
            const candidate=rooms.get(msg.key);
            if(role!=='guest'||!candidate||candidate.guest||Date.now()>candidate.expires) return ws.close(1008,'Room unavailable or invitation expired');
            room=candidate;cancelRequest(room);room.guest=ws;
            send(ws,{type:'ready',iceServers:iceServers()});
            send(room.host,{type:'joined'});
          }
          clearTimeout(timeout);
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
      cancelRequest(room);
      rooms.delete(room.key);presence();
      (role==='host'?room.guest:room.host)?.close(1000,'Call ended');
    });
  });
  server.once('close',()=>{users.close();clearInterval(heartbeat);sockets.clients.forEach(ws=>ws.terminate());sockets.close();});
}
export function liveRoomPlugin() {
  const install = server => {
    server.middlewares.use((req,res,next)=>{
      if (req.url === '/live-room') {res.writeHead(308,{Location:'/live-room/'});res.end();return;}
      if (req.url === '/live-room/') req.url = '/live-room/index.html';
      next();
    });
    if(server.httpServer) attachCallRoom(server.httpServer);
  };
  return { name:'lucid-live-room',configureServer:install,configurePreviewServer:install };
}
