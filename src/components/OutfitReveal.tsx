import {outfitFluid} from './outfitFluid';
import {setOutfitWave} from './experienceSound';
import {useEffect, useRef} from 'react';
import {useLanguage} from '../i18n/LanguageProvider';
import './OutfitReveal.css';

const labels = {
  en: 'Louis Kuschnir · Swipe or press to reveal the sunglasses and gold chains',
  de: 'Louis Kuschnir · Streichen oder drücken, um Brille und Goldketten zu zeigen',
  es: 'Louis Kuschnir · Desliza o pulsa para ver las gafas y las cadenas de oro',
  ru: 'Louis Kuschnir · Проведи или нажми, чтобы увидеть очки и золотые цепочки',
};

// Fluid coordinates use image height as the unit. The standing pose is off-center.
const crops={
  contact:{base:'contact/hemd',reveal:'contact/brille',width:933,height:1686,eyeX:.268,eye:.098,span:.19,radius:.114},
  frontal:{base:'louis-hemd-ganzkoerper',reveal:'louis-brille-ganzkoerper',width:933,height:1685,eyeX:933/3370,eye:.093,span:.19,radius:.086},
  portrait:{base:'smile/hemd',reveal:'smile/brille',width:1254,height:1254,eyeX:.5,eye:.475,span:.66,radius:.20},
  ganzkoerper:{base:'smile/business',reveal:'smile/brille-ganzkoerper',width:933,height:1686,eyeX:.235,eye:.097,span:.19,radius:.114},
};

