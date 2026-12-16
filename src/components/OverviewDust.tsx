import { getFxQuality } from '../hooks/fxQuality';
import { useEffect, useRef } from 'react';

export function OverviewDust({ intensity }: { intensity: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const stage = canvas?.closest<HTMLElement>('.lv-stage');
    const ctx = canvas?.getContext('2d', { alpha: false });
    if (!canvas || !ctx || !stage) return;
    const letters = Array.from(stage.querySelectorAll<HTMLElement>('.lv-spectrum [aria-hidden]'));
    const word = stage.querySelector<HTMLElement>('.lv-spectrum');
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    let width = 1, height = 1, frame = 0, last = 0, clock = 0;
    let x = -10000, y = -10000, vx = 0, vy = 0, activity = 0, moved = 0;
    let waveStart = -Infinity, waveX = 0, lastWaveX = -Infinity, lastWaveY = -Infinity;
    let panX = 0, panY = 0;
    type Burst = {start:number;duration:number;expansion:(t:number)=>number};
    type TrailPoint = {x:number;y:number;at:number};
    const planetTrails:{body:HTMLElement;color:string;points:TrailPoint[]; emitted:number; phase:number}[]=[];

    function drawPlanetTrails(now:number, progress:number) {
      const afterglow=200+100*progress;
      const bounds=canvas!.getBoundingClientRect();
      ctx!.save();
      ctx!.lineCap='round';
      ctx!.globalCompositeOperation='lighter';
      for(const trail of planetTrails){
        const {body,color,points}=trail;
        const rect=body.getBoundingClientRect();
        points.push({x:rect.left+rect.width/2-bounds.left,y:rect.top+rect.height/2-bounds.top,at:now});
        while(points.length>1 && points[0].at<now-afterglow)points.shift();
        if(points.length<2)continue;
        const head=points[points.length-1], tail=points[0];
        const speed=Math.hypot(head.x-tail.x,head.y-tail.y)/Math.max(1,head.at-tail.at);
        const strength=Math.min(1,speed/.48)*(1-progress)**1.5*intensity;
        // Shed a few grains along the older wake as the radial burst turns into orbit.
        if(trail.emitted<3 && progress>.18+trail.phase*.06+trail.emitted*.13 && progress<.75){
          const tip=points[Math.floor((points.length-1)*.28)];
          const angle=Math.atan2(head.y-tail.y,head.x-tail.x)+(Math.random()-.5)*1.3;
          sparks.push({x:tip.x,y:tip.y,vx:Math.cos(angle)*14,vy:Math.sin(angle)*14,
            born:now,life:440+Math.random()*240,color});
          trail.emitted++;
        }
        if(strength<.006)continue;
        ctx!.strokeStyle=color;
        const width=Math.max(2,Math.min(11,rect.width*.19));
        const distance=Math.hypot(head.x-tail.x,head.y-tail.y);
        const bend=Math.min(distance*.12,rect.width*.23)*Math.sin(progress*Math.PI)*(trail.phase>.5?1:-1);
        const wake=points.map(point=>{
          const age=(now-point.at)/afterglow;
          const offset=bend*age*age/Math.max(1,distance);
          return {x:point.x-(head.y-tail.y)*offset,y:point.y+(head.x-tail.x)*offset,at:point.at};
        });
        let start=wake[0];
        for(let i=1;i<wake.length;i++){
          const a=wake[i-1],b=wake[i];
          const end=i===wake.length-1?b:{x:(a.x+b.x)/2,y:(a.y+b.y)/2};
          const fresh=Math.max(0,1-(now-(a.at+b.at)/2)/afterglow);
          ctx!.beginPath();ctx!.moveTo(start.x,start.y);ctx!.quadraticCurveTo(a.x,a.y,end.x,end.y);
          start={...end,at:b.at};
          ctx!.lineWidth=width*(.32+fresh);
          ctx!.globalAlpha=.18*fresh*fresh*strength;ctx!.stroke();
          ctx!.lineWidth=Math.max(.65,width*.45*fresh);
          ctx!.globalAlpha=.62*fresh*fresh*strength;ctx!.stroke();
        }
      }
      ctx!.restore();
    }
    let burst:Burst|undefined;
    const count = Math.min(2800, Math.max(520, Math.round(innerWidth * innerHeight / 570)));
    const stars = Array.from({length:count}, () => {
      const u=Math.random()*1.14-.07;
      // A loose diagonal band gives the field depth while leaving pockets of dark sky.
      const band=Math.random()<.30;
      const v=band ? .69-.38*u+(Math.random()+Math.random()-1)*.34 : Math.random()*1.14-.07;
      const tint=Math.random();
      return {u,v, depth:.12+.88*Math.random()**2, shine:Math.random()**3,
        phase:Math.random()*Math.PI*2, color:tint>.93?'#dbccbd':tint<.29?'#9faee0':'#b8cbdc',
        distance:Math.hypot(u-.5,v-.5), light:0, offsetX:0, offsetY:0};
    });
    const halo=document.createElement('canvas');
    halo.width=halo.height=48;
    const brush=halo.getContext('2d')!;
    const glow=brush.createRadialGradient(24,24,0,24,24,24);
    glow.addColorStop(0,'rgba(226,237,255,1)');
    glow.addColorStop(.13,'rgba(177,198,255,.72)');
    glow.addColorStop(.38,'rgba(111,131,244,.24)');
    glow.addColorStop(1,'rgba(104,81,210,0)');
    brush.fillStyle=glow;brush.fillRect(0,0,48,48);
    const embers: {x:number;y:number}[] = [];
    const sparks: {x:number;y:number;vx:number;vy:number;born:number;life:number;color:string}[] = [];
    let lastSpark = -Infinity;
    function arrival(e: Event) {
      embers.push(...(e as CustomEvent<{x:number;y:number}[]>).detail.slice(0,4));
      embers.splice(0, Math.max(0, embers.length-4));
      wake();
    }
    function track(e: PointerEvent) {
      if (!intensity || motion.matches || stage!.hasAttribute('data-travel')) return;
      const dt = e.timeStamp - moved;
      if (dt > 0 && dt < 180) {
        vx = Math.max(-2, Math.min(2, (e.clientX-x)/dt));
        vy = Math.max(-2, Math.min(2, (e.clientY-y)/dt));
      } else vx = vy = 0;
      x=e.clientX; y=e.clientY; moved=e.timeStamp;
      if (word && e.pointerType !== 'touch' && moved-lastSpark>18) {
        const rect=word.getBoundingClientRect();
        const gap=Math.max(rect.left-x,x-rect.right,rect.top-y,y-rect.bottom,0);
        if(gap<18 && (moved-waveStart>650 || (moved-waveStart>105 && Math.hypot(x-lastWaveX,y-lastWaveY)>18))){
          waveStart=moved; waveX=x-rect.left; lastWaveX=x; lastWaveY=y;
        }
        if(x>=rect.left && x<=rect.right && y>=rect.top && y<=rect.bottom &&
            letters.some(letter=>{const r=letter.getBoundingClientRect();return x>=r.left && x<=r.right && y>=r.top && y<=r.bottom;})) {
          lastSpark=moved;
          for(let i=0;i<3;i++) sparks.push({
            x:x+(Math.random()-.5)*8,y:y+(Math.random()-.5)*8,
            vx:-vx*7+(Math.random()-.5)*14,vy:-5-Math.random()*13,
            born:performance.now(),life:340+Math.random()*240,
            color:i===1?'#5267ff':'#ac57ff',
          });
        }
      }
      activity=Math.max(activity, Math.min(1,.17+Math.hypot(vx,vy)*.45));
    }
    function leave() { moved=-10000; }
    let lettersAtRest=false;
    function draw(now: number) {
      frame=0;
      if(document.hidden)return;
      const fx=motion.matches ? 0 : intensity;
      const waveAge=burst ? Math.max(0,(now-burst.start)/burst.duration) : 1;
      const expanding=fx>0 && waveAge<1;
      // Only the very slow twinkle is running at rest. Keep hover, trails and
      // particle bursts at the full display rate, including on 120 Hz screens.
      if(fx && last && now-last<(getFxQuality()==='low'?48:32) && !expanding && !sparks.length &&
          activity<.002 && now-waveStart>850 && now-moved>90){
        frame=requestAnimationFrame(draw);
        return;
      }
      const dt=Math.min(.08,Math.max(0,(now-last)/1000));
      last=now;
      clock+=dt*fx;
      if(now-moved>90) activity*=Math.exp(-dt*3.6);
      if(!fx || activity<.0001)activity=0;
      const strength=activity*fx;
      panX+=(((x/width-.5)*strength)-panX)*(1-Math.exp(-dt*4));
      panY+=(((y/height-.5)*strength)-panY)*(1-Math.exp(-dt*4));
      ctx!.fillStyle='#040406';ctx!.fillRect(0,0,width,height);
      const radius=Math.min(270,width*.36);
      const formation=expanding && burst ? burst.expansion(waveAge) : 1;
      const pullEase=1-Math.exp(-dt*7),returnEase=1-Math.exp(-dt*3.5);
      const brighten=1-Math.exp(-dt*12),dim=1-Math.exp(-dt*3.4);
      for(const star of stars){
        const {u,v,depth,shine,distance}=star;
        const pulse=expanding ? Math.max(0,1-Math.abs(distance-waveAge)/.14)**2*(1-waveAge) : 0;
        const baseX=(.5+(u-.5)*formation)*width+(panX*18+Math.sin(clock*.045+star.phase)*2)*depth+(u-.5)*pulse*16;
        const baseY=(.5+(v-.5)*formation)*height+(panY*14+Math.cos(clock*.04+star.phase)*2)*depth+(v-.5)*pulse*16;
        const dx=baseX-x,dy=baseY-y;
        const proximity=Math.max(0,1-(dx*dx+dy*dy)/(radius*radius));
        const target=proximity**3*strength;
        const pull=target*depth;
        const ease=pull>.02 ? pullEase : returnEase;
        star.offsetX+=((42*vx-dy*.34)*pull-star.offsetX)*ease;
        star.offsetY+=((42*vy+dx*.34)*pull-star.offsetY)*ease;
        const px=baseX+(fx?star.offsetX:0), py=baseY+(fx?star.offsetY:0);
        star.light=fx ? star.light+(target-star.light)*(target>star.light ? brighten : dim) : 0;
        const light=star.light;
        if(px < -16 || py < -16 || px > width+16 || py > height+16)continue;
        const twinkle=.5+.5*Math.sin(clock*(.4+depth*.45)+star.phase);
        const size=.35+depth*.54+shine*.62+light*.4;
        const bloom=shine*(.09+.18*twinkle)+light*(.4+.6*shine)+pulse*.22;
        if(bloom>.12){
          const r=size*(3+light*5);
          ctx!.globalAlpha=Math.min(.85,bloom);
          ctx!.drawImage(halo,px-r,py-r,r*2,r*2);
        }
        ctx!.globalAlpha=Math.min(.96,.14+depth*.16+shine*(.20+.22*twinkle)+light*.52+pulse*.22);
        ctx!.fillStyle=light>.22?'#dfebff':star.color;
        // Match the disc area for sub-pixel stars without allocating a path.
        if (size < .65) {
          const side=size*Math.sqrt(Math.PI);
          ctx!.fillRect(px-side/2,py-side/2,side,side);
        } else {
          ctx!.beginPath();ctx!.arc(px,py,size,0,Math.PI*2);ctx!.fill();
        }
      }
      if(expanding && planetTrails.length)drawPlanetTrails(now,waveAge);
      else if(planetTrails.length)planetTrails.length=0;
      for(let i=sparks.length-1;i>=0;i--){
        const spark=sparks[i], age=(now-spark.born)/spark.life;
        if(!fx || age>=1){sparks.splice(i,1);continue;}
        spark.x+=spark.vx*dt;spark.y+=spark.vy*dt;
        const alpha=Math.min(1,Math.max(0,age)*14)*(1-age)**2*fx;
        ctx!.fillStyle=spark.color;
        ctx!.globalAlpha=.13*alpha;
        ctx!.fillRect(spark.x-1.6,spark.y-1.6,3.8,3.8);
        ctx!.globalAlpha=alpha;
        ctx!.fillRect(spark.x,spark.y,1.3,1.3);
      }
      ctx!.globalAlpha=.68; ctx!.fillStyle='#d9d4ed';
      for(const ember of embers)ctx!.fillRect(ember.x,ember.y,1.3,1.3);
      ctx!.globalAlpha=1;
      const atRest=!fx || (!strength && now-waveStart>=850);
      if(word && (!atRest || !lettersAtRest)){
        lettersAtRest=atRest;
        const rect=word.getBoundingClientRect();
        // Read all geometry before writing styles to avoid repeated forced layout.
        const centers=letters.map(letter=>letter.offsetLeft+letter.offsetWidth*.5);
        letters.forEach((letter,i)=>{
          const center=centers[i];
          const dx=x-(rect.left+center);
          const elapsed=(now-waveStart)/1000;
          const front=elapsed*rect.width*1.35;
          const behind=(Math.abs(center-waveX)-front)/Math.max(14,rect.height*.62);
          const wave=fx && elapsed>=0 && elapsed<.85 ? Math.exp(-behind*behind)*(1-elapsed/.85)**2*fx : 0;
          const dy=y-(rect.top+rect.height*.5);
          const lens=Math.exp(-(dx*dx+dy*dy)/10000)*strength;
          letter.style.transform='translate('+((vx*4+dx*.045)*lens).toFixed(2)+'px,'+((vy*2+dy*.035)*lens-rect.height*.115*wave).toFixed(2)+'px) skewX('+(-dx*.15*lens).toFixed(2)+'deg) scaleX('+(1+lens*.09+wave*.16).toFixed(3)+')';
          letter.style.setProperty('--glass',wave.toFixed(3));
          letter.style.setProperty('--split',(fx*.50+lens*2.7+wave*5.2).toFixed(2)+'px');
        });
      }
      if(fx)frame=requestAnimationFrame(draw);
    }
    function wake(){if(!frame&&!document.hidden)frame=requestAnimationFrame(draw);}
    function resize(){
      const w=window.innerWidth,h=window.innerHeight;
      const scale=Math.min(devicePixelRatio||1,1.6,Math.sqrt(4_000_000/(w*h)));
      const pixelsW=Math.round(w*scale), pixelsH=Math.round(h*scale);
      if (width===w && height===h && canvas!.width===pixelsW && canvas!.height===pixelsH) return;
      width=w;height=h;
      if(canvas!.width!==pixelsW) canvas!.width=pixelsW;
      if(canvas!.height!==pixelsH) canvas!.height=pixelsH;
      ctx!.setTransform(scale,0,0,scale,0,0);last=0;wake();
    }
    resize();
    const events=new AbortController(), options={passive:true,signal:events.signal};
    stage.addEventListener('pointermove',track,options);
    stage.addEventListener('pointerleave',leave,options);
    stage.addEventListener('pointerup',e=>{if(e.pointerType==='touch')leave();},options);
    stage.addEventListener('pointercancel',leave,options);
    window.addEventListener('blur',leave,options);
    window.addEventListener('resize',resize,options);
    window.addEventListener('arrival-stars',arrival,options);
    window.addEventListener('lucid-universe-release',event=>{
      burst=(event as CustomEvent<Burst>).detail;
      planetTrails.length=0;
      if(intensity && !motion.matches){
        for(const body of stage.querySelectorAll<HTMLElement>('.lv-destination .lv-globe-body')){
          const color=getComputedStyle(body).getPropertyValue('--light').trim() || '#abbcff';
          planetTrails.push({body,color,points:[],emitted:0,phase:Math.random()});
        }
      }
      cancelAnimationFrame(frame);
      // Sample after the intro has applied its first formation transform.
      frame=requestAnimationFrame(draw);
    },options);
    document.addEventListener('visibilitychange',wake,options);
    motion.addEventListener('change',wake,options);
    return ()=>{leave();events.abort();cancelAnimationFrame(frame);};
  },[intensity]);
  return <div data-starfield="" className="lv-dust-field" aria-hidden="true"><canvas ref={ref}/></div>;
}
