interface Sample { x:number; y:number; time:number }
interface Spark extends Sample { vx:number; vy:number }

export function drawCreationTrails(field:HTMLElement, globes:HTMLElement[], durations:number[]) {
  const canvas=document.createElement('canvas');
  canvas.className='lv-creation-trails';
  canvas.setAttribute('aria-hidden','true');
  const ctx=canvas.getContext('2d');
  if(!ctx)return ()=>{};
  const box=field.getBoundingClientRect();
  const density=Math.min(devicePixelRatio,1.5,Math.sqrt(1500000 / Math.max(1,box.width*box.height)));
  canvas.width=Math.round(box.width*density);
  canvas.height=Math.round(box.height*density);
  ctx.scale(density,density);
  field.prepend(canvas);
  const started=performance.now();
  const tracks=globes.map(globe=>({
    globe,color:getComputedStyle(globe).getPropertyValue('--light').trim() || '#c5caff',
    points:[{x:box.width/2,y:box.height/2,time:started}],
    sparks:[] as Spark[], emitted:0
  }));
  let frame=0, last=0;
  function stop(){cancelAnimationFrame(frame);canvas.remove();}
  function draw(now:number){
    if(last && now-last < 15){frame=requestAnimationFrame(draw);return;}
    last=now;
    ctx!.clearRect(0,0,box.width,box.height);
    const age=Math.max(0,now-started);
    const flash=Math.max(0,1-age/290)**2;
    tracks.forEach((track,index)=>{
      const progress=age/durations[index];
      const rect=track.globe.getBoundingClientRect();
      const x=rect.left+rect.width/2-box.left,y=rect.top+rect.height/2-box.top;
      const points=track.points;
      if(progress<1)points.push({x,y,time:now});
      while(points.length && now-points[0].time>170)points.shift();
      ctx!.strokeStyle=ctx!.fillStyle=track.color;
      ctx!.lineCap='round';
      // One luminous stroke for the whole trail, then sharp tapered segments.
      if(points.length>1){
        ctx!.shadowColor=track.color;
        ctx!.shadowBlur=6+10*flash;
        ctx!.lineWidth=3+flash*3;
        ctx!.globalAlpha=.32*Math.max(0,1-progress);
        ctx!.beginPath();ctx!.moveTo(points[0].x,points[0].y);
        for(let i=1;i<points.length;i++)ctx!.lineTo(points[i].x,points[i].y);
        ctx!.stroke();
        ctx!.shadowBlur=0;
      }
      for(let i=1;i<points.length;i++){
        const a=points[i-1],b=points[i], strength=Math.max(0,1-(now-b.time)/170);
        ctx!.globalAlpha=strength*.85*Math.max(0,1-progress*.85);
        ctx!.lineWidth=.4+(2.6+3*flash)*strength;
        ctx!.beginPath();ctx!.moveTo(a.x,a.y);ctx!.lineTo(b.x,b.y);ctx!.stroke();
        if(flash>0){
          ctx!.save();
          ctx!.strokeStyle='#f6f7ff';
          ctx!.globalAlpha=flash*strength;
          ctx!.lineWidth=1.8*strength+.3;
          ctx!.stroke();
          ctx!.restore();
        }
      }
      if(progress>.42 && progress<1 && track.emitted<6 && progress>.42+track.emitted*.09){
        const angle=index*2.4+track.emitted*2.1;
        const tail=points[0] ?? {x,y};
        track.sparks.push({x:tail.x,y:tail.y,time:now,vx:Math.cos(angle)*14,vy:Math.sin(angle)*14-6});
        track.emitted++;
      }
      for(const spark of track.sparks){
        const t=(now-spark.time)/720;
        if(t>=1)continue;
        ctx!.globalAlpha=.8*(1-t)*(1-t);
        ctx!.beginPath();ctx!.arc(spark.x+spark.vx*t,spark.y+spark.vy*t,1.25-.65*t,0,Math.PI*2);ctx!.fill();
      }
    });
    if(age<Math.max(...durations)+720)frame=requestAnimationFrame(draw);else stop();
  }
  frame=requestAnimationFrame(draw);
  return stop;
}
