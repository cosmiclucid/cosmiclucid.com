import { setOverviewHover } from './experienceSound';
import {leavePlanet} from './planetTeleport';
import { projectTrack, studioTracks, studioView } from './studioOrbits';
import { playAccent, playOrbitCue } from './experienceSound';
import { warmGallery, warmPhotography } from './warmPhotography';
import { useLayoutEffect, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type PointerEvent as ReactPointerEvent, type ComponentProps } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { createPortal } from 'react-dom';
import { Link, useNavigate } from 'react-router-dom';
import { useLanguage, translate } from '../i18n/LanguageProvider';
import { worlds, worldPoster, prepareWorld, type World } from './planetWorlds';
import { useHudZoomSlot } from './LucidHud';
import { preparePhotoOrbitArrival } from './photoOrbitArrival';
import { PlanetSurface } from './PlanetSurface';
import '../styles/planet-navigation.css';

type Id = World['id'];
type ReturnFlight = { from: Id; bounds: DOMRect; surface: HTMLCanvasElement; filter: string; neighbours: Map<string, {bounds:DOMRect; opacity:number}> };
let pendingReturn: ReturnFlight | undefined;
// The top HUD keeps one continuous order, including on the studio moons.
const hudIds: readonly Id[] = ['production','audio','film','photography','marketing','websites','about'];
const hudWorlds = hudIds.map(id => worlds.find(world => world.id === id)!);
const studioRing = ['audio', 'film', 'photography'].map(id => worlds.find(world => world.id === id)!);
function navigationOrder(id?: Id) {
  const index = studioRing.findIndex(world => world.id === id);
  if (index < 0) return worlds;
  return [studioRing[index], studioRing[(index+1)%3],
    ...worlds.filter(world => !studioRing.includes(world)), studioRing[(index+2)%3]];
}

type FlightLinkProps = Omit<ComponentProps<typeof Link>, 'from' | 'to'> & {
  from?: Id; to: World; animate?: boolean; children: ReactNode;
};

