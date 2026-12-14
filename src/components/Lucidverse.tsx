import {openPlanetGate,gateMs} from './planetTeleport';
import { drawCreationTrails } from './creationTrails';
import { watchPresence } from '../hooks/watchPresence';
import { OverviewDust } from './OverviewDust';
import { lucid } from '../guide/client';
import { Guide } from '../guide/Guide';
import { setOverviewHover, playAccent, playOrbitCue, playWelcome, subscribeSound, soundEnabled } from './experienceSound';
import { warmGallery, warmPhotography } from './warmPhotography';
import { createElement, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent } from 'react';
import { useModelZoom } from './LucidHud';
import { flushSync } from 'react-dom';
import { PlanetSurface } from './PlanetSurface';
import { landingDiameter } from './planetRenderer';
import { usePlanetJourney } from './PlanetLanding';
import { preparePhotoOrbitArrival } from './photoOrbitArrival';
import { usePilotArrival } from './usePilotArrival';
import { LucidPilot } from './LucidPilot';
import { Link, useNavigate } from 'react-router-dom';
import { useReducedMotion } from 'motion/react';
import '../styles/lucidverse.css';

import { worlds, prepareWorld, type World } from './planetWorlds';



const guideTips = [
  'Scroll or pinch to explore. Pick a planet to fly there.',
  'Drag me to move me. Tap me to open the chat.',
];

function smooth(t: number) {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
}

