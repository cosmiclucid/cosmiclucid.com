// Static hosts can provide a private device preview without a signaling service.
export const liveRoomEnabled = import.meta.env.VITE_LIVE_ROOM_ENABLED === 'true'
  || ['localhost','127.0.0.1','[::1]'].includes(location.hostname);

export function watchPresence(listener) {
  if (!liveRoomEnabled) { listener(false); return () => {}; }
  let socket, retry, closed=false;
  function connect(){
    const url=new URL('/live-room/socket',location.href);
    url.protocol=location.protocol==='https:'?'wss:':'ws:';
    socket=new WebSocket(url);
    socket.onopen=()=>socket.send(JSON.stringify({type:'presence'}));
    socket.onmessage=e=>{const m=JSON.parse(e.data);if(m.type==='presence')listener(m.online);};
    socket.onclose=()=>{listener(null);if(!closed)retry=setTimeout(connect,4000);};
  }
  connect();
  return ()=>{closed=true;clearTimeout(retry);socket.close();};
}