export function OutfitReveal({preview=false, fullBody=false, frontal=false, contact=false}:{contact?:boolean;preview?:boolean;fullBody?:boolean;frontal?:boolean}) {
  const shot=preview && !fullBody?'portrait':'ganzkoerper';
  const crop=crops[contact?'contact':frontal?'frontal':shot];
  const {language}=useLanguage();
  const root=useRef<HTMLSpanElement>(null);

  useEffect(()=>{
    const layer=root.current!;
    const control=layer.closest('button') ?? layer;
    const [shirt,glasses]=layer.querySelectorAll('img');
    const canvas=layer.querySelector('canvas')!;
    const context=canvas.getContext('2d');
    if(!context)return;
    const aspect=crop.width/crop.height;
    const fluid=outfitFluid(context,aspect);
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    const events=new AbortController();
    const options={signal:events.signal};
    const dialog=control.closest('dialog');
    const card=control.closest('.meet-marker');
    let frame=0,last=0,idleTimer=0,sweep=0,stillTimer=0;
    let visible=false,ready=false,dragged=false;
    let down:{x:number;y:number}|null=null;
    let stroke:{x:number;y:number;time:number}|null=null;
    function stopWave(){
      if(stroke)setOutfitWave(0);
      stroke=null;
    }
    const pending:{x:number;y:number;radius:number}[]=[];

    function wake(){
      if(ready && visible && !frame)frame=requestAnimationFrame(draw);
    }
    function scheduleHint(delay=8000+Math.random()*3500){
      clearTimeout(idleTimer);
      if(!visible || !ready || reduced.matches || document.hidden || down)return;
      idleTimer=window.setTimeout(()=>{
        if(document.querySelector('dialog[open]')!==dialog || card?.matches('[data-active=false]')){
          scheduleHint(2400);
          return;
        }
        sweep=performance.now();
        wake();
      },delay);
    }
    function reset(){
      stopWave();
      clearTimeout(idleTimer);
      clearTimeout(stillTimer);
      cancelAnimationFrame(frame);
      frame=last=sweep=0;
      pending.length=0;
      down=null;
      fluid.reset();
      delete layer.dataset.revealing;
    }
    function draw(now:number){
      frame=0;
      const dt=last?Math.min(.1,Math.max(.001,(now-last)/1000)):1/60;
      last=now;
      if(sweep){
        // Pass a small wave across the glasses, then let it drift away.
        const t=Math.max(0,(now-sweep)/1320);
        if(t<1){
          const u=t*t*(3-2*t);
          const x=crop.eyeX+crop.span*(u-.5);
          const y=crop.eye+.045*crop.span*Math.sin(2*Math.PI*t);
          const radius=Math.min(.75*crop.radius,crop.span*.38)*Math.sin(Math.PI*t)**.7;
          if(radius>.005)fluid.push(x,y,radius,dt);
        }
      }
      if(pending.length){
        if(reduced.matches)fluid.reset();
        const samples=reduced.matches?pending.slice(-1):pending;
        for(const sample of samples)fluid.push(sample.x,sample.y,sample.radius,dt/samples.length);
        pending.length=0;
      }
      if(!reduced.matches){
        const steps=Math.ceil(dt*60);
        for(let i=0;i<steps;i++)fluid.advance(dt/steps);
      }
      if(fluid.active){
        fluid.paint(shirt,glasses,reduced.matches?0:dt);
        layer.dataset.revealing=sweep?'hint':'pointer';
      }
      if(reduced.matches)return;
      if(fluid.active || (sweep && now-sweep<1320))wake();
      else {
        fluid.reset();
        last=sweep=0;
        delete layer.dataset.revealing;
        scheduleHint();
      }
    }
    function inject(x:number,y:number,radius:number){
      clearTimeout(idleTimer);
      clearTimeout(stillTimer);
      // A real stroke takes over the current wave without erasing its wake.
      if(sweep)fluid.breakPath();
      sweep=0;
      if(pending.length>=12)pending.shift();
      pending.push({x,y,radius});
      wake();
    }
    function point(e:PointerEvent){
      if(!e.isPrimary || (e.pointerType==='touch' && !down))return;
      if(down && Math.hypot(e.clientX-down.x,e.clientY-down.y)>7)dragged=true;
      const rect=canvas.getBoundingClientRect();
      if(!rect.height)return;
      const x=(e.clientX-rect.left)/rect.height;
      const y=(e.clientY-rect.top)/rect.height;
      const r=crop.radius*(e.pointerType==='touch' ? 1.12 : 1);
      if(visible && ready && fluid.covers(x,y)){
        if(stroke){
          const elapsed=e.timeStamp-stroke.time;
          const distance=Math.hypot(e.clientX-stroke.x,e.clientY-stroke.y);
          if(elapsed>0 && elapsed<160 && distance>.1)
            setOutfitWave(Math.min(1,distance/Math.max(4,elapsed)/1.15));
        }
        stroke={x:e.clientX,y:e.clientY,time:e.timeStamp};
      }else stopWave();
      if(x < -r || x>aspect+r || y < -r || y>1+r)return;
      inject(x,y,r);
    }
    function leave(){
      stopWave();
      fluid.breakPath();
      down=null;
      if(reduced.matches)reset();
      else if(!frame)scheduleHint();
    }
    control.addEventListener('pointerdown',e=>{
      if(!e.isPrimary)return;
      down={x:e.clientX,y:e.clientY};
      dragged=false;
      point(e);
    },options);
    control.addEventListener('pointermove',point,options);
    control.addEventListener('pointerleave',e=>{if(e.pointerType!=='touch')leave()},options);
    control.addEventListener('pointercancel',leave,options);
    control.addEventListener('pointerup',e=>{
      if(e.pointerType==='touch')stopWave();
      down=null;
      if(e.pointerType==='touch' && reduced.matches)stillTimer=window.setTimeout(reset,850);
      if(!frame)scheduleHint();
    },options);
    control.addEventListener('click',e=>{
      if(e.detail && dragged){e.stopImmediatePropagation();return;}
      if(preview){reset();scheduleHint();return;}
      if(!e.detail){
        fluid.breakPath();
        inject(crop.eyeX,crop.eye,crop.radius*1.35);
        if(reduced.matches)stillTimer=window.setTimeout(reset,1350);
      }
    },options);
    function restart(){
      reset();
      scheduleHint(2200);
    }
    const visibility=new IntersectionObserver(([entry])=>{
      visible=entry.isIntersecting && entry.intersectionRatio>=.38;
      if(!visible)reset();
      else if(pending.length)wake();
      else if(!frame)scheduleHint(2200);
    },{threshold:[0,.38]});
    visibility.observe(layer);
    dialog?.addEventListener('close',reset,options);
    window.addEventListener('blur',reset,options);
    window.addEventListener('focus',restart,options);
    document.addEventListener('visibilitychange',restart,options);
    reduced.addEventListener('change',restart,options);
    const resize=new ResizeObserver(()=>{
      if(!canvas.clientHeight)return;
      const h=Math.min(crop.height,Math.round(canvas.clientHeight*Math.min(devicePixelRatio,2)));
      if(canvas.height===h)return;
      canvas.width=Math.round(h*aspect);
      canvas.height=h;
      if(fluid.active)wake();
    });
    resize.observe(canvas);
    // Prepare the silhouette before scrolling. Reading the canvas pixels when
    // a portrait first approaches the viewport would stall the camera.
    function prepare(){
      if(events.signal.aborted)return;
      glasses.src=`/portraits/${crop.reveal}.webp`;
      Promise.all([shirt.decode(),glasses.decode()]).then(()=>{
        if(events.signal.aborted)return;
        fluid.prepare(shirt,glasses);
        ready=true;
        if(pending.length)wake();
        else scheduleHint(2200);
      }).catch(()=>{ /* The original shirt portrait remains visible. */ });
    }
    const warmup=dialog && !dialog.open ? new IntersectionObserver(([entry],observer)=>{
      if(!entry.isIntersecting)return;
      observer.disconnect();
      prepare();
    }) : null;
    if(warmup)warmup.observe(layer);
    else prepare();
    return ()=>{events.abort();warmup?.disconnect();visibility.disconnect();resize.disconnect();reset()};
  },[preview,crop]);
  const image=<span ref={root} className="outfit-layer" data-shot={shot} aria-hidden="true">
    <img src={`/portraits/${crop.base}.webp`} alt="" draggable={false} decoding="async"/>
    <img alt="" hidden/>
    <canvas/>
  </span>;
  return preview ? image : <button type="button" className="outfit-reveal" aria-label={labels[language]}>{image}</button>;
}
