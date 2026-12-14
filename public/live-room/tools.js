import {t} from './language.js';
const el = id => document.getElementById(id);
const limit = 5 * 1024 * 1024;

export function setupCall(pc, media, host, say) {
  const panel = el('session');
  const chat = el('chat');
  const log = el('messages');
  const urls = [];
  let active = true;
  let channel;
  let incoming;
  function enable(enabled) {
    for (const control of el('compose').elements) control.disabled = !enabled;
    el('attachment').disabled = !enabled;
    el('message').placeholder = enabled ? 'Nachricht schreiben' : 'Warte auf Verbindung …';
  }
  enable(false);
  function append(mine, text, file) {
    const row = document.createElement('p');
    row.textContent = t(mine ? 'Du' : 'Gegenüber')+' · ';
    if (file) {
      const link = document.createElement('a');
      link.href = URL.createObjectURL(file);
      urls.push(link.href);
      link.download = text;
      link.textContent = text;
      row.append(link);
    } else row.append(text);
    log.append(row);
    log.scrollTop = log.scrollHeight;
    if (!mine && chat.hidden) el('chat-toggle').dataset.unread = 'true';
  }
  function bind(dc) {
    channel = dc;
    dc.binaryType = 'arraybuffer';
    dc.onopen = () => enable(true);
    dc.onclose = () => { if (active) enable(false); };
    dc.onmessage = ({data}) => {
      if (!active) return;
      if (typeof data === 'string') {
        let msg;
        try { msg = JSON.parse(data); } catch { return; }
        if (typeof msg?.text === 'string') append(false, msg.text.slice(0,2000));
        else if (typeof msg?.name === 'string' && Number.isInteger(msg.size) && msg.size > 0 && msg.size <= limit)
          incoming = {name:msg.name.slice(0,255), left:msg.size, chunks:[]};
      } else if (incoming && data.byteLength) {
        incoming.left -= data.byteLength;
        if (incoming.left >= 0) incoming.chunks.push(data);
        if (!incoming.left) append(false,incoming.name,new Blob(incoming.chunks));
        if (incoming.left <= 0) incoming = null;
      }
    };
  }
  if (host) bind(pc.createDataChannel('chat'));
  else pc.ondatachannel = event => bind(event.channel);
  el('chat-toggle').onclick = () => {
    chat.hidden = !chat.hidden;
    delete el('chat-toggle').dataset.unread;
    el('chat-toggle').setAttribute('aria-expanded',String(!chat.hidden));
    if (!chat.hidden) { chat.scrollIntoView({block:'nearest'}); el('message').focus(); }
  };
  el('compose').onsubmit = event => {
    event.preventDefault();
    const text = el('message').value.trim();
    if (!text || channel?.readyState !== 'open') return;
    channel.send(JSON.stringify({text}));
    append(true,text);
    el('message').value = '';
  };
  el('attachment').onchange = async event => {
    const input = event.target;
    const file = input.files[0];
    input.value = '';
    if (!file) return;
    if (!file.size || file.size > limit) return say('Bitte eine Datei zwischen 1 Byte und 5 MB wählen.');
    input.disabled = true;
    try {
      const bytes = await file.arrayBuffer();
      if (!active) return;
      channel.send(JSON.stringify({name:file.name,size:file.size}));
      for (let i=0; i<bytes.byteLength; i+=16384) {
        while (active && channel.readyState==='open' && channel.bufferedAmount>262144)
          await new Promise(resolve=>setTimeout(resolve,35));
        if (!active) return;
        channel.send(bytes.slice(i,i+16384));
      }
      append(true,file.name,file);
    } catch { if (active) say('Datei konnte nicht gesendet werden.'); }
    finally { if (active) input.disabled = channel.readyState !== 'open'; }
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
  const disposeCamera = cameraEffects(pc,media,say);
  return () => {
    active = false;
    disposeCamera();
    channel?.close();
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
}

function cameraEffects(pc,media,say) {
  const select = el('effect');
  const original = media.getVideoTracks()[0];
  const sender = pc.getSenders().find(s => s.track === original);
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
