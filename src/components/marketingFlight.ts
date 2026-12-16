import { getFxQuality } from '../hooks/fxQuality';
import {createMarketingGlass, projectGlass} from './marketingGlass';
import {drawLagoon, featherClouds, impactScroll, flightFrame, particleAlpha, prepareSeabed, ramp, softFocusPlate} from './solarLagoon';
import {createWaterSurface, maxWakes, sourceY, wakeLifetime, type Wake} from './lagoonWater';
import {createGoldDive, diveHandoff, diveEnd, diveLaunch, diveScrollPerSecond, matchDiveSphere} from './goldDive';
import {setOverviewHover, setLagoonSound, leaveLagoon, playStoneSplash} from './experienceSound';

const budgets = {
  high:     { dpr:1.35, pixels:1800000, glass:768, particles:1,   currentRows:140 },
  balanced: { dpr:1.18, pixels:1400000, glass:576, particles:.8,  currentRows:116 },
  low:      { dpr:1,    pixels:1050000, glass:416, particles:.58, currentRows:92 },
};

export function marketingFlight(host:HTMLElement, globe:HTMLCanvasElement, still:boolean, getIntensity:()=>number, goldTouch?:(x:number,y:number,speed:number)=>void) {
  const art=host.querySelector<HTMLCanvasElement>('.solar-art')!;
  const intro=host.querySelector<HTMLElement>('.glass-intro')!;
  const backdrop=art.parentElement!;
  const ctx=art.getContext('2d')!;
  const surface=host.querySelector<HTMLCanvasElement>('.solar-water')!;
  const lensBuffer=document.createElement('canvas');
  const dive=createGoldDive(playStoneSplash);
  const wakes:Wake[]=[];
  const events=new AbortController();
  const {signal}=events;
  const diveButton=host.querySelector<HTMLButtonElement>('.dive-button')!;
  const stops=Array.from(host.querySelectorAll<HTMLElement>('.glass-stop'));
  const touch=matchMedia('(pointer: coarse)').matches;
  const glass=still || touch?undefined:createMarketingGlass();
  const cards=Array.from(host.querySelectorAll<HTMLElement>('.sky-pass>div,.marketing-bubble'));
  const copy=cards.map(card=>Array.from(card.querySelectorAll<HTMLElement>("small,h2,p")));
  const sky=cards.filter(card=>!card.classList.contains('marketing-bubble'));
  const skyDepth=sky.map(()=>0);
  let firstLift=0;
  const companion=document.querySelector<HTMLElement>('.louis-companion');
  let lagoon:HTMLImageElement|null=null, ocean:HTMLImageElement|null=null;
  let orbit:HTMLCanvasElement|null=null, bed:HTMLCanvasElement|null=null, softOcean:HTMLCanvasElement|null=null;
  let water:ReturnType<typeof createWaterSurface>=null;
  let frame=0, guided=false, start=0, from=0, last=0, lastScroll=0, speed=0, scrollPending=true;
  let moving=false, density=1;
  let geometry:ReturnType<typeof positionCards>|undefined;
  let dimensions:ReturnType<typeof measure>|undefined;
  function measure(){
    const width=art.clientWidth,height=art.clientHeight;
    // The background covers the largest viewport. Use the same stable step
    // as the content tracks even while Safari collapses its toolbars.
    const step=intro.clientHeight || height;
    const finish=(stops.at(-1)!.getBoundingClientRect().bottom-host.getBoundingClientRect().top)/step;
    return {width,height,step,finish};
  }
  function load(file:string,ready:(image:HTMLImageElement)=>void){
    const image=new Image();
    image.decoding='async';
    image.onload=async()=>{
      // Decode the underwater plates before the first frame that needs them.
      try {await image.decode();} catch {if(!image.naturalWidth)return;}
      if(!signal.aborted){ready(image);schedule();}
    };
    image.src='/lucidverse/marketing-'+file;
  }
  load('orbit.jpg',image=>orbit=featherClouds(image));
  load('lagoon.jpg',image=>{
    lagoon=image;
    if(!still)water=createWaterSurface(surface,image);
  });
  load('open-ocean.webp',image=>{ocean=image;softOcean=softFocusPlate(image);});
  load('reef.jpg',image=>bed=prepareSeabed(image));

  function schedule(){if(!frame)frame=requestAnimationFrame(draw);}
  // Keep the normal scroll path passive. Only the guided dive needs to take
  // control of wheel momentum, and reversing immediately hands control back.
  let wheelTime=0;
  window.addEventListener('wheel',()=>{if(!guided)wheelTime=performance.now();},{signal,passive:true});
  function steer(e:WheelEvent){
    const gap=performance.now()-wheelTime;
    wheelTime=performance.now();
    if(!guided || e.ctrlKey)return;
    if(e.deltaY<0 || (gap>260 && performance.now()-start>450))cancel();
    else if(e.deltaY>0 && e.cancelable)e.preventDefault();
  }
  function guide(at:number,now:number){
    from=at;start=now;guided=true;
    window.addEventListener('wheel',steer,{signal,passive:false});
  }
  function cancel(){
    if(!guided)return;
    guided=false;
    window.removeEventListener('wheel',steer);
  }
  for(const type of ['touchstart','keydown','pointerdown'])window.addEventListener(type,cancel,{signal,passive:true});
  diveButton.addEventListener('click',()=>{
    if(still){stops[0].scrollIntoView();return;}
    guide(-host.getBoundingClientRect().top/intro.clientHeight,performance.now());schedule();
  },{signal});
  let pointer:PointerEvent|null=null, wakePointer:PointerEvent|null=null;
  let velocity=0, goldActive=false, lastInput=0;
  let previewStart:number|undefined;
  function stopGold(){
    if(!goldActive)return;
    goldActive=false;
    goldTouch?.(0,0,-1);
    setOverviewHover();
  }
  function resetGold(){
    pointer=wakePointer=null;
    previewStart=-Infinity;
    stopGold();
  }
  window.addEventListener('blur',resetGold,{signal});
  document.addEventListener('visibilitychange',resetGold,{signal});
  host.addEventListener('pointerleave',resetGold,{signal});
  host.addEventListener('pointercancel',resetGold,{signal});
  host.addEventListener('pointermove',e=>{
    if(still)return;
    if(lastScroll<diveEnd)lastInput=performance.now();
    if(e.pointerType==='mouse'){
      const elapsed=pointer ? e.timeStamp-pointer.timeStamp : 0;
      velocity=elapsed>0 && elapsed<180 ? Math.hypot(e.movementX,e.movementY)/elapsed : 0;
      pointer=e;
    }
    // High-rate trackpads can send several samples before a frame. Project only
    // the latest one against the same camera and stage as the actual draw.
    if(lastScroll>=1 && lastScroll<diveEnd)wakePointer=e;
  },{signal});
  // The lens content moves continuously. Its bounds, copy and panel transforms
  // depend only on scroll and layout, so don't remeasure them on every ripple.
  function positionCards(height:number,scroll:number,flight:ReturnType<typeof flightFrame>,reading:number,landing:number,light:boolean){
    const stage=art.getBoundingClientRect();
    const lead=.25*diveScrollPerSecond;
    const arrival=still?1:ramp(diveHandoff-.34-lead,diveHandoff-lead,scroll);
    const lift=still?0:height*((.16-lead)*(1-reading)+.22*(1-arrival));
    // Read the layout once. translateZ projects about the card centre, so its
    // new bounds follow from the ratio of the two perspective scales. Reading
    // them back after setting the transforms forced another style/layout pass.
    const before=cards.map(card=>card.getBoundingClientRect());
    const boxes=before.slice();
    const poses=still?[]:sky.map((_,i)=>{
      const box=before[i];
      const t=1-(box.top+box.height/2-stage.top)/height;
      const depth=-880*(1-ramp(-.26,.39,t))+70*ramp(.28,.65,t)+340*ramp(.65,1.25,t);
      const z=Math.round((touch?Math.min(35,depth):depth)*100)/100;
      const scale=(1000-skyDepth[i])/(1000-z);
      if(scale!==1)boxes[i]=new DOMRect(box.left+box.width*(1-scale)/2,box.top+box.height*(1-scale)/2,
        box.width*scale,box.height*scale);
      return {z,opacity:ramp(-.23,.12,t)*(1-ramp(.86,1.22,t))};
    });
    const first=before[sky.length];
    if(lift!==firstLift)boxes[sky.length]=new DOMRect(first.left,first.top+lift-firstLift,first.width,first.height);
    const y=stage.top+flight.y;
    let active=-1, crossing=0;
    if(!still)boxes.forEach((box,index)=>{
      const overlap=Math.min(y+flight.radius-box.top,box.bottom-y+flight.radius);
      const contact=ramp(0,flight.radius*.66,overlap);
      if(contact>crossing){crossing=contact;active=index;}
    });
    const lens=glass && !light && crossing>.01 ? projectGlass(cards[active],boxes[active],stage) : undefined;
    // Reserve room for the raised button while a line of copy passes through
    // the corner. Use text bounds so an empty bubble rim never hides LUCID.
    let conflict=false;
    if(companion && stage.width<=1050){
      const pilot=companion.getBoundingClientRect();
      const left=pilot.left-pilot.width*.25, top=pilot.top-pilot.height*.16;
      conflict=boxes.some((box,i)=>box.right>left && box.bottom>top && box.top<pilot.bottom &&
        copy[i].some(line=>{
          const r=line.getBoundingClientRect();
          const prev=before[i], k=box.width/(prev.width||1);
          return box.top+(r.bottom-prev.top)*k>top && box.top+(r.top-prev.top)*k<pilot.bottom &&
            box.left+(r.right-prev.left)*k>left;
        }));
    }
    host.toggleAttribute('data-clear-pilot',conflict);
    diveButton.style.opacity=String(1-ramp(4.01,diveLaunch-.035,scroll));
    host.toggleAttribute('data-diving',scroll>=diveLaunch && scroll<diveEnd);
    if(diveButton.inert!==(scroll>=diveLaunch-.035))diveButton.inert=scroll>=diveLaunch-.035;
    firstLift=lift;
    stops[0].style.translate=lift?'0 '+lift+'px':'none';
    stops[0].style.opacity=String(arrival);
    backdrop.style.setProperty('--landing',String(landing));
    intro.style.setProperty('--intro',String(1-ramp(.05,.52,scroll)));
    poses.forEach(({z,opacity},index)=>{
      if(skyDepth[index]!==z)sky[index].style.transform='translateX(-50%) perspective(1000px) translateZ('+z+'px)';
      skyDepth[index]=z;
      sky[index].style.opacity=String(opacity);
    });
    for(const [index,card] of cards.entries()){
      const box=boxes[index];
      const entry=1-(box.top-stage.top)/height;
      copy[index].forEach((line,i)=>{
        const offset=.055*i;
        const progress=still?1:card.parentElement===stops[0]
          ?ramp(diveHandoff+offset,diveEnd+.18+offset,scroll)
          :ramp(.04+offset,.26+offset,entry);
        const value=progress.toFixed(3);
        if(line.style.getPropertyValue('--copy-progress')!==value)
          line.style.setProperty('--copy-progress',value);
      });
    }
    return {stage,crossing,lens,light};
  }
  function draw(now:number){
    frame=0;
    const intensity=getIntensity();
    const light=intensity<=.5;
    const idle=!guided && !goldActive && now-lastInput>150 && geometry && !still;
    if(idle && now-last*1000<32 && !scrollPending){schedule();return;}
    const {width,height,step,finish}=dimensions??=measure();
    if(!width||!height){dimensions=undefined;return;}
    const time=now/1000;
    let scroll=scrollPending || guided || !geometry ? Math.max(0,-host.getBoundingClientRect().top/step) : lastScroll;
    scrollPending=false;
    if(!touch && !guided && !still && lastScroll>0 && lastScroll<diveLaunch && scroll>=diveLaunch && scroll<diveLaunch+.65){
      guide(scroll,now);
    }
    if(guided){
      const seconds=(now-start)/1000;
      const approach=Math.max(0,diveLaunch-from);
      const next=seconds<approach?from+seconds:dive.follow(Math.max(from,diveLaunch)+(seconds-approach)*diveScrollPerSecond);
      const goal=7.1;
      window.scrollBy({top:(Math.min(goal,next)-scroll)*step,behavior:'instant'});
      scroll=Math.min(goal,next);
      if(next>=goal)cancel();
    }
    const dt=Math.max(.001,time-last);
    speed+=(Math.min(1,Math.abs(scroll-lastScroll)/dt*.7)-speed)*(1-Math.exp(-dt*8));
    // Hysteresis keeps the lens from toggling with individual wheel events.
    moving=speed>(moving ? .18 : .5);
    const quality=getFxQuality();
    const budget=budgets[light?'low':touch && quality==='high'?'balanced':quality];
    const target=light ? .5 : budget.particles;
    density=last ? density+(target-density)*(1-Math.exp(-dt*4)) : target;
    // Only the stable quality tier can resize the full-screen buffers. Copy,
    // bubble outlines and controls are DOM elements at native resolution.
    const ratio=Math.min(devicePixelRatio,budget.dpr,2048/Math.max(width,height),
      Math.sqrt(budget.pixels/(width*height)));
    if(art.width!==Math.round(width*ratio)||art.height!==Math.round(height*ratio)){
      art.width=Math.round(width*ratio);art.height=Math.round(height*ratio);
    }
    ctx.setTransform(ratio,0,0,ratio,0,0);
    const nativeDive=touch && !guided;
    const base=flightFrame(width,height,scroll);
    const flight=matchDiveSphere(base,width,height,scroll);
    if(nativeDive){
      const blend=ramp(5.85,diveEnd,scroll);
      flight.y=base.y+(flight.y-base.y)*blend;
      flight.radius=base.radius+(flight.radius-base.radius)*blend;
    }
    const depth=ramp(6.6,finish-.7,scroll);
    const landing=ramp(finish-.32,finish+.32,scroll);
    const reading=ramp(diveEnd,7.1,scroll);
    flight.y+=(height*.5-flight.y)*reading;
    if(!geometry || lastScroll!==scroll || geometry.light!==light)
      geometry=positionCards(height,scroll,flight,reading,landing,light);
    const {stage,crossing,lens}=geometry;
    host.toggleAttribute('data-finale',scroll>finish-.6);
    // Use the projected disc, not the invisible source texture.
    if(goldTouch && intensity>0 && globe.dataset.ready && scroll<3.85 && !document.hidden){
      previewStart ??= time;
      const age=time-previewStart;
      let x=pointer ? (pointer.clientX-stage.left-width/2)/flight.radius : 2;
      let y=pointer ? (flight.y+stage.top-pointer.clientY)/flight.radius : 2;
      let strength=velocity;
      velocity=0;
      if(x*x+y*y<=1 || scroll>.05)previewStart=-Infinity;
      if(previewStart!==-Infinity && age>.25 && age<2.35){
        const t=ramp(.25,2.35,age);
        x=1.48*t-.74;
        y=.24*Math.sin(t*Math.PI*2);
        strength=.95*Math.sin(t*Math.PI);
      }
      if(x*x+y*y<=1){
        if(!goldActive)setOverviewHover('marketing');
        goldActive=true;
        goldTouch(x,y,strength);
      }else stopGold();
    }else stopGold();
    while(wakes.length&&time-wakes[0].born>wakeLifetime)wakes.shift();
    if(wakePointer){
      const f=flight.frame, py=wakePointer.clientY-stage.top;
      if(flight.lens<1 && py>=f.waterY && (!wakes.length || time-wakes.at(-1)!.born>=.09)){
        wakes.push({u:(wakePointer.clientX-stage.left-f.left)/f.w,v:sourceY(f,py),born:time,strength:.6});
        if(wakes.length>maxWakes)wakes.shift();
      }
      wakePointer=null;
    }
    let painted=false;
    if(nativeDive || still || !dive.opaque(scroll))drawLagoon(ctx,{width,height,time,scroll,depth,landing,reading:0,bed,ocean,softOcean,orbit,lagoon,lensBuffer,wakes,
      density,currentRows:budget.currentRows,
      globe:globe.dataset.ready?globe:null,
      paintWater:f=>painted=water?.paint(f,width,height,time,wakes,ratio)??false},flight);
    surface.toggleAttribute("data-ready",painted);
    if(!still && !nativeDive)dive.paint(ctx,width,height,scroll,guided);
    else if(nativeDive){
      dive.pause();
      if(!still && lastScroll<impactScroll && scroll>=impactScroll)playStoneSplash();
    }
    setLagoonSound(ramp(1.7,3.8,scroll)*(1-.8*depth),flight.lens,ramp(.5,3.8,scroll)*(1-flight.lens)*.3);
    last=time;lastScroll=scroll;
    if(!still && scroll>.2 && scroll<3.95){
      ctx.save();
      ctx.translate(width/2,flight.y);
      ctx.globalCompositeOperation='lighter';
      ctx.globalAlpha=ramp(.2,.8,scroll)*(1-ramp(3.35,3.95,scroll))*intensity;
      for(let i=0;i<78;i++){
        const alpha=particleAlpha(i,78,density);
        if(!alpha)break;
        const t=(i*.618+time*.12+scroll*.67)%1;
        const x=Math.sin(i*37.4)*(1.08+t*1.6)*flight.radius;
        const y=(.44-t*2.7)*flight.radius;
        ctx.strokeStyle='rgba(255,221,155,'+alpha*Math.sin(t*Math.PI)*(.25+.55*speed)+')';
        ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x*1.03,y-2-speed*flight.radius*.24);ctx.stroke();
      }
      ctx.restore();
    }
    if(reading>0 && !still){
      ctx.save();
      for(let i=0;i<42;i++){
        const alpha=particleAlpha(i,42,density);
        if(!alpha)break;
        const t=(i*.618+time*(.052+.021*(i%4))+scroll*.26)%1;
        const x=width*(.5+(i%2?1:-1)*(.28+.19*Math.sin(i*53.6)))+Math.sin(7*t+i)*12;
        const y=height*(1-t), r=(2+7*(.5+.5*Math.sin(i*13.8)))*(1+.23*crossing);
        ctx.globalAlpha=alpha*reading*intensity*Math.sin(Math.PI*t)*.65;
        ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);
        ctx.strokeStyle='#a5edff9e';ctx.lineWidth=.85;ctx.stroke();
        ctx.beginPath();ctx.arc(x,y,r*.76,3.54,4.7);
        ctx.strokeStyle='#e7ffff';ctx.lineWidth=1.35;ctx.stroke();
      }
      ctx.restore();
    }
    if(lens&&!light)glass?.paint(ctx,lens,crossing,ratio,budget.glass,moving);
    if(!still)schedule();
  }
  const observer=new ResizeObserver(()=>{dimensions=geometry=undefined;schedule();});
  [art,host,intro,...cards,...stops].forEach(el=>observer.observe(el));
  window.addEventListener('scroll',()=>{scrollPending=true;schedule();},{signal,passive:true});schedule();
  return ()=>{
    stopGold();events.abort();observer.disconnect();cancelAnimationFrame(frame);
    for(const card of sky){card.style.removeProperty('transform');card.style.removeProperty('opacity');}
    stops[0].style.removeProperty('translate');
    glass?.dispose();water?.dispose();dive.dispose();leaveLagoon();
  };
}
