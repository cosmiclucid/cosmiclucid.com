import {useLayoutEffect, useRef, useState} from 'react';
import {setNarrating, soundEnabled, subscribeSound} from '../components/experienceSound';
import {lucid} from './client';

// Shared by the overview and companion. A reload creates a fresh module.
let consumed = false;
let recording: HTMLAudioElement | undefined;
function preload() {
  if (!recording) {
    recording = new Audio();
    recording.preload = 'auto';
    recording.src = '/audio/lucid-welcome.wav';
  }
  return recording;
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
  const audio = preload();
  const ready = () => intro.setAttribute('data-welcome-ready','');
  audio.addEventListener('canplaythrough', ready, {once:true});
  audio.addEventListener('error', ready, {once:true});
  // Prepare the existing voice worklet under the entry gesture.
  window.addEventListener('lucid-enter', () => {
    if (!lucid?.muted) void lucid?.unlockAudio().catch(()=>{});
  }, {once:true});
}

export function useWelcome(path:string, level:(rms:number)=>void) {
  const [state,setState] = useState<'idle'|'playing'|'blocked'>('idle');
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
    const audio = preload();
    if (audio.error) return;
    let frame = 0;
    let source: MediaElementAudioSourceNode | undefined;
    let meter: AnalyserNode | undefined;
    function finish() {
      if (current.current !== finish) return;
      current.current = null;
      clearTimeout(timeout);
      audio.onended = audio.onerror = audio.onpause = null;
      audio.pause();
      cancelAnimationFrame(frame);
      source?.disconnect();
      meter?.disconnect();
      setNarrating(false);
      setState('idle');
      level(0);
    }
    const timeout = window.setTimeout(finish,20000);
    current.current = finish;
    audio.onended = audio.onerror = audio.onpause = finish;
    setState('playing');
    function failed(error:unknown) {
      if (current.current !== finish) return;
      finish();
      if ((error as Error)?.name === 'NotAllowedError') {
        current.current = () => {current.current=null;setState('idle');};
        setState('blocked');
      }
    }
    try {
      void audio.play().then(()=>{
        if (current.current !== finish) return;
        setNarrating(true);
        const context = lucid?.audio;
        if (context?.state !== 'running') return;
        // Unity gain to the speakers. The analyser only reads the signal.
        const analyser:AnalyserNode = context.createAnalyser();
        meter = analyser;
        analyser.fftSize = 512;
        const node:MediaElementAudioSourceNode = context.createMediaElementSource(audio);
        source = node;
        node.connect(context.destination);
        node.connect(analyser);
        const samples = new Float32Array(analyser.fftSize);
        function tick() {
          analyser.getFloatTimeDomainData(samples);
          level(Math.sqrt(samples.reduce((sum,x)=>sum+x*x,0)/samples.length));
          frame = requestAnimationFrame(tick);
        }
        tick();
      }).catch(failed);
    } catch (error) { failed(error); }
  }
  return {state,start,stop};
}