export function Lucidverse({ intensity }: { intensity: number }) {
  const [hostOnline,setHostOnline]=useState<boolean|null>(null);
  useEffect(() => watchPresence(setHostOnline), []);
  const navigate = useNavigate();
  const journey = usePlanetJourney();
  const still = useReducedMotion() || intensity === 0;
  const [destination, setDestination] = useState<World['id'] | 'fitness'>();
  const arrival = usePilotArrival(Boolean(still),Boolean(destination));
  const arrivalBurst=useRef(false);
  useLayoutEffect(()=>{
    if(arrival.phase==='teleport')arrivalBurst.current=true;
    if(arrival.phase==='hidden' || destination)arrivalBurst.current=false;
  },[arrival.phase,destination]);
  const stage = useRef<HTMLElement>(null);
  const scene = useRef<HTMLDivElement>(null);
  const skipFlight = useRef<(() => void) | null>(null);
  const pilot = useRef<HTMLDivElement>(null);
  // Keep the planet canvases mounted so they can load and paint a still frame
  // while Stardust or the opening film covers the overview.
  const [covered,setCovered]=useState(()=>!!document.querySelector('#studio-intro:not([data-ink-released])'));
  useEffect(() => {
    if (still || covered) return;
    // Load the standalone public module as-is, including on the Vite dev server.
    // Its custom element upgrades the linked poster when ready.
    if (customElements.get('lucid-fitness') || document.querySelector('script[data-fitness-galaxy]')) return;
    const script = document.createElement('script');
    script.type = 'module';
    script.src = '/fitness-galaxy/lucid-fitness.js';
    script.dataset.fitnessGalaxy = '';
    script.onerror = () => script.remove();
    document.head.append(script);
  }, [still, covered]);
  useLayoutEffect(()=>{
    const cover=()=>setCovered(true);
    const uncover=()=>setCovered(false);
    window.addEventListener('lucid-intro-start',cover);
    window.addEventListener('lucid-creation-impact',uncover);
    window.addEventListener('lucid-intro-end',uncover);
    return ()=>{
      window.removeEventListener('lucid-intro-start',cover);
      window.removeEventListener('lucid-creation-impact',uncover);
      window.removeEventListener('lucid-intro-end',uncover);
    };
  },[]);
  const greeting="What’s up, I am LUCID, your guide through the LUCIDVERSE. You can talk to me or just type if you have any questions. I am happy to help!";
  const [welcoming,setWelcoming]=useState(false);
  useEffect(()=>{
    if(destination)return;
    let audio=new Audio();
    audio.preload=document.querySelector('#studio-intro')?'auto':'none';
    audio.src='/lucidverse/audio/lucid-spawn-greeting-verse.wav';
    let stop: (()=>void)|undefined;
    let timer:number;
    function finish(){
      clearTimeout(timer);
      stop?.();
      stop=undefined;
      setWelcoming(false);
    }
    function spawn(){
      finish();
      if(document.hidden)return;
      if(audio.dataset.used){
        audio.removeEventListener('ended',finish);
        audio=new Audio(audio.src);
        audio.addEventListener('ended',finish);
      }
      audio.dataset.used='true';
      setWelcoming(true);
      const actor=pilot.current?.querySelector<HTMLElement & {setVoiceLevel?(rms:number):void}>('louis-float');
      if(!lucid?.muted)stop=playWelcome(audio,rms=>actor?.setVoiceLevel?.(rms));
      timer=window.setTimeout(finish,12000);
    }
    function interrupt(e:Event){
      if(e.target instanceof Element && e.target.closest('.guide-anchor,.lv-destination'))finish();
    }
    const unsubscribe=subscribeSound(()=>{if(!soundEnabled())finish();});
    window.addEventListener('lucid-pilot-spawn',spawn);
    window.addEventListener('lucid-intro-start',finish);
    document.addEventListener('click',interrupt,true);
    audio.addEventListener('ended',finish);
    return ()=>{
      unsubscribe();
      window.removeEventListener('lucid-pilot-spawn',spawn);
      window.removeEventListener('lucid-intro-start',finish);
      document.removeEventListener('click',interrupt,true);
      audio.removeEventListener('ended',finish);
      finish();
    };
  },[destination]);
  const [tip, setTip] = useState(-1);
  useEffect(() => {
    if (welcoming || destination || arrival.phase!=='ready') { setTip(-1); return; }
    let timer: number, index = 0;
    function show() {
      if (!document.hidden && !document.querySelector('.lucid-guide-panel')) setTip(index++);
      timer = window.setTimeout(() => {
        setTip(-1);
        if (index < guideTips.length) timer = window.setTimeout(show, 800);
      }, 4400);
    }
    function start() { timer = window.setTimeout(show, 700); }
    const intro = document.querySelector<HTMLElement>('#studio-intro');
    if (intro && intro.style.pointerEvents !== 'none') window.addEventListener('lucid-intro-end', start, {once:true});
    else start();
    return () => { clearTimeout(timer); window.removeEventListener('lucid-intro-end', start); };
  }, [destination,arrival.phase,welcoming]);
  const frame = useRef(0);
  const travelling = useRef(false);
  const {size,adjust} = useModelZoom();
  const near = useRef(false);
  near.current = (size-100)/300 > .38;
  useEffect(() => {
    if(still) stage.current?.toggleAttribute('data-pilot-near',near.current);
  },[still,size]);
  useEffect(() => {
    const node=stage.current!;
    let span=0;
    function change(delta:number) {
      if(!travelling.current && !pilot.current?.querySelector('[aria-expanded="true"]')) adjust(delta*300);
    }
    function wheel(event:WheelEvent) {
      const delta=-event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?innerHeight:1)*(event.ctrlKey?.009:.0016);
      if(!delta)return;
      event.preventDefault();change(delta);
    }
    function pinch(event:TouchEvent) {
      if(event.touches.length!==2){span=0;return;}
      event.preventDefault();
      const [a,b]=Array.from(event.touches), next=Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);
      if(span && next)change(Math.log(next/span)*.82);
      span=next;
    }
    const gestures=['touchstart','touchmove','touchend','touchcancel'] as const;
    node.addEventListener('wheel',wheel,{passive:false});
    gestures.forEach(type=>node.addEventListener(type,pinch,{passive:false}));
    return ()=>{node.removeEventListener('wheel',wheel);gestures.forEach(type=>node.removeEventListener(type,pinch));};
  },[adjust]);

  useEffect(() => {
    const animations: Animation[] = [];
    let stopTrails: (()=>void) | undefined;
    function burst() {
      const field=scene.current;
      if (!field || still || !intensity) return;
      const bounds=field.getBoundingClientRect();
      const cx=bounds.left+bounds.width/2, cy=bounds.top+bounds.height/2;
      const globes=Array.from(field.querySelectorAll<HTMLElement>('.lv-destination .lv-globe'));
      const durations:number[]=[];
      const boxes=globes.map(globe=>globe.getBoundingClientRect());
      for(const [index,globe] of globes.entries()){
        const box=boxes[index];
        const dx=cx-box.left-box.width/2, dy=cy-box.top-box.height/2;
        const distance=Math.hypot(dx,dy)/Math.max(bounds.width,bounds.height);
        const duration=1250+distance*700;
        durations.push(duration);
        // The perpendicular offset bends the approach and vanishes at the live orbit.
        const frames=Array.from({length:25},(_,i)=>{
          const t=i/24,remaining=(1-t)**4, bend=.92*t*(1-t)**2;
          // A brief perspective overshoot peaks before the final orbital approach.
          const scale=1-.975*remaining+4.4*t*t*(1-t)**3;
          const sign=dx<0?-1:1;
          return {translate:(dx*remaining-dy*bend*sign)+'px '+(dy*remaining+dx*bend*sign)+'px',
            scale:String(scale),filter:'brightness('+(1+2.2*remaining)+')'};
        });
        animations.push(globe.animate(frames,{duration}));
      }
      // The burst temporarily places every globe at the centre. Wait for the
      // authored orbits before choosing which side of Louis each one passes.
      field.setAttribute('data-forming','');
      void Promise.allSettled(animations.map(animation=>animation.finished)).then(()=>{
        field.removeAttribute('data-forming');
      });
      stopTrails?.();
      stopTrails=drawCreationTrails(field,globes,durations);
      for(const label of field.querySelectorAll('.lv-world-label,.lv-orbit-track')){
        animations.push(label.animate([{opacity:0,offset:0},{opacity:0,offset:.36},{opacity:1}],{duration:1450}));
      }
    }
    window.addEventListener('lucid-creation-impact',burst);
    return ()=>{window.removeEventListener('lucid-creation-impact',burst);stopTrails?.();animations.forEach(animation=>animation.cancel());};
  },[still,intensity]);

  useEffect(() => {
    if (still || covered) return;
    // The sun shares its fixed centre with the orbit tracks. Its hover scale
    // must never feed back into the pilot's collision springs.
    const bodies = Array.from(scene.current!.querySelectorAll<HTMLAnchorElement>('.lv-destination:not([data-world=production])'), link => ({
      link, globe:link.querySelector<HTMLElement>('.lv-globe-body')!, x:0, y:0, vx:0, vy:0, side:0,
      orbitStyle:link.matches('[data-world=audio],[data-world=film],[data-world=photography]') ? getComputedStyle(link) : null,
      scale:1, applied:'',
    }));
    let frameId=0, previous=performance.now();
    function drift(now:number) {
      if (travelling.current) return;
      const dt=Math.min(.032,(now-previous)/1000);
      previous=now;
      // Screen-space collision offsets only make sense at the normal scene scale.
      if(scene.current?.hasAttribute('data-forming')){
        frameId=requestAnimationFrame(drift);
        return;
      }
      const body=pilot.current!.getBoundingClientRect();
      const cx=body.left+body.width/2, cy=body.top+body.height/2;
      const node=stage.current!;
      const isNear=near.current;
      const crossing=isNear!==node.hasAttribute('data-pilot-near');
      let clear=true;
      const viewportWidth=window.innerWidth;
      const targets=bodies.map(b=>{
        const r=b.globe.getBoundingClientRect();
        if(b.orbitStyle)b.scale=Number(b.orbitStyle.scale)||1;
        const actualX=r.left+r.width/2-cx, actualY=r.top+r.height/2-cy;
        const dx=actualX-b.x, dy=actualY-b.y;
        // Below the waist only the legs and the bright galaxy core need clearance.
        const lowerGalaxy = b.link.dataset.world === 'fitness' && dy > body.height * .22;
        const clearance = lowerGalaxy
          ? body.width * .18 + r.width * .36 + 12
          : body.width * .38 + r.width / 2 + 12;
        const halfHeight=body.height*.48+r.height/2+10;
        if(Math.abs(actualX)<clearance && Math.abs(actualY)<halfHeight)clear=false;
        const proximity=Math.max(Math.abs(dx)/(clearance*1.65),Math.abs(dy)/(halfHeight*1.4));
        if(proximity>=1){b.side=0;return {x:0,y:0};}
        // Keep the chosen passing side until Louis clears the orbit.
        const weight=smooth((1-proximity)*4);
        // Keep small orbiters outside the visible silhouette, allowing for transparent pilot padding.
        if (b.orbitStyle && viewportWidth <= 1024 && dx < 0) {
          const edge = body.width * .23 + r.width / 2 + 5;
          const leftLimit = 12 - (r.left - b.x);
          return { x: Math.max(leftLimit, Math.min(0, -edge - dx) * weight), y: 0 };
        }
        if(b.link.dataset.world==='about' && Math.abs(dx)<clearance*.6 && dy>0){
          return {x:0,y:Math.max(0,halfHeight-dy)*weight};
        }
        // The wide galaxy can pass below the pilot without leaving the viewport.
        if (b.link.dataset.world === 'fitness' && dy > 0) {
          const room = Math.max(0, viewportWidth - 14 - (r.right - b.x));
          const x = Math.min(room, Math.max(0, clearance - dx)) * weight;
          return { x, y: dx + x < clearance ? Math.max(0, halfHeight - dy) * weight : 0 };
        }
        if(!b.side)b.side=dx<0?-1:1;
        const push = b.side*Math.max(0,clearance+14-b.side*dx)*weight;
        // Keep a gutter for titles and satellites even when Louis is dragged
        // towards a phone edge. The spring must not push a link off screen.
        const gutter = b.link.dataset.world==='websites' ? r.width*.49
          : b.link.dataset.world==='marketing' ? Math.max(12,(b.link.offsetWidth-r.width)/2) : 12;
        const left = Math.min(0,gutter-r.left+b.x);
        const right = Math.max(0,viewportWidth-gutter-r.right+b.x);
        return {x:Math.min(right,Math.max(left,push)), y:Math.tanh(dy/28)*12*weight};
      });
      // Switch draw order only in open space, also when reversing mid-flight.
      if(crossing && clear)node.toggleAttribute('data-pilot-near',isNear);
      bodies.forEach((b,i)=>{
        b.vx+=((targets[i].x-b.x)*85-b.vx*18)*dt;
        b.vy+=((targets[i].y-b.y)*85-b.vy*18)*dt;
        b.x+=b.vx*dt; b.y+=b.vy*dt;
        // The CSS orbit owns the independent translate/scale properties.
        // Apply collision offsets in screen pixels without changing layout.
        const offset=Math.abs(b.x)<.01 && Math.abs(b.y)<.01 ? '' :
          `translate(-50%, -50%) translate(${(b.x/b.scale).toFixed(2)}px,${(b.y/b.scale).toFixed(2)}px)`;
        if(offset!==b.applied){ b.link.style.transform=offset; b.applied=offset; }
      });
      frameId=requestAnimationFrame(drift);
    }
    frameId=requestAnimationFrame(drift);
    return ()=>{cancelAnimationFrame(frameId);bodies.forEach(({link})=>{link.style.transform='';});};
  },[still,covered]);

  useLayoutEffect(() => {
    function skipOnEscape(event: globalThis.KeyboardEvent) {
      if (event.key === 'Escape') skipFlight.current?.();
    }
    window.addEventListener('keydown', skipOnEscape);
    return () => {
      cancelAnimationFrame(frame.current);
      document.documentElement.classList.remove('lv-in-flight');
      window.removeEventListener('keydown', skipOnEscape);
    };
  }, []);
  useEffect(() => {
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    const intro = document.querySelector('#studio-intro');
    if (connection?.saveData || ['slow-2g','2g','3g'].includes(connection?.effectiveType ?? '')) {
      intro?.setAttribute('data-routes-ready','');
      return;
    }
    if (intro) {
      let cancelled = false;
      // Prioritize the character, film and visible surfaces. Stage route imports
      // in pairs instead of competing with dozens of gallery image decodes.
      void (async () => {
        for (let i=0; i<worlds.length; i+=2) {
          await new Promise(resolve=>setTimeout(resolve,200));
          if (cancelled) return;
          await Promise.allSettled(worlds.slice(i,i+2).map(prepareWorld));
        }
        if (!cancelled) intro.setAttribute('data-routes-ready','');
      })();
      return () => { cancelled = true; };
    }
    // Warm gallery artwork on focus, hover or flight so entering the overview
    // doesn't decode all three collections alongside the planet animation.
  }, []);
  useEffect(() => {
    if (still && travelling.current) skipFlight.current?.();
    if (still && !travelling.current) {
      cancelAnimationFrame(frame.current);
      frame.current = 0;
      pilot.current?.removeAttribute('style');
      stage.current?.style.removeProperty('--scene-x');
      stage.current?.style.removeProperty('--scene-y');
    }
  }, [still]);

  function pointerMove(event: PointerEvent<HTMLElement>) {
    if (!pilot.current || !stage.current || !event.isPrimary) return;
    const bounds = pilot.current.getBoundingClientRect();
    const overLouis = Math.abs(event.clientX - bounds.left - bounds.width/2) < bounds.width*.27
      && event.clientY > bounds.top && event.clientY < bounds.bottom + 16;
    pilot.current.toggleAttribute('data-highlight',overLouis);

  }

  useEffect(() => {
    const stop = () => setOverviewHover();
    window.addEventListener('blur', stop);
    document.addEventListener('visibilitychange', stop);
    return () => {
      window.removeEventListener('blur', stop);
      document.removeEventListener('visibilitychange', stop);
      stop();
    };
  }, []);

  function travel(event: MouseEvent<HTMLAnchorElement>, world: World | { id: 'fitness'; path: string }) {
    if (still || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    const character = pilot.current;
    const surface = event.currentTarget.querySelector<HTMLElement>('.lv-globe-body');
    const space = scene.current;
    if (!character || !surface || !space || !stage.current) return;
    event.preventDefault();
    if (travelling.current) return;
    setOverviewHover();
    travelling.current = true;
    playAccent('flight');
    cancelAnimationFrame(frame.current);
    const photoFlight = ['photography', 'film', 'audio'].includes(world.id);
    const fitness = world.id === 'fitness';
    if (!fitness) warmGallery(world.id);
    let routeReady = false, routeFailed = false;
    const routeLoad = fitness ? undefined : world.load();
    void routeLoad?.then(() => { routeReady = true; }, () => { routeFailed = true; });

    // Pin the original layout in viewport coordinates, including when clicked after scrolling.
    const view = space.getBoundingClientRect();
    const from = character.getBoundingClientRect();
    Object.assign(space.style, {
      width: view.width + 'px', height: view.height + 'px', left: view.left + 'px', top: view.top + 'px',
    });
    document.documentElement.classList.add('lv-in-flight');
    flushSync(() => { setDestination(world.id); });
    const to = surface.getBoundingClientRect();
    const startX = from.left + from.width / 2 - view.left;
    const startY = from.top + from.height / 2 - view.top;
    const dx = to.left + to.width / 2 - view.left - startX;
    const dy = to.top + to.height / 2 - view.top - startY;
    let start = performance.now();
    const finalDiameter = landingDiameter();

    const landingScale = Math.min(.38, window.innerWidth * .17 / from.width);
    // Measure the frozen satellites in the same coordinate system as the landing.
    function orbitRadius(body: Element, bounds: DOMRect) {
      let extent = Math.max(bounds.width, bounds.height) / 2;
      body.parentElement?.querySelectorAll('.lv-satellite').forEach(moon => {
        const r = moon.getBoundingClientRect();
        if (!r.width) return;
        const x = r.left + r.width / 2 - bounds.left - bounds.width / 2;
        const y = r.top + r.height / 2 - bounds.top - bounds.height / 2;
        extent = Math.max(extent, Math.hypot(x, y) + Math.max(r.width, r.height) / 2);
      });
      return extent;
    }
    const radius = fitness ? to.height / 2 : orbitRadius(surface, to);
    const available = window.innerWidth / 2 - from.width * landingScale * .85 - 24;
    const zoomEnd = fitness ? Math.max(1, Math.min(2.6, window.innerWidth * .78 / to.width, window.innerHeight * .42 / to.height)) : Math.max(1, Math.min(finalDiameter / to.width, available / radius));
    const side = dx >= 0 ? 1 : -1;
    const descending = dy > 0;
    const above = descending && dy > radius + (from.height * landingScale * .52 + 20) / zoomEnd;
    const landX = above ? dx : dx - side * (radius + (from.width * landingScale * .5 + 22) / zoomEnd);
    const landY = above ? dy - radius - (from.height * landingScale * .52 + 20) / zoomEnd : dy;
    const duration = fitness ? 3060 : descending ? 3000 + gateMs : 3600;
    type FlightStep=(seconds:number)=>{x:number;y:number}|null;
    const actor=character.querySelector<HTMLElement & {depart?:()=>boolean;startPlanetFlight?:(x:number,y:number,landX:number,landY:number)=>FlightStep|undefined}>('louis-float');
    const advanceFlight=actor?.startPlanetFlight?.(dx,dy,landX,landY);

    // Orbits pause on takeoff. Give crossing planets a small lateral berth in scene pixels.
    const distance=Math.hypot(landX,landY)||1;
    const nx=-landY/distance, ny=landX/distance;
    const neighbours=Array.from(space.querySelectorAll<HTMLElement>('.lv-globe-body'))
      .filter(body=>body!==surface).map(body=>{
        const rect=body.getBoundingClientRect();
        const x=rect.left+rect.width/2-view.left-startX, y=rect.top+rect.height/2-view.top-startY;
        const sign=x*nx+y*ny<0?-1:1;
        return {body:body.parentElement!,x,y,r:orbitRadius(body,rect),sx:sign*nx,sy:sign*ny};
      });

    const keyboard = event.detail === 0;
    let transferOpen = false;
    let gate:AbortController|undefined;
    function arrive(skip: boolean) {
      cancelAnimationFrame(frame.current);
      skipFlight.current = null;
      if (skip) { gate?.abort();journey.dismiss(); }
      if (fitness || (photoFlight && routeFailed)) {
        window.location.assign(world.path);
        return;
      }
      if (photoFlight && !skip && surface) {
        const bounds = surface.getBoundingClientRect();
        const canvas = surface.querySelector<HTMLCanvasElement>('canvas[data-ready="true"]');
        const token = preparePhotoOrbitArrival({
          x: bounds.left + bounds.width / 2, y: bounds.top + bounds.height / 2,
          diameter: bounds.width, keyboard, surface: canvas ?? undefined,
        });
        window.scrollTo({ top: 0, behavior: 'instant' });
        navigate(world.path, { state: { planetTeleport:true, photoArrivalToken: token } });
        return;
      }
      navigate(world.path,{state:{planetTeleport:!skip}});
    }
    skipFlight.current = () => arrive(true);
    if (keyboard) stage.current.querySelector<HTMLButtonElement>('.lv-skip-flight')?.focus({ preventScroll: true });

    function fly(now: number) {
      const elapsed = now - start;
      const t = Math.min(1, elapsed / duration);
      const pose=advanceFlight?.(elapsed/1000);
      if(pose===null){
        // Finish a running backflip before the scene camera starts moving.
        start=now;
        frame.current=requestAnimationFrame(fly);
        return;
      }
      if(!fitness && !gate && elapsed>=duration-gateMs){
        gate=new AbortController();
        actor?.depart?.();
        openPlanetGate(gate.signal);
      }
      const path=descending?smooth((elapsed-105)/2455):smooth((elapsed-240)/1600);
      const bank=Math.sin(Math.PI*path);
      const halfW = document.documentElement.clientWidth / 2;
      const halfH = window.innerHeight / 2;
      const zoom = Math.pow(zoomEnd, smooth(path));
      const scale=1-(1-landingScale)*smooth(path);
      let y=pose?.y ?? landY*path;
      let x=pose?.x ?? landX*path;
      const halfHeight=(from.height*.49*scale+10)/zoom;
      const halfWidth=(from.width*scale*(descending ? .30 : .4+.39*bank)+10)/zoom;
      // Keep the feet clear above the surface, even during the clip's final dip.
      if(above){
        y=Math.min(y,Math.max(0,dy-halfHeight-radius));
      }else{
        x=side*Math.min(side*x,Math.max(0,side*dx-halfWidth-radius));
      }
      for(const other of neighbours){
        const rx=other.x-x, ry=other.y-y;
        const along=Math.abs(rx*other.sy-ry*other.sx);
        const across=rx*other.sx+ry*other.sy;
        const safe=other.r+Math.abs(nx)*halfWidth+Math.abs(ny)*halfHeight;
        const reach=other.r+Math.abs(ny)*halfWidth+Math.abs(nx)*halfHeight;
        const drift=Math.max(0,safe-across)*smooth((1.45-along/reach)/.45)*smooth(path/.18);
        other.body.style.translate=drift?other.sx*drift+'px '+other.sy*drift+'px':'';
      }
      // The camera initially trails the pilot, then settles on the planet's center.
      const follow = smooth(path);
      const panX = (halfW - view.left) * (1 - follow) + (startX + dx * path) * follow;
      const panY = (halfH - view.top) * (1 - follow) + (startY + dy * path) * follow;
      space!.style.transform = `translate(${halfW - view.left - panX * zoom}px, ${halfH - view.top - panY * zoom}px) scale(${zoom})`;
      
      
      character!.style.setProperty('--fly-x', x + 'px');
      character!.style.setProperty('--fly-y', y + 'px');
      // Keep the pilot in the foreground on takeoff, then let him recede to the surface.
      character!.style.setProperty('--pilot-scale', String(scale / zoom));
      stage.current?.style.setProperty('--slip', String(bank * intensity * .82));
      if (photoFlight) {
        stage.current?.style.setProperty('--photo-mix', String(smooth((t - .18) / .68)));
      } else if (world.id !== 'fitness' && routeLoad && !transferOpen && t >= .96) {
        transferOpen = true;
        journey.open(world, keyboard, intensity, routeLoad);
      }
      // Continue the zoom inside the live gallery as soon as the target is in view.
      if (t < 1 || (photoFlight && !routeReady && !routeFailed)) frame.current = requestAnimationFrame(fly);
      else arrive(false);
    }
    frame.current = requestAnimationFrame(fly);
  }

  return (
    <section ref={stage} id="services" aria-labelledby="lucidverse-heading" className="hero-section lv-stage"
      data-still={still ? '' : undefined} data-travel={destination} onPointerMove={pointerMove}
      onPointerLeave={() => { pilot.current?.removeAttribute('data-highlight'); }}>
      <OverviewDust intensity={covered ? 0 : intensity}/>
      <div ref={scene} className="lv-scene">
        <div ref={pilot} className="lv-pilot" data-arrival={arrival.phase}>
          {arrival.phase==='charging' && <span className="lv-charge" aria-hidden="true">
            {Array.from({length:42},(_,i)=><i key={i} style={{
              '--angle':(i*137.508)+'deg','--radius':(48+i%11*6)+'px',
              '--delay':(i%8*42)+'ms',left:(42+i*7%17)+'%',top:(31+i*11%35)+'%'
            } as CSSProperties}/>)}
          </span>}
          {(arrival.phase==='teleport' || (arrival.phase==='ready' && !still && arrivalBurst.current)) &&
            <span className="lv-afterglow" aria-hidden="true">
              {Array.from({length:18},(_,i)=><i key={i} style={{
                '--angle':(i*137.5)+'deg','--reach':(30+i%7*9)+'px','--delay':(i%5*.055)+'s'
              } as CSSProperties}/>)}
            </span>}
          <Guide className="lv-pilot-trigger" hint={welcoming ? greeting : tip>=0 && !destination ? guideTips[tip] : undefined}>
            {open => <LucidPilot hint={!open && !welcoming && tip>=0 && !destination} transmitting={arrival.phase==='teleport'} cursorLocked={open} still={Boolean(still)} />}
          </Guide>


        </div>
        {(['audio', 'film', 'photography'] as const).map(id => (
          <span key={id} className="lv-orbit-track" data-orbiter={id} aria-hidden="true" />
        ))}
        {worlds.map(world => (
          <Link className="lv-destination" key={world.id} data-world={world.id} to={world.path} onClick={event => travel(event, world)}
            onFocus={() => warmGallery(world.id)}
            onPointerEnter={event => {
              if (event.pointerType === 'mouse' && !travelling.current) {
                if (world.id !== 'websites') setOverviewHover(world.id);
                if (world.id !== 'websites' && world.id !== 'production' && world.id !== 'marketing') playOrbitCue('pop');
              }
              warmGallery(world.id);
            }}
            onPointerLeave={() => setOverviewHover()}
            onPointerCancel={() => setOverviewHover()}
            onWheel={() => { if (!travelling.current && world.id !== 'websites') setOverviewHover(world.id); }}
            onPointerDown={world.id === 'photography' ? warmPhotography : undefined}>
            <span className="lv-globe" aria-hidden="true"><span className="lv-globe-body"><PlanetSurface world={world.id} intensity={still || covered ? 0 : intensity} approaching={destination === world.id}/></span><span className="lv-ring"/>
              {world.id === 'marketing' && [0, 1, 2].map(i =>
                <span key={i} className="lv-satellite-orbit"><span className="lv-satellite"/></span>)}
              {world.id === 'websites' && <span className="lv-satellite-orbit">
                {['#ae5fff','#35f1cb','#ffa84e','#546bff','#ff539f','#91deff'].map((color,i)=>
                  <span key={color} className="lv-satellite" style={{'--start':(180-i*60)+'deg','--moon':color} as React.CSSProperties}/>)}
              </span>}
            </span>
            <span className="lv-world-label">{world.title}{world.id === 'about' && hostOnline && <small className="lv-host-online">● Louis online</small>}</span>
          </Link>
        ))}
        <a className="lv-destination" data-world="fitness" href="https://fitness.louislucid.com/"
          onClick={event => travel(event, { id: 'fitness', path: event.currentTarget.href })}
          onPointerEnter={event => { if (event.pointerType === 'mouse') playOrbitCue('pop'); }}>
          <span className="lv-globe" aria-hidden="true"><span className="lv-globe-body">
            {createElement('lucid-fitness', { key: still ? 'poster' : 'live', mode: still ? 'poster' : 'auto' },
              <img src="/fitness-galaxy/galaxy.webp" alt="" />)}
          </span></span>
          <span className="lv-world-label">Fitness Galaxy</span>
        </a>
      </div>
      {destination && <div className="lv-slipstream" aria-hidden="true">
        {Array.from({ length: 30 }, (_, i) => <i key={i} style={{
          '--angle': (i * 137.508) + 'deg', '--offset': -(i % 13) * .071 + 's', '--streak': (3 + i % 8) + 'vmax',
        } as CSSProperties}/>)}
      </div>}
      {destination && <button type="button" className="lv-skip-flight" onClick={() => skipFlight.current?.()}>Skip flight</button>}
      <div className="lv-caption">
        <svg width="0" height="0" aria-hidden="true" focusable="false" style={{position:'absolute'}}>
          <defs><filter id="lucid-glass-rim" x="-35%" y="-35%" width="170%" height="170%">
            <feTurbulence type="fractalNoise" baseFrequency=".019 .036" numOctaves="1" seed="7" result="glass"/>
            <feDisplacementMap in="SourceGraphic" in2="glass" scale="12" xChannelSelector="R" yChannelSelector="G"/>
          </filter></defs>
        </svg>
        <h1 id="lucidverse-heading" className="hero-headline">Welcome to the <em className="lv-spectrum"><span className="sr-only">LUCIDVERSE</span>{Array.from("LUCIDVERSE",(letter,i)=><span aria-hidden="true" data-letter={letter} key={i}>{letter}</span>)}</em></h1>
        <p id="lucidverse-controls">Click to choose your planet</p>
      </div>
    </section>
  );
}