function FlightLink({ from, to, children, onClick, animate = true, ...props }: FlightLinkProps) {
  const navigate = useNavigate();
  const [flying, setFlying] = useState(false);
  const mounted = useRef(false);
  const busy = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const forward = (hudWorlds.indexOf(to) - hudWorlds.findIndex(w => w.id === from) + hudWorlds.length) % hudWorlds.length <= hudWorlds.length / 2;
  return <><Link {...props} data-flight-link="" to={to.path} onPointerEnter={e => { props.onPointerEnter?.(e); if (e.pointerType === 'mouse' && from !== to.id && !busy.current) playOrbitCue('pop'); warmGallery(to.id); void prepareWorld(to).catch(() => {}); }} onFocus={e => { props.onFocus?.(e); void prepareWorld(to).catch(() => {}); }} onClick={async e => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
    onClick?.(e);
    if (e.defaultPrevented) return;
    e.preventDefault();
    if (from === to.id || busy.current || document.querySelector('louis-float[data-departing]')) return;
    busy.current = true;
    const link = e.currentTarget;
    const keyboardInput = e.detail === 0;
    const fly = animate && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    const gallery = ['audio', 'photography', 'film'].includes(to.id);
    warmGallery(to.id);
    const ready = prepareWorld(to).catch(() => undefined);
    if (fly) {
      await leavePlanet();
      if (!mounted.current || !link.isConnected) return;
      playAccent('flight');
    }
    if (!from) {
      navigate(to.path, {state:{planetTeleport:fly}});
      busy.current=false;
      return;
    }
    if (fly && to.id === 'production' && ['photography', 'film', 'audio'].includes(from)) {
      const globe = document.querySelector<HTMLCanvasElement>('.photo-orbit__planet > canvas');
      if (globe) {
        const gallery = globe.closest<HTMLElement>('.photo-orbit__stage')!;
        const box = gallery.getBoundingClientRect();
        const planet = globe.getBoundingClientRect();
        const origin = (planet.left + planet.width/2 - box.left)+'px '+(planet.top + planet.height/2 - box.top)+'px';
        const retreat = gallery.animate([
          {transformOrigin:origin, transform:'scale(1)'},
          {transformOrigin:origin, transform:'scale(.42)'}
        ], {duration:1850, easing:'cubic-bezier(.36,0,.24,1)', fill:'forwards'});
        const ink = gallery.querySelectorAll('.photo-orbit__surface,.photo-orbit__print,.photo-orbit__region-heading,.film-card-lights,.photo-orbit__lights');
        const fades = Array.from(ink, el => el.animate([{opacity:getComputedStyle(el).opacity},{opacity:0}],{duration:320,fill:'forwards'}));
        try {
          await Promise.all([ready, new Promise(resolve => setTimeout(resolve,340))]);
          if (!mounted.current || !globe.isConnected) return;
          const skin = document.createElement('canvas');
          skin.width = globe.width; skin.height = globe.height;
          skin.getContext('2d')?.drawImage(globe,0,0);
          const neighbours = new Map<string, {bounds:DOMRect; opacity:number}>();
          gallery.querySelectorAll<HTMLElement>('.nearby-planets a[data-body]').forEach(link => {
            const body = link.querySelector('span')!;
            neighbours.set(link.dataset.body!, { bounds:body.getBoundingClientRect(), opacity:Number(getComputedStyle(link.parentElement!).opacity) });
          });
          pendingReturn = { neighbours, from, bounds: globe.getBoundingClientRect(), surface: skin, filter:getComputedStyle(globe.parentElement!).filter };
          navigate(to.path,{state:{planetTeleport:fly}});
          window.scrollTo({top:0,behavior:'instant'});
        } finally {
          if (!pendingReturn) {retreat.cancel(); fades.forEach(fade=>fade.cancel());}
          busy.current = false;
        }
        return;
      }
    }
    if (fly && gallery && link.closest('.studio-stage, .nearby-planets')) {
      const body = link.querySelector('canvas') ?? link.querySelector('img') ?? link;
      const scene = link.closest<HTMLElement>('.studio-stage, .photo-orbit__stage');
      const keyboard = keyboardInput;
      let flight: Animation | undefined;
      const defocus: Animation[] = [];
      const background = Array.from(scene?.querySelectorAll<HTMLElement>('.studio-moon,.studio-sun,.nearby-planets a,.photo-orbit__planet') ?? []).filter(el => el !== link);
      const blurOf = (filter:string) => Number(filter.match(/blur\(([\d.]+)px\)/)?.[1] ?? 0);
      try {
        for (const el of background) {
          const style = getComputedStyle(el);
          const base = style.filter.replace(/blur\([^)]*\)/g,'').replace('none','').trim();
          defocus.push(el.animate([
            {opacity:style.opacity,filter:(base+' blur('+blurOf(style.filter)+'px)').trim()},
            {opacity:0,filter:(base+' blur(4px)').trim()}
          ],{duration:2250,easing:'ease-in-out',fill:'forwards'}));
        }
        if (scene) {
          const box = body.getBoundingClientRect();
          const stage = scene.getBoundingClientRect();
          const cx = box.left + box.width / 2, cy = box.top + box.height / 2;
          const scale = Math.max(1.2, Math.min(4, innerHeight * .42 / box.width));
          scene.style.transformOrigin = (cx-stage.left)+'px '+(cy-stage.top)+'px';
          scene.dataset.flying = 'true';
          flight = scene.animate([
            { transform: 'translate(0,0) scale(1)' },
            { transform: `translate(${innerWidth/2-cx}px,${innerHeight*.52-cy}px) scale(${scale})` }
          ], { duration: 1600, easing: 'cubic-bezier(.42,0,.24,1)', fill: 'forwards' });
        }
        // Sample the moving planet midway; the destination continues from these exact bounds.
        await Promise.all([ready, new Promise(resolve => setTimeout(resolve, 720))]);
        if (!mounted.current) return;
        const bounds = body.getBoundingClientRect();
        const neighbours = new Map<string,DOMRect>();
        const focus = new Map<string,{opacity:number; blur:number}>();
        background.forEach(el => {
          const id = el.dataset.body ?? el.dataset.world ?? (el.classList.contains('photo-orbit__planet') ? from : 'production');
          if (id === to.id) return;
          const disc = el.matches('.studio-moon,.nearby-planets a') ? el.querySelector('span') : el;
          if (disc) neighbours.set(id,disc.getBoundingClientRect());
          const style = getComputedStyle(el);
          const layer = el.closest('.nearby-planets');
          focus.set(id,{opacity:Number(style.opacity)*(layer ? Number(getComputedStyle(layer).opacity) : 1), blur:blurOf(style.filter)});

        });
        const token = preparePhotoOrbitArrival({ x: bounds.left + bounds.width/2, y: bounds.top + bounds.height/2,
          diameter: bounds.width, keyboard, neighbours, focus, surface: body instanceof HTMLCanvasElement && body.dataset.ready ? body : undefined });
        window.scrollTo({top:0,behavior:'instant'});
        navigate(to.path,{state:{planetTeleport:fly,photoArrivalToken:token}});
      } catch {
        if (mounted.current) navigate(to.path,{state:{planetTeleport:fly}});
      } finally {
        flight?.cancel();
        defocus.forEach(animation=>animation.cancel());
        if(scene)delete scene.dataset.flying;
        busy.current = false;
      }
      return;
    }
    setFlying(fly);
    await Promise.all([ready, new Promise(resolve => setTimeout(resolve, fly ? (gallery ? 760 : 1500) : 0))]);
    if (mounted.current) {
      const image = document.querySelector<HTMLImageElement>('.orbit-flight .orbit-target');
      const target = image?.getBoundingClientRect();
      let surface: HTMLCanvasElement | undefined;
      if (gallery && image?.naturalWidth) {
        surface = document.createElement('canvas');
        surface.width = image.naturalWidth;
        surface.height = image.naturalHeight;
        surface.getContext('2d')?.drawImage(image, 0, 0);
      }
      const token = fly && gallery && target ? preparePhotoOrbitArrival({
        x: target.left + target.width / 2, y: target.top + target.height / 2,
        diameter: target.width, keyboard: keyboardInput, surface,
      }) : undefined;
      const overlay = document.querySelector('.orbit-flight');
      const veil = fly && !token && overlay ? overlay.cloneNode(true) as HTMLElement : null;
      if (veil) {
        veil.setAttribute('aria-hidden', 'true');
        veil.style.pointerEvents = 'none';
        document.body.appendChild(veil);
        for (const animation of veil.getAnimations({subtree:true})) animation.finish();
      }
      setFlying(false);
      navigate(to.path, {state: {planetTeleport:fly,photoArrivalToken: token}});
      window.scrollTo({top:0, behavior:'instant'});
      if (veil) requestAnimationFrame(() => requestAnimationFrame(() => {
        const reveal = veil.animate([{opacity:1}, {opacity:0}], {duration:420, easing:'ease-out', fill:'forwards'});
        reveal.finished.finally(() => veil.remove());
      }));
    }
    busy.current = false;
  }}>{children}</Link>{flying && from && createPortal(<div className="orbit-flight" role="status" style={{'--direction':forward ? 1 : -1} as CSSProperties}>
    <img className="orbit-depart" src={worldPoster(from)} alt="" />
    <img className="orbit-target" src={worldPoster(to.id)} alt="" />
    <span>{to.title}</span>
  </div>,document.body)}</>;
}

