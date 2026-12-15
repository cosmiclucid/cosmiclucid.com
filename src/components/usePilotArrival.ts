import {useEffect, useLayoutEffect, useRef, useState} from 'react';

import {startTeleportSound} from './experienceSound';

// Peak of the final swell in teleport.wav, measured in 50 ms RMS windows.
const impactMs=1450;
const spawnDelay=2400;
// Duration of the live two-finger gesture and its return to the float loop.
const settleAt=2080;
type Phase='charging'|'hidden'|'teleport'|'ready';

export function usePilotArrival(still:boolean, departing:boolean) {
  const [phase,setPhase]=useState<Phase>(()=>document.querySelector('#studio-intro')?'hidden':'ready');
  const settled=useRef(false);
  const announce=useRef(false);
  // Start speech after the visible pilot has committed and resumed its mixer.
  useEffect(()=>{
    if(!announce.current || (phase!=='teleport' && phase!=='ready'))return;
    const frame=requestAnimationFrame(()=>{
      announce.current=false;
      window.dispatchEvent(new Event('lucid-pilot-spawn'));
    });
    return ()=>cancelAnimationFrame(frame);
  },[phase]);
  useLayoutEffect(()=>{
    let timer:number;
    let pendingModel:AbortController|undefined;
    function spawn(){
      if(settled.current)return;
      settled.current=true;
      announce.current=true;
      setPhase(still?'ready':'teleport');
    }
    async function buildUp(){
      clearTimeout(timer);
      const signal=pendingModel!.signal;
      const fallbackStart=performance.now();
      const onset=await startTeleportSound(signal);
      if(signal.aborted)return;
      if(!still)setPhase('charging');
      timer=window.setTimeout(spawn,Math.max(0,(onset ?? fallbackStart)+impactMs-performance.now()));
    }
    function waiting(){
      pendingModel?.abort();
      clearTimeout(timer);
      announce.current=false;
      settled.current=false;
      setPhase('hidden');
    }
    function revealed(){
      clearTimeout(timer);
      const stamp=Number(document.documentElement.dataset.lucidRevealedAt);
      if(!Number.isFinite(stamp))return;
      const elapsed=performance.now()-stamp;
      if(departing || settled.current || elapsed>=spawnDelay+settleAt){
        setPhase('ready');return;
      }
      setPhase('hidden');
      timer=window.setTimeout(()=>{
        pendingModel=new AbortController();
        const actor=document.querySelector<HTMLElement>('.lv-pilot louis-float');
        if(!actor || actor.dataset.state==='ready' || actor.dataset.state==='fallback'){void buildUp();return;}
        const options={once:true,signal:pendingModel.signal};
        actor.addEventListener('louis-ready',buildUp,options);
        actor.addEventListener('louis-error',buildUp,options);
        // A slow connection must not keep the poster and chat hidden forever.
        timer = window.setTimeout(() => {
          pendingModel?.abort();
          spawn();
        }, 3200);
      },Math.max(0,spawnDelay-impactMs-elapsed));
    }
    if(departing){settled.current=true;setPhase('ready');}
    else if(document.documentElement.dataset.lucidRevealedAt)revealed();
    else if(!document.querySelector('#studio-intro')){
      // A reload in the same tab skips the intro and its reveal event.
      const actor=document.querySelector<HTMLElement>('.lv-pilot louis-float');
      function greetOnReload(){
        if(!settled.current){
          settled.current=true;
          window.dispatchEvent(new Event('lucid-pilot-spawn'));
        }
      }
      pendingModel=new AbortController();
      if(actor && !['ready','fallback'].includes(actor.dataset.state ?? '')){
        const options={once:true,signal:pendingModel.signal};
        actor.addEventListener('louis-ready',greetOnReload,options);
        actor.addEventListener('louis-error',greetOnReload,options);
      }else timer=window.setTimeout(greetOnReload,0);
    }
    window.addEventListener('lucid-intro-start',waiting);
    window.addEventListener('lucid-universe-revealed',revealed);
    return ()=>{
      clearTimeout(timer);
      pendingModel?.abort();
      window.removeEventListener('lucid-intro-start',waiting);
      window.removeEventListener('lucid-universe-revealed',revealed);
    };
  },[still,departing]);
  useEffect(()=>{
    if(phase!=='teleport')return;
    const timer=window.setTimeout(()=>setPhase('ready'),settleAt);
    return ()=>clearTimeout(timer);
  },[phase]);
  return {phase};
}
