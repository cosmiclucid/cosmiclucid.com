import {setupCall} from './tools.js';
let cleanup;
const el = id => document.getElementById(id);
const invite = new URLSearchParams(location.hash.slice(1)).get('invite');
let media, socket, peer, generation = 0;
const say = text => { el('status').textContent = text; };

let hostSession = '';
function admission() {
  el('visitor').hidden = true;
  el('admission').hidden = false;

  el('intro').textContent = invite ? 'Deine Einladung ist bereit. Kamera und Mikrofon werden beim Beitreten aktiviert.' : 'Öffne deinen Raum und kopiere den persönlichen Link für deinen Gast.';
  el('join').textContent = invite ? 'Mit Kamera und Mikrofon beitreten' : 'Raum mit Kamera und Mikrofon öffnen';
}
import {watchPresence} from './presence.js';
import {t} from './language.js';
el('back').onclick=()=>window.top.location.href='/about';
const previewOnly = new URLSearchParams(location.search).get('preview') === '1';
let presence=previewOnly ? false : null, requested=false;
function showAvailability(){
  el('availability').textContent=t(requested?'Louis ist bereit':presence===false?'Louis ist offline':presence?'Warte auf Louis …':'Status wird geladen …');
  el('book').hidden=requested || presence!==false;
  el('request').hidden=!requested;
}
if (previewOnly) el('room-presence').textContent=t('Louis ist offline');
const unsubscribe=previewOnly ? ()=>{} : watchPresence(online=>{
  presence=online;
  showAvailability();
  el('room-presence').textContent=online===null?'…':online?'● Online':'○ Offline';
  el('room-presence').dataset.online=String(online);
});
window.addEventListener('pagehide',unsubscribe);
let check=0;
function refreshAccess(){
  const version=++check;
  if (invite) return admission();
  hostSession='';
  el('admission').hidden=true;
  el('visitor').hidden=false;
  el('intro').textContent='Hier treffen wir uns zu zweit. Mit deinem persönlichen Einladungslink kommst du direkt ins Gespräch.';
  if(location.hash==='#lobby'){
    el('admission').hidden=false;
    el('join').textContent=t('Vorschau starten');
    el('intro').textContent=t('Teste Kamera und Mikrofon. Nur du siehst die Vorschau.');
    return;
  }
  const token=sessionStorage.getItem('account-session');
  if (!token) {
    if(socket) end('Gespräch beendet.');
    return;
  }
  const url=new URL('/live-room/socket',location.href);
  url.protocol=location.protocol==='https:'?'wss:':'ws:';
  const client=new WebSocket(url);
  client.onopen=()=>client.send(JSON.stringify({type:'profile',token}));
  client.onmessage=event=>{
    if(version!==check)return;
    if(JSON.parse(event.data).name==='louislucid'){
      hostSession=token;
      admission();
    }
  };
}
refreshAccess();
window.addEventListener('storage',event=>{if(event.key==='account-session')refreshAccess()});
const localOnly = ['localhost','127.0.0.1','[::1]'].includes(location.hostname);
el('local-only').hidden = !localOnly;
el('send-invite').hidden = localOnly || !navigator.share;
el('send-invite').onclick = async () => {
  try {
    await navigator.share({title:'Meet Louis', text:t('Hier geht es zu unserem 1:1-Gespräch.'), url:el('link').value});
  } catch (error) {
    if (error.name !== 'AbortError') say('Bitte kopiere den Gastlink und verschicke ihn direkt.');
  }
};
let stopMeter;
function monitorMic(stream) {
  if (!window.AudioContext) return;
  const context = new AudioContext();
  const analyser = context.createAnalyser();
  analyser.fftSize = 1024;
  const source = context.createMediaStreamSource(stream);
  source.connect(analyser);
  const samples = new Float32Array(analyser.fftSize);
  const meter = el('level');
  el('mic-check').hidden = false;
  const timer = setInterval(() => {
    analyser.getFloatTimeDomainData(samples);
    let power = 0;
    for (const sample of samples) power += sample * sample;
    meter.value = stream.getAudioTracks()[0]?.enabled
      ? Math.min(1, Math.sqrt(power / samples.length) * 6) : 0;
  }, 80);
  stopMeter = () => {
    clearInterval(timer);
    source.disconnect();
    context.close();
    el('mic-check').hidden = true;
    meter.value = 0;
    stopMeter = null;
  };
  context.resume().catch(() => stopMeter?.());
}
function end(message) {
  stopMeter?.();
  el('invite-menu').hidePopover?.();
  el('copy-status').textContent='';
  generation++;
  requested=false;
  el('session').classList.remove('previewing');
  el('queue').hidden=el('standby').hidden=true;
  el('queue').replaceChildren();
  const active = socket;
  socket = null;
  active?.close();
  cleanup?.();
  cleanup = null;
  peer?.close();
  peer = null;
  media?.getTracks().forEach(track => track.stop());
  media = null;
  el('self').srcObject = el('remote').srcObject = null;
  el('session').hidden = el('share').hidden = true;
  el('back').hidden=false;
  el('link').value = '';
  el('waiting').hidden = el('lobby').hidden = el('join').disabled = false;
  say(message);
}

