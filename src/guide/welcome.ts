import {useLayoutEffect, useRef, useState} from 'react';
import {setNarrating, soundEnabled, subscribeSound} from '../components/experienceSound';
import {welcomeLevel} from './welcomeLevels';
import {lucid} from './client';

// Shared by the overview and companion. A reload creates a fresh module.
let consumed = false;
const url='/audio/lucid-welcome.wav';
let decoded:AudioBuffer|undefined;
let entryContext:AudioContext|undefined;
function unlockWelcome() {
  if (lucid) void lucid.unlockAudio().catch(()=>{});
  else if (window.AudioContext) {
    entryContext ??= new AudioContext();
    void entryContext.resume().catch(()=>{});
  }
}

const intro = document.querySelector('#studio-intro');
if (intro) {
  if (lucid) {
    const link = document.createElement('link');
    link.rel = 'preconnect';
    link.crossOrigin = 'anonymous';
    link.href = new URL(lucid.base, location.href).origin;
    document.head.append(link);
  }
  // Decode before Enter, without needing permission to play audio.
  void fetch(url).then(async response=>{
    if(!response.ok) return;
    const bytes=await response.arrayBuffer();
    decoded=await new OfflineAudioContext(1,1,44100).decodeAudioData(bytes);
  }).catch(()=>{}).finally(()=>intro.setAttribute('data-welcome-ready',''));
  window.addEventListener('lucid-enter', () => {
    if (!lucid?.muted) unlockWelcome();
  }, {once:true});
}

export function useWelcome(path:string, level:(rms:number)=>void) {
  const [state,setState] = useState<'idle'|'playing'|'blocked'>('idle');
  const [caption,setCaption] = useState('');
  const current = useRef<(() => void) | null>(null);
  function stop() { current.current?.(); }

  useLayoutEffect(()=>{
    const off = subscribeSound(()=>{if (!soundEnabled()) stop();});
    window.addEventListener('pagehide',stop);
    return ()=>{off();window.removeEventListener('pagehide',stop);stop();};
  },[path]);

  function start(muted:boolean, retry=false) {
    if (retry ? state!=='blocked' : consumed) return;
    consumed = true;
    stop();
    if (muted || lucid?.muted || lucid?.playing || !soundEnabled()) return;
    const context:AudioContext|undefined=lucid?.audio ?? entryContext;
    let source:AudioBufferSourceNode|undefined;
    let audio:HTMLAudioElement|undefined;
    let frame = 0;
    function finish() {
      if (current.current !== finish) return;
      current.current = null;
      clearTimeout(timeout);
      if(source){
        source.onended=null;
        source.stop();
        source.disconnect();
      }
      if(audio){
        audio.onended = audio.onerror = audio.onpause = null;
        audio.pause();
      }
      setCaption('');
      cancelAnimationFrame(frame);
      setNarrating(false);
      setState('idle');
      level(0);
    }
    const timeout = window.setTimeout(finish,20000);
    current.current = finish;
    setState('playing');
    function failed(error:unknown) {
      if (current.current !== finish) return;
      finish();
      if ((error as Error)?.name === 'NotAllowedError') {
        current.current = () => {current.current=null;setState('idle');};
        setState('blocked');
      }
    }
    function animate(clock:()=>number) {
      if(current.current!==finish)return;
      setNarrating(true);
      let last='';
      function tick(){
        if(current.current!==finish)return;
        const t=clock();
        const line=t < 2.45 ? 'What’s up? I am LUCID,' :
          t < 4.65 ? 'your guide through the LUCIDVERSE.' :
          t < 6.55 ? 'You can ask me anything,' :
          t < 8.15 ? 'or just type your question.' : 'I am happy to help.';
        if(last!==line){last=line;setCaption(line);}
        level(welcomeLevel(t));
        frame=requestAnimationFrame(tick);
      }
      tick();
    }
    try {
      if(decoded && context?.state==='running'){
        source=context.createBufferSource();
        source.buffer=decoded;
        source.connect(context.destination);
        source.onended=finish;
        const onset=context.currentTime;
        source.start(onset);
        animate(()=>context.currentTime-onset);
      }else{
        const element=audio=new Audio(url);
        element.onended=element.onerror=element.onpause=finish;
        void element.play().then(()=>animate(()=>element.currentTime)).catch(failed);
      }
    } catch (error) { failed(error); }
  }
  return {state,start,stop,caption};
}
