import {connectVoiceRoom} from '../../audio/voiceRoom.js';
import {playPcmStream, prepareWorklet} from './stream-playback.js';
import {approvedVoiceAdapter} from './voice.js';
// Keep lucid.js, voice.js, stream-playback.js and pcm-worklet.js together in the website assets.
export class Lucid extends EventTarget {
 constructor({base='https://api.louislucid.com',voice}={}){super();this.base=base.replace(/\/$/,'');this.voice=voice===undefined?approvedVoiceAdapter({base:this.base,getSession:()=>this.session}):voice;this.muted=false;this.speechSupported=null;this.epoch=0;this.queue=[];this.pending='';this.session=null;this.playing=false;this.generating=false;this.onPageHide=()=>{void this.stop()};globalThis.addEventListener?.('pagehide',this.onPageHide);}
 emit(type,detail){this.dispatchEvent(new CustomEvent(type,{detail}))}
 state(){this.emit('state',this.playing?'speaking':(this.generating||(this.draining&&!this.voiceAbort?.signal.aborted&&!this.muted))?'thinking':'ready')}
 async init(){
  if(this.session)return this;
  if(!this.initializing){
   this.initializing=(async()=>{
    for(let attempt=0;attempt<2;attempt++){
     const controller=new AbortController();
     const timer=setTimeout(()=>controller.abort(),8000);
     let response;
     try{
      response=await fetch(this.base+'/api/session',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}',signal:controller.signal});
      if(!response.ok)throw Error('Sitzung konnte nicht erstellt werden');
      const session=await response.json();
      if(!session?.sessionId || !session.token)throw Error('Ungültige Sitzung');
      this.session=session;
      return this;
     }catch(error){
      if(attempt || (response && response.status<500))throw error;
     }finally{clearTimeout(timer)}
     await new Promise(resolve=>setTimeout(resolve,700));
    }
   })().finally(()=>{this.initializing=null});
  }
  return this.initializing;
 }
 async stop(){
  this.epoch++;
  this.generating=false;
  this.controller?.abort();
  this.voiceAbort?.abort();
  this.queue=[];
  this.pending='';
  if(this.source){try{this.source.stop()}catch{}this.source=null}
  this.playing=false;
  this.emit('playback',{type:'stop',time:this.audio?.currentTime||0});
  this.state();
  // A new submit can immediately follow Stop. Both must wait for the same
  // server cancellation before starting the next reply in this session.
  if(this.session){
   this.stopping??=fetch(this.base+'/api/stop',{
    method:'POST',headers:{'Content-Type':'application/json','X-Visitor-Token':this.session.token},
    body:JSON.stringify({sessionId:this.session.sessionId})
   }).catch(()=>{}).finally(()=>{this.stopping=null});
   await this.stopping;
  }
 }
 setMuted(value){this.muted=Boolean(value);if(this.muted){this.voiceAbort?.abort();this.queue=[];this.pending='';if(this.source){try{this.source.stop()}catch{}this.source=null}this.playing=false;this.emit('playback',{type:'stop',reason:'muted'});this.state()}}
 // Call unlockAudio() on the character click or submit gesture (browser autoplay policy).
 async unlockAudio(){
  if(!this.audio || this.audio.state==='closed'){
   this.audio=new AudioContext({latencyHint:'interactive'});
   this.workletReady=null;
  }
  const resumed=this.audio.resume();
  if(this.audio.audioWorklet) void prepareWorklet(this).catch(()=>{});
  await resumed;
 }
 sentence(text,final=false){if(!this.voice||this.muted||this.speechSupported!==true)return;this.pending+=text;let m;while((m=this.pending.match(/^([\s\S]*?[.!?](?:["”’']?)(?=\s))\s+/))){this.enqueue(m[1]);this.pending=this.pending.slice(m[0].length)}while(this.pending.length>500){const space=this.pending.lastIndexOf(' ',500),cut=space>0?space:500;this.enqueue(this.pending.slice(0,cut));this.pending=this.pending.slice(cut).trimStart()}if(final&&this.pending.trim()){this.enqueue(this.pending);this.pending=''}void this.drain()}
 enqueue(text){if(this.askStarted&&!this.firstSpeakable){this.firstSpeakable=true;this.emit('metric',{speakableTextMs:performance.now()-this.askStarted})}while(text.length>500){const space=text.lastIndexOf(' ',500),cut=space>0?space:500;this.queue.push(text.slice(0,cut));text=text.slice(cut).trimStart()}if(text.trim())this.queue.push(text.trim())}
 prepareVoice(text){
  const controller=new AbortController();this.voiceAbort=controller;this.emit('metric',{speechDispatchMs:performance.now()-this.askStarted});
  const request=async()=>{
   if(this.voice.openStream){try{return {stream:await this.voice.openStream(text,{signal:controller.signal})}}catch(e){if(controller.signal.aborted||e.code==='speech_unsupported')throw e;this.emit('metric',{wavFallback:true})}}
   return {bytes:await this.voice.synthesize(text,{signal:controller.signal})};
  };
  return {text,controller,result:request().then(value=>value,error=>({error}))};
 }
 async drain(){
  if(this.draining||!this.queue.length||this.speechSupported!==true)return;
  this.draining=true;const epoch=this.epoch;let prepared;
  try{
   while((prepared||this.queue.length)&&!this.muted&&epoch===this.epoch){
    const current=prepared||this.prepareVoice(this.queue.shift());prepared=null;this.state();
    const result=await current.result;if(result.error)throw result.error;
    if(result.stream){
     try{
      await playPcmStream(this,current,result.stream,{onSynthesisDone:()=>{if(this.queue.length&&!this.muted&&epoch===this.epoch)prepared=this.prepareVoice(this.queue.shift())}});
      continue;
     }catch(e){
      await result.stream.cancel?.();
      if(e.name==='AbortError'||current.controller.signal.aborted||epoch!==this.epoch||this.muted)break;
      if(e.audioAlreadyReceived)throw e; // Never replay an already queued/spoken beginning.
      this.emit('metric',{wavFallback:true});result.bytes=await this.voice.synthesize(current.text,{signal:current.controller.signal});
     }
    }
    if(this.muted||epoch!==this.epoch||current.controller.signal.aborted)break;
    if(!this.audio||this.audio.state!=='running'){this.emit('error','Audio per Klick aktivieren');this.queue=[];break}
    this.emit('metric',{wavReceivedMs:performance.now()-this.askStarted,serverTiming:result.bytes.lucidTiming});const buffer=await this.audio.decodeAudioData(result.bytes);if(epoch!==this.epoch||this.muted)break;
    // At most one following sentence renders while this one plays.
    if(this.queue.length)prepared=this.prepareVoice(this.queue.shift());
    const source=this.audio.createBufferSource(),analyser=this.audio.createAnalyser();
    source.buffer=buffer;analyser.fftSize=256;source.connect(analyser);const clearRoom=connectVoiceRoom(analyser,this.audio.destination);this.source=source;
    this.playing=true;this.state();const start=this.audio.currentTime;
    this.emit('playback',{type:'start',text:current.text,time:start,duration:buffer.duration});
    if(!this.firstAudio&&this.askStarted){this.firstAudio=true;this.emit('metric',{firstAudioMs:Math.round(performance.now()-this.askStarted)})}
    const values=new Float32Array(analyser.fftSize);
    const frame=()=>{if(this.source!==source||!this.playing)return;analyser.getFloatTimeDomainData(values);const rms=Math.sqrt(values.reduce((a,x)=>a+x*x,0)/values.length);if(rms>0.003&&!this.firstAudible){this.firstAudible=true;this.emit('metric',{firstAudibleMs:performance.now()-this.askStarted,firstAudibleAt:performance.timeOrigin+performance.now()})}this.emit('playback',{type:'frame',time:this.audio.currentTime,elapsed:this.audio.currentTime-start,rms});requestAnimationFrame(frame)};
    requestAnimationFrame(frame);
    await new Promise(resolve=>{source.onended=resolve;source.start()});clearRoom();source.disconnect?.();analyser.disconnect?.();
    if(this.source===source){this.source=null;this.playing=false;this.emit('playback',{type:'end',time:this.audio.currentTime});this.state()}
   }
  }catch(e){
   if(epoch===this.epoch&&e.name!=='AbortError'){
    this.queue=[];
    if(e.code==='speech_unsupported'){
     this.speechSupported=false;
     this.pending='';
    }else this.emit('error','Sprachausgabe: '+e.message);
   }
  }
  finally{prepared?.controller.abort();this.draining=false;this.playing=false;this.state();if(this.queue.length&&!this.muted)void this.drain()}
 }
 async ask(message,{currentPage=location.href,section=''}={}){const started=performance.now();let first=false;const stopping=this.stop(),epoch=this.epoch;await stopping;if(epoch!==this.epoch)return;try{await this.init()}catch(e){if(epoch===this.epoch){this.emit('error',e.message);this.state()}return}if(epoch!==this.epoch)return;this.askStarted=started;this.firstAudio=false;this.firstSpeakable=false;this.firstAudible=false;this.speechSupported=null;this.controller=new AbortController();this.generating=true;this.state();this.emit('actions',[]);try{const r=await fetch(this.base+'/api/chat',{method:'POST',headers:{'Content-Type':'application/json','X-Visitor-Token':this.session.token},body:JSON.stringify({sessionId:this.session.sessionId,message,currentPage,section}),signal:this.controller.signal});if(!r.ok){const e=await r.json();throw Error(e.error||r.status)}const reader=r.body.getReader(),decoder=new TextDecoder();let pending='';while(true){const {value,done}=await reader.read();if(done)break;if(epoch!==this.epoch)break;pending+=decoder.decode(value,{stream:true});let i;while((i=pending.indexOf('\n'))>=0){const line=pending.slice(0,i);pending=pending.slice(i+1);if(!line)continue;const e=JSON.parse(line);if(e.type==='text'){this.emit('text',e.text);if(!first){first=true;const received=performance.now()-started;requestAnimationFrame(()=>requestAnimationFrame(()=>this.emit('metric',{firstTextReceivedMs:Math.round(received),firstTextPaintMs:Math.round(performance.now()-started)})))}this.sentence(e.text)}if(e.type==='language'){this.speechSupported=e.language==='en'&&e.speechSupported===true;if(!this.speechSupported){this.queue=[];this.pending=''}this.emit('language',{language:e.language,speechSupported:this.speechSupported})};if(e.type==='actions')this.emit('actions',e.actions);if(e.type==='done'){if(e.timing)this.emit('metric',e.timing);this.sentence('',true)};if(e.type==='cancelled')throw Error('Antwortgenerierung wurde abgebrochen');if(e.type==='error')throw Error(e.message)}}}catch(e){if(e.name!=='AbortError')this.emit('error',e.message)}finally{if(epoch===this.epoch){this.generating=false;this.state()}}}
}
// Voice adapter contract: { async synthesize(text,{signal}) => ArrayBuffer }
// Return browser-decodable WAV/MP3/OGG bytes. Respect AbortSignal. Never put API keys here.