el('admission').onsubmit = async event => {
  event.preventDefault();
  if (el('join').disabled) return;
  const run = ++generation;
  el('join').disabled = true;
  say('Kamera und Mikrofon werden vorbereitet …');
  try {
    const stream = await navigator.mediaDevices.getUserMedia({video:true,audio:{echoCancellation:true}});
    if (run !== generation) { stream.getTracks().forEach(track=>track.stop()); return; }
    media = stream;
    if (!invite && !hostSession) {
      try { monitorMic(stream); } catch { stopMeter?.(); }
    }
    el('self').srcObject = stream;
    if (previewOnly) {
      // Provide track senders for background selection without negotiating a call.
      peer = new RTCPeerConnection({iceServers:[]});
      stream.getTracks().forEach(track=>peer.addTrack(track,stream));
      cleanup=setupCall(peer,stream,false,say);
      el('session').classList.add('previewing');
      el('back').hidden=el('lobby').hidden=true;
      el('standby').hidden=el('session').hidden=false;
      el('ticket').textContent=t('Nur du siehst deine Vorschau.');
      for(const id of ['mic','cam']) el(id).setAttribute('aria-pressed','true');
      showAvailability();
      say('');
      return;
    }
    const url = new URL('/live-room/socket', location.href);
    url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(url);
    socket = ws;
    const timeout = setTimeout(()=>{if(run===generation) end('Der Raum antwortet nicht. Bitte erneut versuchen.');},12000);
    const send = (type,data) => {if(ws.readyState===WebSocket.OPEN) ws.send(JSON.stringify({type,data}));};
    ws.onopen = ()=>ws.send(JSON.stringify({type:invite?'guest':hostSession?'host':'wait',key:invite || hostSession}));
    ws.onclose = e => {
      clearTimeout(timeout);
      if(run===generation) end(e.code===1000 ? 'Gespräch beendet.' : e.code===1008 ? 'Zugang ungültig, Raum belegt oder Einladung abgelaufen.' : 'Verbindung zum Raum unterbrochen.');
    };
    // Process signaling in order, including ICE candidates received during SDP setup.
    let pending = Promise.resolve();
    ws.onmessage = event => {
      pending = pending.then(async()=>{
        if(run!==generation)return;
        const msg=JSON.parse(event.data);
        if(msg.type==='ready'){
          clearTimeout(timeout);
          const pc = new RTCPeerConnection({iceServers:msg.iceServers});
          peer=pc;
          stream.getTracks().forEach(track=>pc.addTrack(track,stream));
          cleanup=setupCall(pc,stream,!!msg.invite,say);
          pc.onicecandidate=e=>{if(e.candidate)send('candidate',e.candidate);};
          pc.ontrack=e=>{el('remote').srcObject=e.streams[0];};
          pc.onconnectionstatechange=()=>{
            if(run!==generation)return;
            if(pc.connectionState==='connected'){el('waiting').hidden=true;say('Live verbunden.');}
            if(pc.connectionState==='failed')end('Medienverbindung fehlgeschlagen. Bitte Netzwerk oder Relay prüfen.');
          };
          el('back').hidden=true;el('session').hidden=false;el('lobby').hidden=true;
          for(const [id,label] of [['mic','Mikrofon'],['cam','Kamera']]){el(id).title=label;el(id).setAttribute('aria-pressed','true');}
          if(msg.invite){
            const link=new URL('/about/live',location.origin);
            link.hash=new URLSearchParams({invite:msg.invite});
            el('link').value=link.href;el('share').hidden=false;
          }
          if(msg.ticket){
            el('session').classList.add('previewing');
            el('standby').hidden=false;
            el('ticket').textContent=t('Gast')+' #'+msg.ticket+' · '+t('Nur du siehst deine Vorschau.');
            el('accept').onclick=()=>send('accept');
            el('decline').onclick=()=>send('decline');
            showAvailability();
            say('');
            return;
          }
          say(msg.invite?'Raum geöffnet. Sende den Gastlink an dein Gegenüber.':'Verbindung zu Louis wird hergestellt …');
        }else if(msg.type==='queue'){
          const list=el('queue');
          list.hidden=!msg.ids.length;
          list.replaceChildren(...msg.ids.map(id=>{
            const button=document.createElement('button');
            button.textContent=t('Gast')+' #'+id+' · '+(msg.pending===id?'…':t('Einlassen'));
            button.disabled=msg.pending===id;
            button.onclick=()=>send('admit',id);
            return button;
          }));
        }else if(msg.type==='requested'||msg.type==='cancelled'){
          requested=msg.type==='requested';
          showAvailability();
        }else if(msg.type==='admitted'){
          stopMeter?.();
          el('session').classList.remove('previewing');
          el('standby').hidden=true;
          say('Verbindung zu Louis wird hergestellt …');
        }else if(msg.type==='joined'){
          el('queue').hidden=true;
          el('invite-menu').hidePopover?.();
          el('share').hidden=true;
          const pc=peer, offer=await pc.createOffer();send('offer',offer);await pc.setLocalDescription(offer);
        }else if(msg.type==='offer'){
          const pc=peer;await pc.setRemoteDescription(msg.data);
          const answer=await pc.createAnswer();send('answer',answer);await pc.setLocalDescription(answer);
        }else if(msg.type==='answer')await peer.setRemoteDescription(msg.data);
        else if(msg.type==='candidate')await peer.addIceCandidate(msg.data);
      }).catch(()=>{if(run===generation)end('Verbindungsaufbau fehlgeschlagen. Bitte erneut beitreten.');});
    };
  } catch { if(run===generation)end('Kamera und Mikrofon konnten nicht gestartet werden. Prüfe Geräte, Browserfreigabe und HTTPS.'); }
};
for(const [id,kind,label] of [['mic','audio','Mikrofon'],['cam','video','Kamera']]){
  el(id).onclick=()=>{
    const track=media?.getTracks().find(track=>track.kind===kind);
    if(!track)return;
    track.enabled=!track.enabled;
    el(id).title=label;
    el(id).setAttribute('aria-pressed',String(track.enabled));
  };
}
el('copy').onclick=async()=>{
  try{await navigator.clipboard.writeText(el('link').value);el('copy-status').textContent='Gastlink kopiert.';}
  catch{el('link').select();el('copy-status').textContent='Bitte den markierten Gastlink kopieren.';}
};
el('leave').onclick=()=>{
  const waiting=el('session').classList.contains('previewing');
  end('Du hast den Raum verlassen.');
  if(waiting)window.top.location.href='/about/live';
};

window.addEventListener('pagehide',()=>end('Gespräch beendet.'));

function positionInvite() {
  const menu = el('invite-menu');
  if (!menu.matches(':popover-open')) return;
  const anchor = el('invite-button').getBoundingClientRect();
  menu.style.right = Math.max(8, innerWidth - anchor.right) + 'px';
  menu.style.top = Math.max(8, Math.min(anchor.bottom + 8, innerHeight - menu.offsetHeight - 8)) + 'px';
}
el('invite-menu').addEventListener('toggle', positionInvite);
window.addEventListener('resize', positionInvite);
window.addEventListener('scroll', positionInvite, {passive:true});
