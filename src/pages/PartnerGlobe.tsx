import {useCallback,useEffect,useRef, type RefObject} from 'react';

type Partner = {title:string; path?:string; logo:string};
export type GlobeView={yaw:number;pitch:number;shownYaw:number;shownPitch:number;map:HTMLCanvasElement|null};
const tau=Math.PI*2;
// Longitude and latitude on the same sphere sampled by the planet shader.
const sites=[[0,0],[-42,36],[42,36],[-112,0],[112,0],[-42,-36],[42,-36],[180,43],[180,-43],[180,0],[-111,32],[111,32]]
  .map(([lon,lat])=>({lon:lon*tau/360,lat:lat*tau/360}));
const halfWidth=.38, halfHeight=.178;
const clampPitch=(p:number)=>Math.max(-Math.PI/2,Math.min(Math.PI/2,p));

// Prepare small dark-mode decals once, before projecting them onto the globe.
function decalFor(image:HTMLImageElement){
  if(!/hey\.avif|ross\.png|hypercat\.jpeg|-Logo\.svg/.test(image.src))return image;
  const tile=document.createElement('canvas');
  const scale=Math.min(1,600/image.naturalWidth,280/image.naturalHeight);
  tile.width=Math.round(image.naturalWidth*scale);
  tile.height=Math.round(image.naturalHeight*scale);
  const ctx=tile.getContext('2d',{willReadFrequently:true})!;
  ctx.drawImage(image,0,0,tile.width,tile.height);
  const pixels=ctx.getImageData(0,0,tile.width,tile.height);
  const data=pixels.data;
  for(let i=0;i<data.length;i+=4){
    const r=data[i],g=data[i+1],b=data[i+2];
    const max=Math.max(r,g,b),min=Math.min(r,g,b);
    // Keep the existing alpha and feather white matte pixels, including JPEG edges.
    data[i+3]*=Math.min(1,(250-min)/150);
    if(max-min<48){
      data[i]=231;data[i+1]=242;data[i+2]=255;
    }else{
      const boost=Math.max(0,215-max);
      data[i]=r+boost;data[i+1]=g+boost;data[i+2]=b+boost;
    }
  }
  ctx.putImageData(pixels,0,0);
  return tile;
}

type Decal = {image:HTMLImageElement; pixels:HTMLImageElement|HTMLCanvasElement};
function paintMap(images:(Decal|undefined)[],caption:string){
  const map=document.createElement('canvas');
  // Supersample the artwork independently of the planet's screen resolution.
  map.width=matchMedia('(pointer:coarse)').matches ? 2048 : 4096;
  map.height=map.width/2;
  const ctx=map.getContext('2d')!;
  ctx.imageSmoothingQuality='high';
  const scale=map.width/tau;
  sites.forEach(({lon,lat},i)=>{
    const decal=images[i-1];
    if(i && !decal)return;
    ctx.save();
    ctx.translate((Math.PI+lon)*scale,(Math.PI/2-lat)*scale);
    ctx.scale(1/Math.cos(lat),1);
    const w=2*halfWidth*scale,h=2*halfHeight*scale;
    // Duplicate the antimeridian so a logo never breaks at the texture seam.
    for(const x of lon===Math.PI?[0,-map.width*Math.cos(lat)]:[0]){
      ctx.save();ctx.translate(x,0);
      ctx.beginPath();ctx.roundRect(-w/2,-h/2,w,h,34);
      ctx.fillStyle='#050d27e6';ctx.fill();
      ctx.strokeStyle=i?'#b8e3ff80':'#affaff';ctx.lineWidth=i?2:4;
      if(!i)ctx.setLineDash([12,9]);
      ctx.stroke();ctx.clip();
      if(!i){
        ctx.fillStyle='#edffff';ctx.font='bold '+Math.round(h*.28)+'px system-ui';ctx.textAlign='center';
        const [first,second]=caption.split('|');
        ctx.fillText(first,0,-h*.055,w-24);ctx.fillText(second,0,h*.29,w-24);
      }else if(decal){
        const {image}=decal;
        const zoom=/-Logo\.svg/.test(image.src)?1.11:/seven.png/.test(image.src)?3.4:/deuber.png/.test(image.src)?1.35:1;
        const k=Math.min(w*.79/image.naturalWidth,h*.72/image.naturalHeight)*zoom;
        const dx=image.naturalWidth*k,dy=image.naturalHeight*k;
        ctx.drawImage(decal.pixels,-dx/2,-dy/2,dx,dy);
      }
      ctx.restore();
    }
    ctx.restore();
  });
  return map;
}

