// The pointer injects dye and momentum. Both are transported by the velocity
// field, so the reveal can curl, split and glide past the pointer after a flick.
export function outfitFluid(ctx:CanvasRenderingContext2D, aspect:number) {
  const scale=112, pad=12;
  const width=Math.ceil(scale*aspect), stride=width+2*pad, rows=scale+2*pad;
  const grid=()=>new Float32Array(stride*rows);
  let u=grid(), v=grid(), dye=grid(), nextU=grid(), nextV=grid(), nextDye=grid();
  const div=grid(), pressure=grid();
  const mask=document.createElement('canvas');
  let detail=3;
  mask.width=width*detail;
  mask.height=scale*detail;
  const ink=mask.getContext('2d')!;
  let pixels=ink.createImageData(mask.width,mask.height);
  let light=ink.createImageData(mask.width,mask.height);
  const sparks:{x:number;y:number;vx:number;vy:number;life:number;size:number}[]=[];
  let silhouette:Uint8ClampedArray|undefined;
  function prepare(shirt:HTMLImageElement,glasses:HTMLImageElement){
    ink.clearRect(0,0,mask.width,mask.height);
    ink.drawImage(shirt,0,0,mask.width,mask.height);
    ink.drawImage(glasses,0,0,mask.width,mask.height);
    silhouette=ink.getImageData(0,0,mask.width,mask.height).data;
  }
  function covers(x:number,y:number){
    if(x<0 || y<0 || x>=aspect || y>=1)return false;
    return (silhouette?.[4*(Math.floor(y*mask.height)*mask.width+Math.floor(x/aspect*mask.width))+3]??0)>80;
  }
  const overlay=document.createElement('canvas');
  const top=overlay.getContext('2d')!;
  let previousX=0, previousY=0, age=Infinity;
  let connected=false;

  function reset(){
    sparks.length=0;
    u.fill(0);v.fill(0);dye.fill(0);
    age=Infinity;
    connected=false;
  }

  // Radii and gesture coordinates are fractions of the photo's height.
  function push(x:number,y:number,radius:number,seconds:number){
    x=x*scale+pad;
    y=y*scale+pad;
    const bridge=connected && age<.11;
    const dx=bridge?x-previousX:0, dy=bridge?y-previousY:0;
    connected=true;
    previousX=x;previousY=y;age=0;
    const distance=Math.hypot(dx,dy);
    const speed=Math.min(1,distance/(seconds*scale*1.7));
    const r=radius*scale*(1.15+.18*speed);
    const force=Math.min(2.6*scale, distance/seconds)/Math.max(.001,distance);
    const beginX=Math.max(1,Math.floor(Math.min(x,x-dx)-r));
    const endX=Math.min(stride-1,Math.ceil(Math.max(x,x-dx)+r));
    const beginY=Math.max(1,Math.floor(Math.min(y,y-dy)-r));
    const endY=Math.min(rows-1,Math.ceil(Math.max(y,y-dy)+r));
    // Sweep the entire segment so a fast swipe cannot leave gaps.
    for(let j=beginY;j<endY;j++)for(let i=beginX;i<endX;i++){
      const along=Math.max(0,Math.min(1,((x-i)*dx+(y-j)*dy)/(distance*distance+.0001)));
      const a=i-x+along*dx, b=j-y+along*dy;
      const weight=1-(a*a+b*b)/(r*r);
      if(weight<=0)continue;
      const k=j*stride+i;
      const impulse=weight*weight*(1-Math.exp(-seconds*44));
      u[k]+=(dx*force-u[k])*impulse;
      v[k]+=(dy*force-v[k])*impulse;
      dye[k]=Math.max(dye[k],weight*(1-.23*along));
    }
  }

  function sample(field:Float32Array,k:number,fx:number,fy:number){
    const upper=field[k]+fx*(field[k+1]-field[k]);
    k+=stride;
    return upper+fy*(field[k]+fx*(field[k+1]-field[k])-upper);
  }

  function advance(dt:number){
    age+=dt;
    // Remove outward divergence so the wake rolls around the sides of the
    // stroke instead of inflating the entire mask.
    pressure.fill(0);
    for(let y=1;y<rows-1;y++)for(let k=y*stride+1;k<(y+1)*stride-1;k++){
      div[k]=.5*(u[k+1]-u[k-1]+v[k+stride]-v[k-stride]);
    }
    for(let pass=0;pass<9;pass++){
      for(let y=1;y<rows-1;y++)for(let k=y*stride+1;k<(y+1)*stride-1;k++){
        pressure[k]=(pressure[k-1]+pressure[k+1]+pressure[k-stride]+pressure[k+stride]-div[k])*.25;
      }
    }
    for(let y=1;y<rows-1;y++)for(let k=y*stride+1;k<(y+1)*stride-1;k++){
      u[k]-=.5*(pressure[k+1]-pressure[k-1]);
      v[k]-=.5*(pressure[k+stride]-pressure[k-stride]);
    }
    const drag=Math.exp(-dt*3.25), fade=Math.exp(-dt*1.95);
    for(let y=1;y<rows-1;y++)for(let x=1;x<stride-1;x++){
      const k=y*stride+x;
      const sx=Math.max(0,Math.min(stride-1.001,x-u[k]*dt));
      const sy=Math.max(0,Math.min(rows-1.001,y-v[k]*dt));
      const ix=Math.floor(sx), iy=Math.floor(sy);
      const source=iy*stride+ix, fx=sx-ix, fy=sy-iy;
      nextU[k]=drag*sample(u,source,fx,fy);
      nextV[k]=drag*sample(v,source,fx,fy);
      nextDye[k]=fade*sample(dye,source,fx,fy);
    }
    [u,nextU]=[nextU,u];[v,nextV]=[nextV,v];[dye,nextDye]=[nextDye,dye];
  }

  function paint(shirt:HTMLImageElement,glasses:HTMLImageElement,dt:number){
    const {width:w,height:h}=ctx.canvas;
    if(overlay.width!==w || overlay.height!==h){overlay.width=w;overlay.height=h;}
    // Keep the flow grid inexpensive. Supersample only cells along the wake.
    const resolution=Math.max(3,Math.min(8,Math.ceil(h/scale)));
    if(detail!==resolution){
      detail=resolution;
      mask.width=width*detail;
      mask.height=scale*detail;
      pixels=ink.createImageData(mask.width,mask.height);
      light=ink.createImageData(mask.width,mask.height);
      prepare(shirt,glasses);
    }
    const data=pixels.data, glow=light.data;
    data.fill(0);glow.fill(0);
    let edges=0, spawn=-1;
    const emit=dt>0 && age<.35 && sparks.length<22 && Math.random()<dt*48;
    for(let y=0;y<scale;y++)for(let x=0;x<width;x++){
      const k=(y+pad)*stride+x+pad;
      const a=dye[k],b=dye[k+1],c=dye[k+stride],d=dye[k+stride+1];
      if(Math.max(a,b,c,d)<.065)continue;
      for(let j=0;j<detail;j++){
        const fy=(j+.5)/detail;
        let offset=4*((y*detail+j)*mask.width+x*detail)+3;
        for(let i=0;i<detail;i++,offset+=4){
          const fx=(i+.5)/detail;
          const density=sample(dye,k,fx,fy);
          if(density<.065)continue;
          if(density>.62){data[offset]=255;continue;}
          // Interpolate the gradient to avoid a stair step at each cell edge.
          const gx=(b-a)*(1-fy)+(d-c)*fy, gy=(c-a)*(1-fx)+(d-b)*fx;
          const slope=Math.sqrt(gx*gx+gy*gy);
          const dist=(density-.32)/Math.max(.014,slope);
          data[offset]=128+dist*detail*180;
          const core=1/(1+dist*dist*19);
          glow[offset-3]=146+87*core;
          glow[offset-2]=47+126*core;
          glow[offset-1]=255;
          glow[offset]=Math.min(1,slope*58)*(176*core+65/(1+dist*dist*1.6));
          if(emit && core>.5 && silhouette && silhouette[offset]>100 && Math.random()<1/++edges)spawn=offset;
        }
      }
    }
    ink.putImageData(pixels,0,0);
    // Cut both silhouettes with complementary alpha so sleeves never show
    // through the second outfit or leave a gap in the figure.
    ctx.clearRect(0,0,w,h);
    ctx.drawImage(shirt,0,0,w,h);
    ctx.globalCompositeOperation='destination-out';
    ctx.drawImage(mask,0,0,w,h);
    ctx.globalCompositeOperation='source-over';
    top.clearRect(0,0,w,h);
    top.drawImage(glasses,0,0,w,h);
    top.globalCompositeOperation='destination-in';
    top.drawImage(mask,0,0,w,h);
    top.globalCompositeOperation='source-over';
    ctx.globalCompositeOperation='lighter';
    ctx.drawImage(overlay,0,0);
    ink.putImageData(light,0,0);
    ctx.globalCompositeOperation='source-atop';
    ctx.drawImage(mask,0,0,w,h);
    if(spawn>=0){
      const index=(spawn-3)/4;
      const x=index%mask.width,y=Math.floor(index/mask.width);
      const k=(Math.floor(y/detail)+pad)*stride+Math.floor(x/detail)+pad;
      sparks.push({x:x/mask.width*w,y:y/mask.height*h,
        vx:h*(u[k]/scale*.13+(Math.random()-.5)*.11),
        vy:h*(v[k]/scale*.13-.055),life:1,size:Math.min(1.35,Math.max(.8,h*.0016))*(.7+Math.random()*.55)});
    }
    ctx.globalCompositeOperation='lighter';
    for(let i=sparks.length-1;i>=0;i--){
      const dot=sparks[i];
      dot.life-=dt*3.3;
      if(dot.life<=0){sparks.splice(i,1);continue;}
      dot.x+=dot.vx*dt;dot.y+=dot.vy*dt;
      const r=dot.size*3;
      const halo=ctx.createRadialGradient(dot.x,dot.y,0,dot.x,dot.y,r);
      halo.addColorStop(0,'#fff5ff');
      halo.addColorStop(.24,'#edcaffed');
      halo.addColorStop(.46,'#ab64ff62');
      halo.addColorStop(1,'#853aff00');
      ctx.globalAlpha=dot.life;
      ctx.fillStyle=halo;
      ctx.fillRect(dot.x-r,dot.y-r,2*r,2*r);
    }
    ctx.globalAlpha=1;
    ctx.globalCompositeOperation='source-over';
  }
  return {prepare,covers,push,advance,paint,reset,breakPath(){connected=false;},get active(){return age<.62;}};
}
