import {t} from './language.js?v=conference1';
const el = id => document.getElementById(id);
const limit = 5 * 1024 * 1024;

export function setupCall(media, say, conference) {
  const panel = el('session');
  const chat = el('chat');
  const log = el('messages');
  const urls = [];
  let active = true;
  const channels = new Map();
  const senders = new Map();
  let outgoing = media.getVideoTracks()[0];
  let uploading = false;
  function refresh(){
    enable(channels.size>0 && channels.size===senders.size &&
      [...channels.values()].every(dc=>dc.readyState==='open'));
    el('members').textContent=[...senders.keys()].join(' · ');
  }
  function detach(name){
    senders.delete(name);
    const channel=channels.get(name);
    channels.delete(name);
    channel?.close();
    refresh();
  }
  function attach(connection, initiator, name){
    const sender=connection.getSenders().find(s=>s.track?.kind==='video');
    senders.set(name,sender);
    if(sender.track!==outgoing)sender.replaceTrack(outgoing).catch(()=>say('Kameraeffekt nicht verfügbar.'));
    if(initiator)bind(connection.createDataChannel('chat'),name);
    else connection.ondatachannel=event=>bind(event.channel,name);
    refresh();
  }
  function enable(enabled) {
    for (const control of el('compose').elements) control.disabled = !enabled;
    el('attachment').disabled = uploading || !enabled;
    el('message').placeholder = enabled ? 'Nachricht schreiben' : 'Warte auf Verbindung …';
  }
  enable(false);
  function append(mine, text, file, name) {
    const row = document.createElement('p');
    row.textContent = (mine ? t('Du') : name)+' · ';
    if (file) {
      const link = document.createElement('a');
      link.href = URL.createObjectURL(file);
      urls.push(link.href);
      link.download = text;
      link.textContent = text;
      row.append(link);
    } else row.append(text);
    log.append(row);
    while(log.childElementCount>150 || log.querySelectorAll('a').length>6){
      const first=log.firstElementChild;
      if(first.querySelector('a'))URL.revokeObjectURL(urls.shift());
      first.remove();
    }
    log.scrollTop = log.scrollHeight;
    if (!mine && chat.hidden) el('chat-toggle').dataset.unread = 'true';
  }
  function bind(dc,name) {
    if(!active || !senders.has(name) || channels.has(name) || dc.label!=='chat')return dc.close();
    channels.set(name,dc);
    let incoming;
    dc.binaryType = 'arraybuffer';
    dc.onopen = () => { if(active)refresh(); };
    dc.onclose = () => { if (active) refresh(); };
    dc.onmessage = ({data}) => {
      if (!active || channels.get(name)!==dc) return;
      if (typeof data === 'string') {
        let msg;
        try { msg = JSON.parse(data); } catch { return; }
        if (typeof msg?.text === 'string') append(false, msg.text.slice(0,2000),null,name);
        else if (typeof msg?.name === 'string' && msg.name.length && Number.isInteger(msg.size) && msg.size > 0 && msg.size <= limit)
          incoming = {name:msg.name.slice(0,255), left:msg.size, chunks:[]};
      } else if (incoming && data.byteLength && data.byteLength<=16384 && incoming.chunks.length<427) {
        incoming.left -= data.byteLength;
        if (incoming.left >= 0) incoming.chunks.push(data);
        if (!incoming.left) append(false,incoming.name,new Blob(incoming.chunks),name);
        if (incoming.left <= 0) incoming = null;
      }
    };
  }
  el('chat-toggle').onclick = () => {
    chat.hidden = !chat.hidden;
    delete el('chat-toggle').dataset.unread;
    el('chat-toggle').setAttribute('aria-expanded',String(!chat.hidden));
    if (!chat.hidden) { chat.scrollIntoView({block:'nearest'}); el('message').focus(); }
  };
  el('compose').onsubmit = async event => {
    event.preventDefault();
    const text = el('message').value.trim();
    if (!text || el('message').disabled) return;
    try {
      await Promise.all([...channels.values()].map(channel=>channel.send(JSON.stringify({text}))));
    } catch {
      refresh();
      return say(t('Nachricht nicht an alle gesendet.'));
    }
    append(true,text);
    el('message').value = '';
  };
  el('attachment').onchange = async event => {
    const input = event.target;
    const file = input.files[0];
    input.value = '';
    if (!file) return;
    if (!file.size || file.size > limit) return say('Bitte eine Datei zwischen 1 Byte und 5 MB wählen.');
    if(uploading || input.disabled)return;
    const recipients=[...channels.values()];
    uploading=input.disabled=true;
    try {
      const bytes = await file.arrayBuffer();
      if (!active) return;
      await Promise.all(recipients.map(channel=>channel.send(JSON.stringify({name:file.name,size:file.size}))));
      for (let i=0; i<bytes.byteLength; i+=12288) {
        while (active && recipients.some(channel=>channel.readyState==='open' && channel.bufferedAmount>262144))
          await new Promise(resolve=>setTimeout(resolve,35));
        if (!active) return;
        const chunk=bytes.slice(i,i+12288);
        await Promise.all(recipients.map(channel=>channel.send(chunk)));
      }
      append(true,file.name,file);
    } catch { if (active) say('Datei konnte nicht gesendet werden.'); }
    finally { uploading=false; if (active) refresh(); }
  };
  function fullscreenLabel() {
    const expanded = Boolean(document.fullscreenElement || panel.classList.contains('expanded'));
    const button = el('full');
    button.title = expanded ? 'Verkleinern' : 'Vollbild';
    button.setAttribute('aria-label', button.title);
    button.setAttribute('aria-pressed', String(expanded));
  }
  document.addEventListener('fullscreenchange',fullscreenLabel);
  el('full').onclick = async () => {
    if (document.fullscreenElement) return document.exitFullscreen();
    if (panel.classList.contains('expanded')) panel.classList.remove('expanded');
    else try { await panel.requestFullscreen(); } catch { panel.classList.add('expanded'); }
    fullscreenLabel();
  };
  const cameraSender = {replaceTrack(track){
    outgoing=track;
    if(conference)return conference.replace(track);
    return Promise.all([...senders.values()].map(sender=>sender.replaceTrack(track)));
  }};
  let disposeCamera=cameraEffects(cameraSender,media,say);
  const source=el('camera-source');
  const effect=el('effect');
  async function devices(){
    const list=await navigator.mediaDevices.enumerateDevices();
    if(!active)return;
    const cameras=list.filter(d=>d.kind==='videoinput' && d.deviceId);
    source.replaceChildren(...cameras.map((d,i)=>new Option(t('Kamera')+' · '+(d.label||i+1),d.deviceId)));
    source.value=media.getVideoTracks()[0].getSettings().deviceId;
    source.hidden=!cameras.length;
  }
  const refreshDevices=()=>devices().catch(()=>{});
  refreshDevices();
  navigator.mediaDevices.addEventListener?.('devicechange',refreshDevices);
  source.onchange=async()=>{
    const old=media.getVideoTracks()[0];
    const previous=outgoing;
    if(effect.disabled){source.value=old.getSettings().deviceId;return;}
    source.disabled=effect.disabled=true;
    let next;
    try{
      const {width,height,frameRate}=old.getSettings();
      const stream=await navigator.mediaDevices.getUserMedia({video:{deviceId:{exact:source.value},width,height,frameRate}});
      next=stream.getVideoTracks()[0];
      if(!active){next.stop();return;}
      next.enabled=old.enabled;
      await cameraSender.replaceTrack(next);
      if(!active){next.stop();return;}
      disposeCamera();
      media.removeTrack(old);
      media.addTrack(next);
      old.stop();
      disposeCamera=cameraEffects(cameraSender,media,say);
      el('self').srcObject=media;
      el('self').play().catch(()=>{});
      say('');
    }catch{
      next?.stop();
      if(active){
        await cameraSender.replaceTrack(previous).catch(()=>{});
        source.value=old.getSettings().deviceId;
        say('Kamerawechsel fehlgeschlagen.');
      }
    }finally{if(active)source.disabled=effect.disabled=false;}
  };
  const close = () => {
    active = false;
    navigator.mediaDevices.removeEventListener?.('devicechange',refreshDevices);
    source.onchange=null;
    source.hidden=true;
    source.disabled=false;
    disposeCamera();
    for(const channel of channels.values())channel.close();
    channels.clear();
    senders.clear();
    el('members').textContent='';
    urls.forEach(url=>URL.revokeObjectURL(url));
    log.replaceChildren();
    chat.hidden = true;
    el('message').value = '';
    delete el('chat-toggle').dataset.unread;
    el('chat-toggle').setAttribute('aria-expanded','false');
    document.removeEventListener('fullscreenchange',fullscreenLabel);
    if (document.fullscreenElement) document.exitFullscreen().then(fullscreenLabel);
    panel.classList.remove('expanded');
    fullscreenLabel();
  };
  function addMember(channel,name){
    senders.set(name,null);
    bind(channel,name);
    refresh();
  }
  return Object.assign(close,{attach,detach,addMember});
}

