import {setupCall} from './tools.js?v=host2';
let cleanup,conference;
const el = id => document.getElementById(id);
const invite = new URLSearchParams(location.hash.slice(1)).get('invite');
const groupInvite=!!invite && new URLSearchParams(location.hash.slice(1)).get('group')==='1';
const peers=new Map();
let media, socket, generation = 0;
const say = text => { el('status').textContent = text; };

let hostSession = '';
function admission() {
  el('visitor').hidden = true;
  el('admission').hidden = false;

  el('intro').textContent = invite ? 'Deine Einladung ist bereit. Kamera und Mikrofon werden beim Beitreten aktiviert.' : 'Öffne deinen Raum und kopiere den persönlichen Link für deinen Gast.';
  el('group-option').hidden=!!invite;
  el('demo-option').hidden=!!invite || !hostSession;
  el('demo-mode').onchange=()=>{
    if(el('demo-mode').checked)el('group-mode').checked=true;
  };
  el('group-mode').onchange=()=>{
    if(!el('group-mode').checked)el('demo-mode').checked=false;
  };
  if(groupInvite)el('intro').textContent=t('Gruppenanruf · Bis zu 8 Personen sehen und hören dich. Alle im Anruf empfangen Chat und Dateien.');
  el('join').textContent = invite ? 'Mit Kamera und Mikrofon beitreten' : 'Raum mit Kamera und Mikrofon öffnen';
}
import {watchPresence} from './presence.js';
import {t} from './language.js?v=host2';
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
  const hostPage=location.hash==='#host';
  el('visitor').hidden=hostPage;
  if(hostPage){
    el('room-presence').hidden=true;
    document.querySelector('#lobby h2').textContent=t('Dein Raum');
  }
  el('intro').textContent='Hier treffen wir uns zu zweit. Mit deinem persönlichen Einladungslink kommst du direkt ins Gespräch.';
  if(location.hash==='#lobby'){
    el('admission').hidden=false;
    el('join').textContent=t('Vorschau starten');
    el('intro').textContent=t('Teste Kamera und Mikrofon. Nur du siehst die Vorschau.');
    return;
  }
  const token=sessionStorage.getItem('account-session');
  if(hostPage)el('intro').textContent=t(token?'Status wird geladen …':'Melde dich mit deinem Gastgeberkonto an.');
  if (!token) {
    if(socket) end('Gespräch beendet.');
    return;
  }
  const url=new URL('/live-room/socket',location.href);
  url.protocol=location.protocol==='https:'?'wss:':'ws:';
  const client=new WebSocket(url);
  const timer=setTimeout(()=>client.close(),10000);
  client.onclose=()=>{
    clearTimeout(timer);
    if(version===check && hostPage && !hostSession)el('intro').textContent=t('Raumzugang nicht verfügbar. Öffne deinen Raum erneut.');
  };
  client.onopen=()=>client.send(JSON.stringify({type:'profile',token}));
  client.onmessage=event=>{
    if(version!==check)return;
    if(JSON.parse(event.data).name==='louislucid'){
      clearTimeout(timer);
      hostSession=token;
      admission();
    }
  };
}
refreshAccess();
function syncHost(){
  if(location.hash!=='#host')return;
  if(socket && hostSession && hostSession===sessionStorage.getItem('account-session'))return;
  if(socket || media || el('join').disabled)end('');
  refreshAccess();
}
window.addEventListener('storage',event=>{if(event.key==='account-session')syncHost()});
if(parent!==window){
  parent.addEventListener('account-changed',syncHost);
  parent.addEventListener('lucid-host-request',syncHost);
  window.addEventListener('pagehide',()=>{
    parent.removeEventListener('account-changed',syncHost);
    parent.removeEventListener('lucid-host-request',syncHost);
  });
}
const localOnly = ['localhost','127.0.0.1','[::1]'].includes(location.hostname);
el('local-only').hidden = !localOnly;
el('send-invite').hidden = localOnly || !navigator.share;
el('send-invite').onclick = async () => {
  try {
    await navigator.share({title:'Meet Louis', text:t(el('group-mode').checked?'Gruppenanruf · bis zu 8 Personen':'Hier geht es zu unserem 1:1-Gespräch.'), url:el('link').value});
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
// Only change the layout when the waiting room has been left.
let hudTimer;
function renderIdentity(label,profile,fallback){
  label.textContent=profile ? '@'+profile.name : fallback;
  label.classList.toggle('owner',profile?.name==='louislucid');
  if(!profile)return;
  const badge=document.createElement(profile.avatar?'img':'b');
  if(profile.avatar){
    badge.src=profile.avatar;
    badge.alt='';
  }else{
    badge.textContent=profile.name[0].toUpperCase();
    badge.setAttribute('aria-hidden','true');
  }
  label.prepend(badge);
  if(profile.name==='louislucid'){
    const admin=document.createElement('small');
    admin.className='admin-badge';
    admin.textContent='Admin';
    label.append(admin);
  }
}
function reportCall(active){
  if(parent!==window)parent.postMessage({type:'lucid-call',active},location.origin);
}
function startMeeting(self){
  reportCall(true);
  const panel=el('session');
  panel.classList.add('meeting');
  renderIdentity(el('my-name'),self,t('Du'));
  const clock=new Intl.DateTimeFormat(undefined,{hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  let active,until=0;
  function update(){
    const time=clock.format(new Date());
    if(el('clock').textContent!==time)el('clock').textContent=time;
    let count=1, loudest=.035, speaker;
    for(const {pc,tile,member} of peers.values()){
      if(member){
        count++;
        const level=member.level();
        if(level>loudest){loudest=level;speaker=tile}
        continue;
      }
      if(pc.connectionState!=='connected')continue;
      count++;
      const audio=pc.getReceivers().find(r=>r.track?.kind==='audio');
      const level=audio?.getSynchronizationSources?.()[0]?.audioLevel ?? 0;
      if(level>loudest){loudest=level;speaker=tile}
    }
    if(el('count').value!==String(count))el('count').value=String(count);
    if(speaker)until=performance.now()+500;
    if(speaker || performance.now()>until){
      if(active!==speaker){
        active?.classList.remove('speaking');
        speaker?.classList.add('speaking');
        active=speaker;
      }
    }
  }
  clearInterval(hudTimer);
  update();
  hudTimer=setInterval(update,200);
}
function end(message) {
  reportCall(false);
  clearInterval(hudTimer);
  el('session').classList.remove('meeting');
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
  conference?.close();
  conference=undefined;
  cleanup?.();
  cleanup = null;
  for(const {pc} of peers.values())pc?.close();
  peers.clear();
  el('tiles').replaceChildren();
  el('group-mode').disabled=false;
  el('demo-mode').disabled=false;
  el('demo-mode').checked=false;
  media?.getTracks().forEach(track => track.stop());
  media = null;
  el('self').srcObject = null;
  el('session').hidden = el('share').hidden = true;
  el('back').hidden=false;
  el('link').value = '';
  el('waiting').hidden = el('lobby').hidden = el('join').disabled = false;
  say(message);
}

el('admission').onsubmit = async event => {
  event.preventDefault();
  if (el('join').disabled) return;
  if(location.hash==='#host' && (!hostSession || hostSession!==sessionStorage.getItem('account-session'))){
    syncHost();
    return;
  }
  const run = ++generation;
  const group=groupInvite || (!!hostSession && el('group-mode').checked);
  const demo=!!hostSession && group && el('demo-mode').checked;
  el('demo-mode').disabled=true;
  el('group-mode').disabled=true;
  el('join').disabled = true;
  say('Kamera und Mikrofon werden vorbereitet …');
  try {
    const stream = await navigator.mediaDevices.getUserMedia({video:group?{width:{ideal:640},height:{ideal:360},frameRate:{ideal:20,max:24}}:true,audio:{echoCancellation:true}});
    if (run !== generation) { stream.getTracks().forEach(track=>track.stop()); return; }
    media = stream;
    if (!invite && !hostSession) {
      try { monitorMic(stream); } catch { stopMeter?.(); }
    }
    el('self').srcObject = stream;
    el('self').play().catch(()=>{});
    if (previewOnly) {
      cleanup=setupCall(stream,say);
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
    const send = (type,data,to) => {if(ws.readyState===WebSocket.OPEN) ws.send(JSON.stringify({type,data,to}));};
    let iceServers,self;
    function connect(id,offer,profile){
      const pc=conference?null:new RTCPeerConnection({iceServers});
      const name=group?(id===0?'Louis':t('Gast')+' #'+id):t('Gegenüber');
      const tile=document.createElement('div');
      const video=document.createElement('video');
      video.autoplay=video.playsInline=true;
      const label=document.createElement('span');
      renderIdentity(label,profile,name);
      tile.append(video,label);
      el('tiles').append(tile);
      if(conference){
        const member=conference.add(id,video,()=>{
          if(!tile.isConnected || tile.querySelector('button'))return;
          const play=document.createElement('button');
          play.textContent=t('Ton aktivieren');
          play.onclick=()=>member.resume().then(()=>play.remove()).catch(()=>say(t('Ton aktivieren')));
          tile.append(play);
        });
        peers.set(id,{tile,name,member});
        cleanup.addMember(member.channel,name);
        el('waiting').hidden=true;
        say('Live verbunden.');
        return;
      }
      peers.set(id,{pc,tile,name});
      stream.getTracks().forEach(track=>pc.addTrack(track,stream));
      cleanup.attach(pc,offer,name);
      pc.onicecandidate=e=>{if(e.candidate)send('candidate',e.candidate,id);};
      pc.ontrack=e=>{
        video.srcObject=e.streams[0];
        video.play().catch(()=>{
          if(!tile.isConnected || !video.paused || tile.querySelector('button'))return;
          const play=document.createElement('button');
          play.textContent=t('Ton aktivieren');
          play.onclick=()=>video.play().then(()=>play.remove()).catch(()=>say(t('Ton aktivieren')));
          tile.append(play);
        });
      };
      pc.onconnectionstatechange=()=>{
        if(run!==generation || !peers.has(id))return;
        if(pc.connectionState==='connected'){el('waiting').hidden=true;say('Live verbunden.');}
        if(pc.connectionState==='failed'){
          if(!group)return end('Medienverbindung fehlgeschlagen. Bitte Netzwerk oder Relay prüfen.');
          label.append(' · Offline');
          cleanup.detach(name);
          pc.close();
        }
      };
      return pc;
    }
    async function offerTo(pc,id){
      await pc.setLocalDescription(await pc.createOffer());
      send('offer',pc.localDescription,id);
    }
    ws.onopen = ()=>ws.send(JSON.stringify({type:invite?'guest':hostSession?'host':'wait',key:invite || hostSession,group,demo,sfu:true,accountToken:sessionStorage.getItem("account-session")}));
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
          if(group && !msg.group)return end('Gruppenanrufe sind noch nicht verfügbar.');
          iceServers=msg.iceServers;
          if(group && msg.mediaToken){
            const {conference:create}=await import('./conference.js?v=demo1');
            if(run!==generation)return;
            conference=create(stream,()=>{if(run===generation)end('Verbindung zum Raum unterbrochen.')});
            await conference.start(msg.mediaToken);
            if(run!==generation)return;
          }
          cleanup=setupCall(stream,say,conference);
          self=msg.self;
          if(!group && !msg.invite && !msg.ticket)connect(0,false,msg.profile);
          el('chat').querySelector('p').textContent=t(group?'Chat für alle im Anruf · kein gespeicherter Verlauf':'Privater Chat · Verlauf endet mit dem Gespräch');
          el('back').hidden=true;el('session').hidden=false;el('lobby').hidden=true;
          for(const [id,label] of [['mic','Mikrofon'],['cam','Kamera']]){el(id).title=label;el(id).setAttribute('aria-pressed','true');}
          if(msg.invite){
            const link=new URL('/about/live',location.origin);
            link.hash=new URLSearchParams({invite:msg.invite,...(group?{group:'1'}:{})});
            el('link').value=link.href;el('share').hidden=false;
          }
          if(!msg.ticket)startMeeting(self);
          if(conference){
            conference.watchDemo((id,track)=>{
              if(run!==generation)return;
              const old=peers.get(id);
              old?.tile.remove();
              peers.delete(id);
              if(track){
                const tile=document.createElement('div'), label=document.createElement('span');
                label.textContent='Bot '+id.slice(5);
                const video=document.createElement('video');
                video.autoplay=video.playsInline=video.muted=true;
                tile.append(video,label);
                el('tiles').append(tile);
                peers.set(id,{tile,member:{level:()=>0}});
                track.attach(video);
              }
              el('waiting').hidden=peers.size!==0;
            });
            if(msg.demoTokens)conference.startDemo(msg.demoTokens).catch(()=>{
              if(run===generation)say('Video-Bots konnten nicht vollständig starten.');
            });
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
          if(group){
            el('waiting').textContent=t('Warte auf Gäste …');
            return say(msg.demoTokens?'Testcall · 10 Video-Bots · 10 min':msg.invite?t('Gruppenanruf · bis zu 8 Personen'):t('Gast')+' #'+msg.id);
          }
          el('waiting').textContent=t('Warte auf dein Gegenüber …');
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
          connect(0,false,msg.profile);
          stopMeter?.();
          el('session').classList.remove('previewing');
          startMeeting(self);
          el('standby').hidden=true;
          say('Verbindung zu Louis wird hergestellt …');
        }else if(group && msg.type==='peer'){
          const pc=connect(msg.id,msg.offer,msg.profile);
          if(pc && msg.offer)await offerTo(pc,msg.id);
        }else if(group && msg.type==='left'){
          const entry=peers.get(msg.id);
          if(!entry)return;
          peers.delete(msg.id);
          cleanup.detach(entry.name);
          entry.tile.remove();
          entry.pc?.close();
          el('waiting').hidden=peers.size!==0;
        }else if(msg.type==='joined'){
          el('queue').hidden=true;
          el('invite-menu').hidePopover?.();
          el('share').hidden=true;
          await offerTo(connect(0,true,msg.profile),0);
        }else{
          const id=group?msg.from:0;
          const pc=peers.get(id)?.pc;
          if(!pc)return;
          if(msg.type==='offer'){
            await pc.setRemoteDescription(msg.data);
            await pc.setLocalDescription(await pc.createAnswer());
            send('answer',pc.localDescription,id);
          }else if(msg.type==='answer')await pc.setRemoteDescription(msg.data);
          else if(msg.type==='candidate')await pc.addIceCandidate(msg.data);
        }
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
