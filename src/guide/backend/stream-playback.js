import {connectVoiceRoom} from '../../audio/voiceRoom.js';
import {Pcm16Decoder} from './pcm-worklet.js';

export function prepareWorklet(lucid) {
 if (!lucid.workletReady) {
  lucid.workletReady = lucid.audio.audioWorklet.addModule(new URL('./pcm-worklet.js?no-inline', import.meta.url)).catch(error => {
   lucid.workletReady = null;
   throw error;
  });
 }
 return lucid.workletReady;
}

export async function playPcmStream(lucid,current,result,{onSynthesisDone}={}){
 const epoch=lucid.epoch,signal=current.controller.signal;
 await prepareWorklet(lucid);
 signal.throwIfAborted();if(epoch!==lucid.epoch||lucid.muted)return;
 const node=new AudioWorkletNode(lucid.audio,'lucid-pcm',{numberOfInputs:0,numberOfOutputs:1,outputChannelCount:[1],processorOptions:{sampleRate:24000,startBufferMs:result.startBufferMs||400}});
 const decoder=new Pcm16Decoder();let started=false,settled=false,resolve,reject,receivedAudio=false,networkDone=false,playedAt=0;
 const finished=new Promise((a,b)=>{resolve=a;reject=b});
 // Attach a rejection observer immediately while the network reader is active.
 finished.catch(()=>{});
 const clearRoom=connectVoiceRoom(node,lucid.audio.destination);
 const source={stop(){if(settled)return;node.port.postMessage({type:'clear'});node.disconnect();clearRoom();settled=true;resolve({cancelled:true})}};
 lucid.source=source;
 const abort=()=>source.stop();signal.addEventListener('abort',abort,{once:true});
 node.port.onmessage=e=>{
  if(lucid.source!==source||epoch!==lucid.epoch||lucid.muted)return;
  const m=e.data;
  if(m.type==='start'){
   started=true;playedAt=m.time;lucid.playing=true;lucid.state();lucid.emit('playback',{type:'start',text:current.text,time:m.time,duration:null,streaming:true});
   if(!lucid.firstAudio){lucid.firstAudio=true;lucid.emit('metric',{firstAudioMs:performance.now()-lucid.askStarted,startBufferMs:m.bufferMs,streamUsed:true})}
  }
  if(m.type==='resume'){lucid.playing=true;lucid.state()}
  if(m.type==='underrun'){lucid.playing=false;lucid.state();lucid.emit('metric',{underruns:m.underruns})}
  if(m.type==='audible'&&!lucid.firstAudible){lucid.firstAudible=true;lucid.emit('metric',{firstAudibleMs:performance.now()-lucid.askStarted,firstAudibleAt:performance.timeOrigin+performance.now(),streamUsed:true})}
  if(m.type==='frame')lucid.emit('playback',{type:'frame',time:m.time,elapsed:m.time-playedAt,rms:m.rms,underruns:m.underruns,bufferMs:m.bufferMs});
  if(m.type==='error'){settled=true;reject(Error(m.message))}
  if(m.type==='end'){settled=true;resolve({underruns:m.underruns});lucid.emit('metric',{underruns:m.underruns})}
 };
 try{
  for await(const frame of result.frames){
   signal.throwIfAborted();if(epoch!==lucid.epoch||lucid.muted)break;
   if(frame.type==='format'){result.apiStartedAt=frame.apiStartedAt;if(frame.sampleRate!==24000||frame.channels!==1||frame.sampleFormat!=='s16le')throw Error('Unsupported PCM format');lucid.emit('metric',{providerStartedAt:frame.apiStartedAt,bridgeReceivedAt:frame.bridgeReceivedAt})}
   if(frame.type==='audio'){
    const raw=Uint8Array.from(atob(frame.pcm),c=>c.charCodeAt(0));const samples=decoder.decode(raw);receivedAudio=true;
    node.port.postMessage({type:'pcm',samples},[samples.buffer]);
    lucid.emit('metric',{traceId:frame.traceId,sentenceIndex:frame.sentenceIndex,chunkSamples:frame.samples,serverTimeline:frame.timeline,serverWriteMs:frame.serverWriteMs,bridgeElapsedMs:frame.bridgeElapsedMs,ensureMs:frame.ensureMs,upstreamHeadersMs:frame.upstreamHeadersMs,firstForwardMs:frame.firstForwardMs,chunkReceivedMs:performance.now()-lucid.askStarted,engineTiming:frame.timing,apiElapsedMs:frame.apiElapsedMs});
   }
   if(frame.type==='done'){
    if(decoder.carry!==null)throw Error('Truncated PCM sample');networkDone=true;node.port.postMessage({type:'done'});
    lucid.emit('metric',{synthesisDoneMs:performance.now()-lucid.askStarted,engineDoneTiming:frame.timing,providerDoneAt:result.apiStartedAt?result.apiStartedAt+frame.apiElapsedMs:null});onSynthesisDone?.();
   }
  }
  if(!networkDone&&!signal.aborted)throw Error('Audio stream ended early');
  if(signal.aborted||epoch!==lucid.epoch||lucid.muted)source.stop();
  const outcome=await finished;
  if(lucid.source===source){lucid.source=null;lucid.playing=false;if(!outcome?.cancelled)lucid.emit('playback',{type:'end',time:lucid.audio.currentTime});lucid.state()}
 }catch(e){source.stop();e.audioAlreadyReceived=receivedAudio||started;throw e}
 finally{clearRoom();signal.removeEventListener('abort',abort);node.disconnect();node.port.onmessage=null;node.port.close()}
}
