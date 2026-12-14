import { useEffect } from 'react';
import { playCardHover } from './experienceSound';

const cards = '.lucid-card,.meet-marker,.web-copy,.web-project,.cosmic-card,.contact-form-card,.story-window:not(.meet-contact-window),.review-card,.timeline-card,.sky-pass>div,.marketing-bubble,.solar-story';

export function useCardHover(intensity:number) {
  useEffect(() => {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const listeners = new AbortController();
    const options = {signal:listeners.signal, passive:true, capture:true};
    let active:HTMLElement|null = null;
    let lastSound = -Infinity;
    let frame = 0, last = 0;
    let px = 0, py = 0;
    const poses = new Map<HTMLElement,{animation:Animation,x:number,y:number,light:number}>();

    function clear(card:HTMLElement) {
      poses.get(card)?.animation.cancel();
      poses.delete(card);
      card.style.removeProperty('--card-glint');
    }

    function draw(now:number) {
      frame = 0;
      const ease = 1-Math.exp(-Math.min(64,now-last)/90);
      last = now;
      const rect = active?.getBoundingClientRect();
      for(const [card,pose] of poses) {
        if(!card.isConnected || reduced.matches) { clear(card); continue; }
        const box = card===active ? rect : null;
        const axis = (value:number) => Math.min(1,Math.max(-1,value*2-1));
        const x = box ? axis((px-box.left)/Math.max(1,box.width)) : 0;
        const y = box ? axis((py-box.top)/Math.max(1,box.height)) : 0;
        const light = box ? 1 : 0;
        pose.x += (x-pose.x)*ease;
        pose.y += (y-pose.y)*ease;
        pose.light += (light-pose.light)*ease;
        const delta = Math.max(Math.abs(x-pose.x),Math.abs(y-pose.y),Math.abs(light-pose.light));
        if(!box && delta<.003) { clear(card); continue; }
        const power = intensity*pose.light;
        const left = 50+50*pose.x, top = 50+50*pose.y;
        // Blend adjacent edges at corners instead of snapping between sides.
        const rim = (at:string, size:string, strength:number) => {
          const alpha = power*strength;
          return `radial-gradient(ellipse ${size} at ${at},rgb(147 191 255 / ${.85*alpha}),rgb(57 91 255 / ${.68*alpha}) 12%,rgb(156 63 255 / ${.5*alpha}) 27%,rgb(112 47 255 / ${.16*alpha}) 50%,transparent)`;
        };
        const edges = [
          rim(`${left}% ${pose.y<0?0:100}%`,'34% 38px',pose.y**2),
          rim(`${pose.x<0?0:100}% ${top}%`,'38px 38%',pose.x**2),
        ];
        if(card.matches('.marketing-bubble')){
          const angle = Math.atan2(pose.y,pose.x);
          edges.push(rim(`${50+50*Math.cos(angle)}% ${50+50*Math.sin(angle)}%`,'15% 15%',Math.min(1,pose.x**2+pose.y**2)));
        }
        card.style.setProperty('--card-glint',
          `${edges.join(',')},
           radial-gradient(ellipse 42% 65% at ${left}% ${top}%,rgb(217 237 255 / ${.15*power}),transparent),
           radial-gradient(ellipse 35% 12% at ${left}% 0%,rgb(237 228 255 / ${.42*power}),transparent)`);
        // Append local tilt after the orbit or scroll transform, without replacing it.
        const tilt = intensity*Math.min(1,550/Math.max(1,card.offsetWidth,card.offsetHeight));
        // Scale around the lower edge so the card stays anchored to the ring.
        const lift = card.matches('.meet-marker[data-expanded=false]') ? power * Math.min(1, innerHeight / 700) : 0;
        const transform = `scale(${1 + .095 * lift}) perspective(1100px) rotateX(${-pose.y*3.8*tilt}deg) rotateY(${pose.x*5*tilt}deg)`;
        (pose.animation.effect as KeyframeEffect).setKeyframes([{transform},{transform}]);
        if(delta>.003) schedule();
      }
    }
    function schedule(){
      if(!frame) frame=requestAnimationFrame(draw);
    }
    function leave(){
      active=null;
      if(poses.size) schedule();
    }
    function move(e:PointerEvent){
      if(e.pointerType!=='mouse' || e.buttons) return leave();
      const target=e.target instanceof Element ? e.target : null;
      const card=target?.closest<HTMLElement>(cards) ?? null;
      if(!card) return leave();
      if(active!==card && !target?.closest('.lucid-action') && performance.now()-lastSound>450){
        playCardHover();
        lastSound=performance.now();
      }
      active=card;
      if(!intensity || reduced.matches) return;
      px=e.clientX; py=e.clientY;
      if(!poses.has(card)){
        const animation=card.animate([],{duration:1000,fill:'both',composite:'add'});
        animation.pause();
        poses.set(card,{animation,x:0,y:0,light:0});
      }
      schedule();
    }
    document.addEventListener('pointermove',move,options);
    document.addEventListener('pointerout',e=>{if(!e.relatedTarget)leave()},options);
    document.addEventListener('pointerdown',leave,options);
    document.addEventListener('scroll',leave,options);
    window.addEventListener('blur',leave,options);
    reduced.addEventListener('change',leave,options);
    return ()=>{
      listeners.abort();
      cancelAnimationFrame(frame);
      poses.forEach((_,card)=>clear(card));
    };
  },[intensity]);
}