export function MeetLouisLink({from, animate, children, className}: Pick<FlightLinkProps,'from'|'animate'|'children'|'className'>) {
  return <FlightLink from={from} animate={animate} className={className} to={worlds.find(world=>world.id==='about')!}>{children}</FlightLink>;
}

const compactNames: Record<Id, string> = {
  marketing: 'Social', websites: 'Web', photography: 'Photo', production: 'Studio', film: 'Film', audio: 'Audio', about: 'Louis',
};

export function PlanetNavigation({ id, animate, focusId=id }: { id?: Id; animate: boolean; focusId?: Id }) {
  const { language } = useLanguage();
  const rail = useRef<HTMLDivElement>(null);
  const order = hudWorlds;
  const initial = Math.max(0, order.findIndex(world => world.id === focusId));
  const [frontIndex, setFrontIndex] = useState(initial);
  const position = useRef(initial);
  const target = useRef(initial);
  const frame = useRef(0);
  const drag = useRef<{id:number;x:number;y:number;start:number;moved:boolean;time:number;width:number} | null>(null);
  const suppressClick = useRef(false);
  const count = order.length;
  const wrap = (index:number) => ((index % count) + count) % count;
  // Only a change to the front planet affects focus, names, and the live region.
  // Keep the intermediate positions out of the React tree and out of layout.
  function rotate(value: number) {
    const strip=rail.current;
    if(!strip)return;
    if(Math.round(value)!==Math.round(position.current))setFrontIndex(wrap(Math.round(value)));
    position.current = value;
    for(let i=0;i<count;i++){
      const link=strip.children[i] as HTMLAnchorElement;
      const angle=(i-value)*Math.PI*2/count;
      const visibility=Math.max(0, Math.min(1, (Math.cos(angle)+.12)/1.12));
      const style=link.style;
      const hidden = !visibility;
      if (hidden && style.visibility === 'hidden') continue;
      if (link.dataset.hidden !== String(hidden)) link.dataset.hidden = String(hidden);
      style.visibility=hidden?'hidden':'visible';
      style.pointerEvents=visibility>.20?'auto':'none';
      style.opacity=String(visibility);
      style.zIndex=String(Math.round(100*visibility));
      if(!visibility)continue;
      style.setProperty('--orbit-x',41*Math.sin(angle)+'%');
      style.setProperty('--scale',String(.54+.46*visibility));
      style.setProperty('--recede',(1-visibility)*10+'px');
      style.setProperty('--softness',(1-visibility)**2*1.5+'px');
    }
  }
  useLayoutEffect(()=>{rotate(position.current);},[]);
  function stop() {
    cancelAnimationFrame(frame.current);
    frame.current=0;
  }
  // One monotonic curve for the entire orbit. A new gesture takes over at
  // the displayed position, even when crossing the last/first planet seam.
  function settle(end:number) {
    stop();
    target.current=end;
    const start=position.current;
    const began=performance.now();
    const duration=animate && !matchMedia('(prefers-reduced-motion: reduce)').matches
      ? Math.min(380,140+Math.abs(end-start)*180) : 0;
    function tick(now:number) {
      const t=duration?Math.min(1,Math.max(0,(now-began)/duration)):1;
      rotate(end+(start-end)*(1-t)**3);
      if(t<1)frame.current=requestAnimationFrame(tick);
      else frame.current=0;
    }
    if(Math.abs(end-start)<.001 || !duration)tick(began+duration);
    else frame.current=requestAnimationFrame(tick);
  }
  function step(direction:number) {
    settle(target.current+direction);
  }
  function centerWorld(index:number) {
    settle(index+Math.round((position.current-index)/count)*count);
  }
  useEffect(() => {
    if (rail.current?.contains(document.activeElement) && document.activeElement instanceof HTMLAnchorElement) {
      rail.current.querySelectorAll('a')[frontIndex]?.focus({ preventScroll: true });
    }
  }, [frontIndex]);

  useEffect(()=>{
    const strip=rail.current!;
    let total=0, lastOrbitWheel=-Infinity, orbitWheelConsumed=false;
    function wheel(event:WheelEvent){
      if(event.ctrlKey||event.metaKey||drag.current)return;
      const horizontal=Math.abs(event.deltaX)>Math.abs(event.deltaY);
      const delta=horizontal?event.deltaX:event.deltaY;
      if(!delta)return;
      event.preventDefault();
      const now=performance.now();
      if(now-lastOrbitWheel>180){total=0;orbitWheelConsumed=false;}
      lastOrbitWheel=now;
      // Ignore the trackpad's momentum tail, so one swipe advances one planet.
      if(orbitWheelConsumed)return;
      total+=delta*(event.deltaMode===1?18:event.deltaMode===2?110:1);
      if(Math.abs(total)<(horizontal?32:16))return;
      orbitWheelConsumed=true;
      step(Math.sign(total));
    }
    strip.addEventListener('wheel',wheel,{passive:false});
    return ()=>{stop();strip.removeEventListener('wheel',wheel);};
  },[animate]);

  function move(event:ReactPointerEvent<HTMLDivElement>){
    const gesture=drag.current;
    if(!gesture || gesture.id!==event.pointerId)return;
    const dx=event.clientX-gesture.x;
    if(!gesture.moved){
      if(Math.hypot(dx,event.clientY-gesture.y)<6)return;
      suppressClick.current=true;
      if(Math.abs(dx)<Math.abs(event.clientY-gesture.y)){drag.current=null;return;}
      gesture.moved=true;
      stop();
      gesture.start=position.current;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    const distance=Math.max(58,gesture.width*.32);
    const origin=Math.round(gesture.start);
    rotate(Math.max(origin-1,Math.min(origin+1,gesture.start-dx/distance)));
  }
  function release(event:ReactPointerEvent<HTMLDivElement>){
    const gesture=drag.current;
    if(!gesture || gesture.id!==event.pointerId)return;
    drag.current=null;
    if(!gesture.moved)return;
    const dx=gesture.x-event.clientX;
    const speed=Math.abs(dx)/Math.max(1,event.timeStamp-gesture.time);
    const commit=event.type==='pointerup' && (Math.abs(dx)>=Math.max(26,gesture.width*.115) ||
      (Math.abs(dx)>=17 && speed>.35));
    settle(Math.round(gesture.start)+(commit?Math.sign(dx):0));
  }

  return <nav className="world-nav" aria-label="Lucidverse" data-motion={animate} onKeyDown={event => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    step(event.key === 'ArrowRight' ? 1 : -1);
  }}>
    <button className="world-nav__arrow" type="button" aria-label={translate('Previous planet', language)}
      onClick={() => step(-1)}><ChevronLeft aria-hidden="true" size={16}/></button>
    <div className="world-nav__orbit" ref={rail}
      onPointerDown={event => {
        if (!event.isPrimary || event.button !== 0) return;

        suppressClick.current = false;
        drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, start: position.current, time:event.timeStamp, moved: false, width:event.currentTarget.clientWidth };
      }}
      onPointerMove={move} onPointerUp={release} onPointerCancel={release}
      onLostPointerCapture={event => { if (event.target === event.currentTarget) release(event); }}
      onPointerLeave={event => { if (!drag.current?.moved) release(event); }}
      onDragStart={event => event.preventDefault()}
      onClickCapture={event => {
        if (suppressClick.current && event.detail > 0) {
          event.preventDefault(); event.stopPropagation(); suppressClick.current = false;
        }
      }}>
      {order.map((world, index) => {
        const title = translate(world.title, language);
        const front = frontIndex === index;
        return <FlightLink key={world.id} from={id} to={world} animate={animate}
          className="world-nav__planet" data-front={front}
          onClick={() => centerWorld(index)}
          tabIndex={front ? 0 : -1} draggable={false} title={title} aria-label={title}
          aria-current={world.id === id ? 'page' : undefined}>
          <img src={world.id==='about' || world.id==='websites' ? worldPoster(world.id) : `/lucidverse/navigation/${world.id}.webp`} alt="" width="34" height="34" draggable={false}/>
          <span className="world-nav__name">{title}</span>
          <span className="world-nav__short" aria-hidden="true">{translate(compactNames[world.id], language)}</span>
        </FlightLink>;
      })}
    </div>
    <button className="world-nav__arrow" type="button" aria-label={translate('Next planet', language)}
      onClick={() => step(1)}><ChevronRight aria-hidden="true" size={16}/></button>
    <span className="world-nav__announcement" aria-live="polite" aria-atomic="true">{translate(order[frontIndex].title, language)}</span>
  </nav>;
}