export function PartnerGlobe({partners,rotation,label,caption,onContact}:{
  partners:Partner[];rotation:RefObject<GlobeView>;label:string;caption:string;onContact:()=>void;
}){
  const grip=useRef<{el:HTMLDivElement;id:number;x:number;y:number;yaw:number;pitch:number;radius:number;drag:boolean}|null>(null);
  const links=useRef<HTMLDivElement>(null);
  const release=useCallback((pointerId?:number)=>{
    const g=grip.current;
    if(!g || (pointerId!==undefined && g.id!==pointerId))return;
    grip.current=null;
    delete g.el.dataset.dragging;
    if(g.el.hasPointerCapture(g.id))g.el.releasePointerCapture(g.id);
  },[]);
  useEffect(()=>{
    // A window switch can swallow pointerup. Never resume that gesture on return.
    const reset=()=>release();
    const end=(e:PointerEvent)=>release(e.pointerId);
    window.addEventListener('blur',reset);
    document.addEventListener('visibilitychange',reset);
    window.addEventListener('pointerup',end);
    window.addEventListener('pointercancel',end);
    return ()=>{
      reset();
      window.removeEventListener('blur',reset);
      document.removeEventListener('visibilitychange',reset);
      window.removeEventListener('pointerup',end);
      window.removeEventListener('pointercancel',end);
    };
  },[release]);
  useEffect(()=>{
    let live=true;
    // A cached page can decode all logos at once. Separate the matte pixel
    // scans and atlas composition so they never share a single long microtask.
    const schedule=(work:()=>void)=>{
      if(window.requestIdleCallback)window.requestIdleCallback(work,{timeout:350});
      else window.setTimeout(work,0);
    };
    const decals:(Decal|undefined)[]=new Array(partners.length);
    let remaining=partners.length;
    partners.forEach((partner,index)=>{
      const image=new Image();
      image.decoding='async';
      image.src='/lucidverse/web-studio/'+partner.logo;
      void image.decode().catch(()=>{}).then(()=>{
        if(!live)return;
        schedule(()=>{
          if(!live)return;
          if(image.naturalWidth)decals[index]={image,pixels:decalFor(image)};
          if(--remaining===0)schedule(()=>{
            if(live)rotation.current.map=paintMap(decals,caption);
          });
        });
      });
    });
    return ()=>{live=false};
  },[partners,rotation,caption]);
  function hit(el:HTMLElement,x:number,y:number){
    const rect=el.getBoundingClientRect();
    const u=(x-rect.left)*2/rect.width-1,v=1-(y-rect.top)*2/rect.height;
    if(u*u+v*v>1)return -1;
    const z=Math.sqrt(1-u*u-v*v);
    const {shownYaw:a,shownPitch:b}=rotation.current;
    const lat=Math.asin(v*Math.cos(b)+z*Math.sin(b));
    const lon=Math.atan2(u,z*Math.cos(b)-v*Math.sin(b))+a;
    return sites.findIndex(s=>Math.abs(lat-s.lat)<halfHeight &&
      Math.abs(Math.atan2(Math.sin(lon-s.lon),Math.cos(lon-s.lon)))*Math.cos(s.lat)<halfWidth);
  }
  return <div className="partner-orbit" role="group" tabIndex={0} aria-label={label}
    onKeyDown={e=>{
      const view=rotation.current;
      if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
      e.preventDefault();
      if(e.key==='ArrowRight')view.yaw-=.34;
      if(e.key==='ArrowLeft')view.yaw+=.34;
      if(e.key==='ArrowUp')view.pitch=clampPitch(view.pitch-.28);
      if(e.key==='ArrowDown')view.pitch=clampPitch(view.pitch+.28);
    }}
    onPointerDown={e=>{
      if(!e.isPrimary||e.button!==0)return;
      const {yaw,pitch}=rotation.current;
      release();
      e.currentTarget.setPointerCapture(e.pointerId);
      grip.current={el:e.currentTarget,id:e.pointerId,x:e.clientX,y:e.clientY,yaw,pitch,radius:Math.max(1,e.currentTarget.clientWidth/2),drag:false};
    }}
    onPointerMove={e=>{
      const g=grip.current;
      if(g && g.id===e.pointerId && (!(e.buttons&1) || !g.el.hasPointerCapture(g.id) || g.el.inert)){
        release(g.id);
        return;
      }
      if(!g||e.pointerId!==g.id){
        const i=hit(e.currentTarget,e.clientX,e.clientY);
        const cursor=i===0||partners[i-1]?.path?'pointer':'grab';
        const title=i===0?caption.replace('|',' '):partners[i-1]?.title??'';
        if(e.currentTarget.style.cursor!==cursor)e.currentTarget.style.cursor=cursor;
        if(e.currentTarget.title!==title)e.currentTarget.title=title;
        return;
      }
      const dx=e.clientX-g.x,dy=e.clientY-g.y;
      if(!g.drag){
        if(Math.hypot(dx,dy)<5)return;
        g.drag=true;
        e.currentTarget.dataset.dragging='';
      }
      rotation.current.yaw=g.yaw-dx/g.radius;
      rotation.current.pitch=clampPitch(g.pitch+dy/g.radius);
    }}
    onLostPointerCapture={e=>release(e.pointerId)}
    onPointerCancel={e=>release(e.pointerId)}
    onPointerUp={e=>{
      const g=grip.current;
      if(!g||g.id!==e.pointerId)return;
      release(g.id);
      if(g.drag || e.button!==0 || g.el.inert || Math.hypot(e.clientX-g.x,e.clientY-g.y)>=5)return;
      const i=hit(e.currentTarget,e.clientX,e.clientY);
      if(i===0)onContact();
      else if(i>0)links.current?.querySelector<HTMLAnchorElement>('[data-index="'+i+'"]')?.click();
    }}>
    <div className="partner-links" ref={links} onPointerDown={e=>e.stopPropagation()}>
      <button onClick={onContact}>{caption.replace('|',' ')}</button>
      {partners.map((p,i)=>p.path?<a key={p.title} data-index={i+1} href={p.path} target="_blank" rel="noopener noreferrer">{p.title}</a>:<span key={p.title}>{p.title}</span>)}
    </div>
  </div>
}
