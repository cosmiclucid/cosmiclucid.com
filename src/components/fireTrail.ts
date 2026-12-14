// Sample by distance so fast sweeps still draw a continuous ribbon.
export function fireTrail(field: HTMLElement, intensity: number) {
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'position:fixed;inset:0;pointer-events:none;max-width:none';
  const ctx = canvas.getContext('2d')!;
  field.prepend(canvas);
  const flame = document.createElement('canvas');
  flame.width = flame.height = 96;
  const brush = flame.getContext('2d')!;
  const glow = brush.createRadialGradient(48,48,0,48,48,48);
  glow.addColorStop(0,'#acfaffbb');
  glow.addColorStop(.14,'#438aff99');
  glow.addColorStop(.36,'#4920fd73');
  glow.addColorStop(.68,'#952bfc35');
  glow.addColorStop(1,'#da32ff00');
  brush.fillStyle=glow;
  brush.fillRect(0,0,96,96);

  type Point = {x:number;y:number;born:number;seed:number;size:number};
  const points:Point[]=[];
  let frame=0, px=0, py=0, last=0;
  let width=innerWidth, height=innerHeight;
  const resize=()=>{width=innerWidth;height=innerHeight;};
  window.addEventListener('resize',resize);
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
  function eraseTrail(){
    if(right<left)return;
    // Cover the brush radius, its horizontal jitter, and the tallest spark.
    ctx.clearRect(Math.floor(left)-50,Math.floor(top)-170,Math.ceil(right-left)+102,Math.ceil(bottom-top)+204);
    left=top=Infinity;
    right=bottom=-Infinity;
  }
  function paint(now:number) {
    if(canvas.width!==width || canvas.height!==height){
      canvas.width=width;
      canvas.height=height;
    }
    eraseTrail();
    ctx.globalCompositeOperation='lighter';
    let expired=0;
    while(expired<points.length && now-points[expired].born>540) expired++;
    if(expired) points.splice(0,expired);
    for(const p of points){
      left=Math.min(left,p.x);right=Math.max(right,p.x);
      top=Math.min(top,p.y);bottom=Math.max(bottom,p.y);
      const t=Math.max(0,now-p.born)/540;
      const fade=1-t;
      const wave=Math.sin(p.born*.045+t*11);
      const x=p.x+wave*t*14;
      const y=p.y-t*t*50;
      const size=p.size*fade*(.88+.12*wave);
      ctx.globalAlpha=Math.min(1,intensity)*fade**1.25*.29;
      ctx.drawImage(flame,x-size/2,y-size/2,size,size);
      // A broken tongue of fire above the hot core, then individual sparks.
      const rise=Math.sin(t*Math.PI)*(.25+.75*p.seed)*37;
      ctx.globalAlpha*=.85;
      ctx.drawImage(flame,x-size*.32,y-rise*.5-size*.32,size*.64,size*.64);
      ctx.drawImage(flame,x+wave*7-size*.16,y-rise-size*.29,size*.32,size*.58);
      if(p.seed>.76){
        ctx.globalAlpha=.65*fade**1.4*Math.min(1,intensity);
        ctx.fillStyle=p.seed>.83?'#99deff':'#e991ff';
        ctx.fillRect(x+t*64*(p.seed-.82),y-t*115*p.seed,1.5,1.8+2*t);
      }
    }
    frame=points.length?requestAnimationFrame(paint):0;
  }
  function move(x:number,y:number) {
    const now=performance.now();
    const length=Math.hypot(x-px,y-py);
    if(last && length && length<width*.7){
      const steps=Math.min(100,Math.ceil(length/4));
      const size=25+Math.min(37,length*19/Math.max(8,now-last));
      for(let i=1;i<=steps;i++){
        const f=i/steps;
        points.push({x:px+(x-px)*f,y:py+(y-py)*f,born:now-(1-f)*Math.min(40,now-last),seed:Math.random(),size});
      }
      if(points.length>340) points.splice(0,points.length-340);
      if(!frame) frame=requestAnimationFrame(paint);
    }
    last=now; px=x; py=y;
  }
  function clear(){
    cancelAnimationFrame(frame);
    frame=last=points.length=0;
    eraseTrail();
  }
  return {move,clear,dispose(){window.removeEventListener('resize',resize);clear();canvas.remove();}};
}