const nearZoom = Math.log(.45);
const farZoom = Math.log(1.35);
function zoomPercent(logDistance: number) {
  return Math.round(100 * (farZoom - logDistance) / (farZoom - nearZoom));
}

export function ProductionPlanets({ intensity }: { intensity: number }) {
  useEffect(()=>()=>setOverviewHover(),[]);
  const [camera, setCamera] = useState(() => ({ yaw: studioView.yaw, pitch: studioView.pitch, distance: studioView.distance }));
  const hud = useHudZoomSlot();
  const zoom = useRef({ position: Math.log(camera.distance), target: Math.log(camera.distance), velocity: 0, frame: 0, last: 0 });
  useEffect(() => () => cancelAnimationFrame(zoom.current.frame), []);
  const [requestedZoom, setRequestedZoom] = useState(zoomPercent(Math.log(camera.distance)));
  function dolly(factor: number) {
    glideTo(zoom.current.target + Math.log(factor));
  }
  function glideTo(logDistance: number) {
    const motion = zoom.current;
    motion.target = Math.max(nearZoom, Math.min(farZoom, logDistance));
    setRequestedZoom(zoomPercent(motion.target));
    if (motion.frame) return;
    motion.last = performance.now();
    function advance(now: number) {
      motion.frame = 0;
      if (stage.current?.dataset.flying) return;
      const dt = Math.min(.05, (now - motion.last) / 1000);
      motion.last = now;
      // Exact critically damped spring in log-distance keeps pinch speed proportional.
      const offset = motion.position - motion.target;
      const slope = motion.velocity + 20 * offset;
      const decay = Math.exp(-20 * dt);
      motion.position = motion.target + (offset + slope * dt) * decay;
      motion.velocity = (motion.velocity - 20 * slope * dt) * decay;
      if (Math.abs(motion.position - motion.target) < .00015 && Math.abs(motion.velocity) < .002) {
        motion.position = motion.target;
        motion.velocity = 0;
      } else {
        motion.frame = requestAnimationFrame(advance);
      }
      const distance = Math.exp(motion.position);
      setCamera(view => ({ ...view, distance }));
    }
    motion.frame = requestAnimationFrame(advance);
  }
  const drag = useRef<{ x: number; y: number; id: number }>(undefined);
  const moved = useRef(false);
  // The paths move with camera changes, never with the orbit clock.
  const paths = useMemo(() => studioTracks.map(track => {
    const points = Array.from({length: 120}, (_, i) => projectTrack(track, i * Math.PI / 60, camera));
    return <polygon key={track.id} points={points.map(p => p.x + ',' + p.y).join(' ')} />;
  }), [camera]);
  const [time, setTime] = useState(studioView.time);
  useLayoutEffect(() => { Object.assign(studioView, camera, {time}); }, [camera, time]);
  const paused = useRef(false);
  useEffect(() => {
    const node = stage.current;
    if (!intensity || !node) return;
    let last = performance.now();
    let timer: number | undefined;
    const advance = () => {
      const now = performance.now();
      if (!paused.current && !node.dataset.flying && !document.hidden)
        setTime(t => t + Math.min(.12,(now-last)/1000));
      last = now;
    };
    const observer = new IntersectionObserver(([entry]) => {
      clearInterval(timer);
      if (!entry.isIntersecting) return;
      last = performance.now();
      timer = window.setInterval(advance, 66);
    });
    observer.observe(node);
    return () => { observer.disconnect(); clearInterval(timer); };
  }, [intensity]);
  function rotate(dx: number, dy: number) {
    setCamera(view => ({ ...view, yaw: view.yaw + dx, pitch: Math.max(-1.25, Math.min(1.25, view.pitch + dy)) }));
  }
  const stage = useRef<HTMLDivElement>(null);
  const returnFlight = useRef(pendingReturn);
  useLayoutEffect(() => {
    const trip = returnFlight.current;
    pendingReturn = undefined;
    const node = stage.current;
    const moon = node?.querySelector<HTMLElement>(`.studio-moon[data-world="${trip?.from}"] span`);
    if (!trip || !moon || !node) return;
    const target = moon.getBoundingClientRect(), origin = node.getBoundingClientRect();
    const cx = target.left + target.width/2, cy = target.top + target.height/2;
    const dx = trip.bounds.left + trip.bounds.width/2 - cx;
    const dy = trip.bounds.top + trip.bounds.height/2 - cy;
    const zoom = trip.bounds.width / target.width;
    // Place distant bodies deeper in the opening view. The departure planet
    // stays at its measured size while its neighbours enter at a smaller scale.
    const neighbours = Array.from(node.querySelectorAll<HTMLElement>('.studio-sun,.studio-moon'))
      .filter(body => !body.contains(moon))
      .flatMap(body => {
        const rect = (body.querySelector('span') ?? body).getBoundingClientRect();
        const previous = trip.neighbours.get(body.dataset.world ?? 'production');
        const px = previous ? previous.bounds.left + previous.bounds.width/2 : cx + dx;
        const py = previous ? previous.bounds.top + previous.bounds.height/2 : cy + dy;
        const x = cx + (px-cx-dx)/zoom - rect.left - rect.width/2;
        const y = cy + (py-cy-dy)/zoom - rect.top - rect.height/2;
        const scale = previous ? previous.bounds.width / (rect.width * zoom) : 1/zoom;
        // The planet already has a centering transform. Add displacement and scale
        // after that transform so the first frame matches its gallery projection.
        const base = getComputedStyle(body).transform;
        const opacity = previous?.opacity ?? 0;
        const soft = {opacity, filter:`blur(${4*(1-opacity)}px)`};
        return [
          body.animate([
            {transform:`translate(${x}px,${y}px) ${base} scale(${scale})`},
            {transform:base}
          ],{duration:1550,easing:'cubic-bezier(.22,.38,.18,1)'}),
          body.animate([
            {...soft,offset:0}, {...soft,offset:.30,easing:'ease-in-out'},
            {opacity:1,filter:'blur(0px)'}
          ],{duration:1550})
        ];
      });
    const skin = trip.surface;
    skin.style.cssText = 'position:absolute;inset:0;pointer-events:none';
    skin.style.filter = trip.filter;
    moon.append(skin);
    node.dataset.returning = '';
    paused.current = true;
    node.style.transformOrigin = (cx-origin.left)+'px '+(cy-origin.top)+'px';
    const flight = node.animate([{transform:`translate(${dx}px,${dy}px) scale(${zoom})`},
      {transform:'translate(0,0) scale(1)'}], {duration:1550,easing:'cubic-bezier(.22,.38,.18,1)'});
    const dissolve = skin.animate([{opacity:1,offset:0},{opacity:1,offset:.24},{opacity:0,offset:1}],{duration:1350,fill:'forwards'});
    function finish() { skin.remove(); delete node!.dataset.returning; paused.current = false; }
    flight.onfinish = finish;
    return () => { flight.cancel(); dissolve.cancel(); neighbours.forEach(animation=>animation.cancel()); finish(); };
  }, []);
  useEffect(() => {
    const node = stage.current!;
    function wheel(event: WheelEvent) {
      event.preventDefault();
      const unit = event.deltaMode === 1 ? 16 : 1;
      dolly(Math.exp(Math.max(-.35,Math.min(.35,event.deltaY * unit * (event.ctrlKey ? .009 : .0015)))));
      if (event.deltaX) rotate(-event.deltaX * unit * .004, 0);
    }
    let span = 0;
    function pinch(event: TouchEvent) {
      if (event.touches.length !== 2) { span = 0; return; }
      event.preventDefault();
      drag.current = undefined;
      moved.current = true;
      const [a,b] = Array.from(event.touches);
      const next = Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);
      if (next && span) dolly(span / next);
      span = next;
    }
    const gestures = ['touchstart','touchmove','touchend','touchcancel'] as const;
    for (const type of gestures) node.addEventListener(type,pinch,{passive:false});
    node.addEventListener('wheel', wheel, { passive: false });
    return () => {
      node.removeEventListener('wheel',wheel);
      for (const type of gestures) node.removeEventListener(type,pinch);
    };
  }, []);
  return <section className="studio-system" aria-label="Star System One">
    {hud && createPortal(<>
      <button aria-label="Zoom in" onClick={() => dolly(1/1.15)}>+</button>
      <label className="studio-zoom-fader">
        <span>Zoom</span><output>{zoomPercent(Math.log(camera.distance))}%</output>
        <input aria-label="Zoom" dir="rtl" type="range" min="0" max="100" value={requestedZoom}
          aria-valuetext={requestedZoom + '%'} style={{'--level': requestedZoom+'%'} as CSSProperties}
          onChange={event => glideTo(farZoom - Number(event.target.value)/100 * (farZoom-nearZoom))}/>
      </label>
      <button aria-label="Zoom out" onClick={() => dolly(1.15)}>−</button>
      <button aria-label="Reset view" onClick={() => { setCamera(view => ({...view,yaw:-.12,pitch:.44})); glideTo(0); }}>↺</button>
    </>, hud)}
    <h1><small>Star System One</small>Audiovisual Production</h1>
    <div ref={stage} className="studio-stage" tabIndex={0} aria-label="Orbit Star System One"
      onKeyDown={e => {
        if (['+', '=', '-'].includes(e.key)) { e.preventDefault(); dolly(e.key === '-' ? 1.15 : 1/1.15); return; }
        if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)) return;
        e.preventDefault();
        rotate(e.key === 'ArrowLeft' ? -.12 : e.key === 'ArrowRight' ? .12 : 0,
          e.key === 'ArrowUp' ? .09 : e.key === 'ArrowDown' ? -.09 : 0);
      }}
      onPointerDown={e => {
        if (!e.isPrimary || e.button !== 0) return;
        moved.current = false;
        drag.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
      }}
      onPointerMove={e => {
        const last = drag.current;
        if (!last || last.id !== e.pointerId || !e.buttons) return;
        const dx = e.clientX - last.x, dy = e.clientY - last.y;
        if (!moved.current && Math.hypot(dx,dy) < 5) return;
        moved.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        rotate(dx * .008, dy * .006);
        last.x = e.clientX; last.y = e.clientY;
      }}
      onPointerUp={() => { drag.current = undefined; }}
      onPointerCancel={() => { drag.current = undefined; }}
      onClickCapture={e => { if (moved.current && e.detail) { e.preventDefault(); e.stopPropagation(); } }}>
    <svg className="studio-tracks" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      {paths}
    </svg>
    <div className="studio-sun"
      onPointerEnter={()=>setOverviewHover('production')}
      onPointerDown={()=>setOverviewHover('production')}
      onPointerLeave={()=>setOverviewHover()}
      onPointerCancel={()=>setOverviewHover()}
      onPointerUp={e=>{if(e.pointerType!=='mouse')setOverviewHover();}}
      data-motion={intensity > 0} style={{transform: `translate(-50%,-50%) scale(${1/camera.distance})`}}><PlanetSurface world="production" intensity={intensity} /></div>
    <nav aria-label="Audiovisual Production">
      {studioTracks.map(track => {
        const {id} = track;
        const world = worlds.find(item => item.id === id)!;
        const position = projectTrack(track, track.phase + time * track.speed, camera);
        return <FlightLink key={id} from="production" to={world} draggable={false} className="studio-moon" data-world={id}
          onPointerEnter={() => { paused.current = true; if (id === 'photography') warmPhotography(); }} onPointerLeave={() => { paused.current = false; }}
          onFocus={() => { paused.current = true; if (id === 'photography') warmPhotography(); }} onBlur={() => { paused.current = false; }}
          style={{left: position.x + '%', top: position.y + '%',
            transform: `translate(-50%,-50%) scale(${position.scale})`, zIndex: position.depth > 0 ? 3 : 1}}>
          <span style={{ backgroundImage: `url(${worldPoster(id)})` }}><PlanetSurface world={id} intensity={intensity} /></span>
          <b>{world.title}</b>
        </FlightLink>;
      })}
    </nav>
    </div>
  </section>;
}

export function NearbyPlanets({ id, intensity, visible = false }: { id: Id; intensity: number; visible?: boolean }) {
  const sun = worlds.find(world => world.id === 'production')!;
  return <div className="nearby-planets" hidden={!visible}>{[-1,1].map(offset => {
    const order = navigationOrder(id);
    const world = order[(order.findIndex(w => w.id === id) + offset + order.length) % order.length];
    return <FlightLink key={world.id} from={id} to={world} data-body={world.id}><span style={{backgroundImage:`url(${worldPoster(world.id)})`}}>
      <PlanetSurface world={world.id} intensity={intensity} />
    </span><b>{world.title}</b></FlightLink>;
  })}
    <FlightLink className="nearby-sun" data-body="production" from={id} to={sun} animate={intensity > 0}
      aria-label="Audiovisual Production – Star System One">
      <span aria-hidden="true"/><b>{sun.title}</b>
    </FlightLink>
  </div>;
}