function cameraEffects(sender,media,say) {
  const select = el('effect');
  const original = media.getVideoTracks()[0];

  const input = document.createElement('video');
  input.muted = input.playsInline = true;
  const backgrounds = {space:'./lucidverse.jpg', beach:'./beach.png'};
  let backdrop;
  const output = document.createElement('canvas');
  const mask = document.createElement('canvas');
  const ctx = output.getContext('2d');
  let model, processed, timer, closed = false;
  function render() {
    if (closed) return;
    const {width:w,height:h} = output;
    if (!original.enabled) {
      ctx.clearRect(0,0,w,h);
      return;
    }
    model.segmentForVideo(input,performance.now(),result => {
      const layer = result.confidenceMasks[0];
      const pixels = layer.getAsFloat32Array();
      mask.width = layer.width;
      mask.height = layer.height;
      const mc = mask.getContext('2d');
      const alpha = mc.createImageData(mask.width,mask.height);
      for (let i=0;i<pixels.length;i++) alpha.data[i*4+3]=(pixels[i]-.24)*490;
      mc.putImageData(alpha,0,0);
      ctx.clearRect(0,0,w,h);
      ctx.drawImage(input,0,0,w,h);
      ctx.save();
      ctx.globalCompositeOperation='destination-in';
      ctx.drawImage(mask,0,0,w,h);
      ctx.globalCompositeOperation='destination-over';
      if (backdrop) {
        const scale = Math.max(w/backdrop.width,h/backdrop.height);
        const width = backdrop.width*scale, height = backdrop.height*scale;
        ctx.drawImage(backdrop,(w-width)/2,(h-height)/2,width,height);
      }
      else {
        ctx.filter='blur(18px)';
        ctx.drawImage(input,-36,-36,w+72,h+72);
      }
      ctx.restore();
    });
  }
  function stop() {
    clearInterval(timer);
    processed?.stop();
    backdrop = null;
    input.srcObject = null;
    model?.close();
    model = null;
  }
  select.onchange = async () => {
    select.disabled = true;
    try {
      if (select.value==='normal') {
        await sender.replaceTrack(original);
        el('self').srcObject = media;
        stop();
        return;
      }
      const src = backgrounds[select.value];
      if (src) {
        const image = new Image();
        image.src = src;
        await image.decode();
        backdrop = image;
      } else backdrop = null;
      if (model || closed) return;
      say('Hintergrund wird vorbereitet …');
      const {FilesetResolver,ImageSegmenter} = await import('./vision_bundle.mjs');
      const files = await FilesetResolver.forVisionTasks('/live-room');
      if (closed) return;
      model = await ImageSegmenter.createFromOptions(files,{
        baseOptions:{modelAssetPath:'/live-room/person.tflite'},runningMode:'VIDEO',outputConfidenceMasks:true
      });
      if (closed) return stop();
      input.srcObject = new MediaStream([original]);
      await input.play();
      if (closed) return;
      output.width = Math.min(input.videoWidth,960);
      output.height = Math.round(output.width*input.videoHeight/input.videoWidth);
      render();
      const stream = output.captureStream(24);
      processed = stream.getVideoTracks()[0];
      await sender.replaceTrack(processed);
      if (closed) return;
      el('self').srcObject = stream;
      timer = setInterval(render,50);
      say('Hintergrund aktiv.');
    } catch {
      if (!closed) {
        await sender.replaceTrack(original).catch(()=>{});
        stop();
        el('self').srcObject = media;
        select.value = 'normal';
        say('Effekt nicht verfügbar. Originalkamera aktiv.');
      }
    } finally { if (!closed) select.disabled = false; }
  };
  return () => { closed=true; stop(); select.disabled=false; select.value='normal'; };
}
