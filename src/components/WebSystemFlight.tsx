import type { GlobeView } from '../pages/PartnerGlobe';
import { getFxQuality } from '../hooks/fxQuality';
import { setNeonSunHover } from './experienceSound';
import { neonSun, sunResponse } from './neonSun';
import { useEffect, useRef, type RefObject } from 'react';
import './WebSystemFlight.css';

type FlightProps = { progress: RefObject<number>; intensity: number; rotation: RefObject<GlobeView> };
const worlds = [
  {size:3.1,tint:[.27,.78,1]},
  {size:1.04,tint:[.75,.39,1]},
  {size:.91,tint:[.22,1,.85]},
  {size:1.13,tint:[1,.62,.25]},
  {size:1,tint:[.35,.54,1]},
  {size:1.16,tint:[1,.34,.65]},
  {size:.98,tint:[.54,.9,1]},
];
const step=Math.PI/3;
const smooth=(t:number)=>t*t*(3-2*t);
const renderBudget={
  high:     {maxDpr:1.35, pixels:1_800_000, flight:1},
  balanced: {maxDpr:1.2,  pixels:1_500_000, flight:.88},
  low:      {maxDpr:1,    pixels:1_050_000, flight:.8},
};

const vertex = `
attribute vec2 corner;
uniform vec2 center, radius;
uniform float station, pixels, time;
uniform vec2 partnerView;
varying vec2 disc;
varying vec3 ringPosition;
void main(){
  // The inclined rings end at radius 1.98 (vertical extent < 1.1).
  // Beyond 1.36 the globe halo is below the fragment alpha cutoff.
  vec2 extent = station > .5 && pixels >= 4. ? vec2(2.,1.4) : vec2(2.25);
  disc = corner * extent;
  // The inclined ring plane is affine, so four vertices suffice for its
  // rotation, flattening and depth. Keep only the radius test per fragment.
  float tilt=station==6. ? .045 : .39*sin(station*1.6)+.06*sin(time*.24+station);
  float spread=station==6. ? .253+.079*smoothstep(.72,1.52,abs(partnerView.y)) : .31+.055*sin(station);
  vec2 tilted=mat2(cos(tilt),-sin(tilt),sin(tilt),cos(tilt))*disc;
  ringPosition=vec3(tilted.x,tilted.y/spread,-tilted.y*sqrt(1.-spread*spread)/spread);
  gl_Position = vec4(center + disc * radius, 0., 1.);
}`;

// A spherical normal field and the plane of the rings share one depth test in disc space.
// This keeps the rings correctly occluded even as each station passes the camera.
const material = `
precision highp float;
varying vec2 disc;
varying vec3 ringPosition;
uniform float time, station, pixels, opacity, fineGrains;
uniform vec2 partnerView;
uniform sampler2D partnerMap, louisLogo, fitnessLogo, louisFilm;
uniform float filmWeight, markLift;
uniform vec3 sunCursor;
uniform vec3 tint;
uniform sampler2D clouds;
const float TAU = 6.2831853;
mat2 turn(float a){return mat2(cos(a),-sin(a),sin(a),cos(a));}
float stroke(float dist,float width){return 1.-smoothstep(width,width+1.4/pixels,abs(dist));}
${neonSun}
// Discrete orbiting grains in polar coordinates, with a different speed per lane.
float dust(float angle,float radius,float lanes,float count,float speed){
  float lane=floor(radius*lanes);
  vec2 uv=vec2((angle/TAU-time*speed*(.85+.22*hash(vec2(lane,station))))*count,radius*lanes);
  vec2 cell=vec2(mod(floor(uv.x),count),lane);
  float seed=hash(cell);
  vec2 offset=fract(uv)-.5+.47*(vec2(seed,hash(cell+7.))-.5);
  float size=mix(.11,.38,seed);
  return (1.-smoothstep(size*.24,size,length(offset)))*seed*seed*(.8+.2*sin(time*2.+seed*92.));
}
// Below a pixel, keep the average light of the fine layer. The coarse
// particles keep the same seeds and orbits at every quality level.
float fineDust(float angle,float radius,float lanes,float count,float speed){
  if(fineGrains<=0.)return .035;
  return mix(.035,dust(angle,radius,lanes,count,speed),fineGrains);
}
// A tangent projection avoids the longitude seam and pinching at the poles.
vec3 polarMark(vec3 base, vec3 n, float z){
  vec2 q=vec2(n.x,sign(n.y)*n.z);
  float d=length(q);
  float visible=smoothstep(.04,.4,z)*(1.-smoothstep(.48,.55,d));
  vec3 violet=vec3(.39,.11,1.);
  vec3 ink=base*(.29+.71*smoothstep(.26,.55,d))+violet*.13;
  if(n.y>0.){
    vec4 mark=texture2D(louisLogo,.5+q/.58);
    vec3 film=texture2D(louisFilm,.5+q/(1.10+.16*markLift)).rgb;
    ink+=violet*markLift*.32*exp(-16.*d*d);
    ink+=mix(mark.rgb*mark.a,film,filmWeight)*1.32;
  }else{
    vec2 uv=.5+q/.64;
    vec4 mark=texture2D(fitnessLogo,uv);
    float phase=fract(time*.33);
    float wave=exp(-55.*pow(abs(uv.y+phase*1.65-1.32),2.));
    float echo=exp(-70.*abs(d-.3-.21*phase))*(1.-phase);
    // Keep both moving highlights inside the transparent logo silhouette.
    float inside = 1.-step(.32,max(abs(q.x),abs(q.y)));
    vec3 shine = wave*vec3(.45,.82,1.) + violet*(.48*echo+.15*wave);
    ink+=inside*mark.a*(mark.rgb*1.35+shine);
  }
  return mix(base,ink,visible);
}
vec4 saturn(float radius,float angle){
  float x=(radius-1.04)/.94;
  float gold=exp(-abs(x-.21)*12.)+.64*exp(-abs(x-.41)*24.);
  float teal=exp(-abs(x-.64)*11.);
  float rose=exp(-abs(x-.84)*30.);
  vec3 bands=vec3(1.,.53,.16)*gold+vec3(.18,.84,.83)*teal+vec3(1.,.55,.76)*rose;
  float threads=.56+.12*sin(x*137.)+.14*cos(x*256.);
  float grains=fineDust(angle,radius,44.,425.,.016)+dust(angle,radius,24.,240.,.021);
  float embers=dust(angle,radius,11.,126.,.013);
  float density=threads+1.6*grains;
  vec3 light=bands*density+mix(vec3(1.,.75,.39),vec3(.79,1.,1.),smoothstep(.4,.6,x))*(.36*grains+.85*embers);
  float fade=smoothstep(0.,.11,x)*(1.-smoothstep(.86,1.,x));
  return vec4(light,clamp((gold+teal+rose)*density+.42*grains+embers,0.,.94))*fade;
}
void main() {
  vec2 p = disc;
  if(station<.5){
    if(dot(p,p)>2.25*2.25)discard;
    gl_FragColor=renderSun(p,clouds,time,sunCursor)*opacity;
    return;
  }
  float r = length(p);
  // Outside the halo, only ring fragments can pass the alpha cutoff.
  float ringR=length(ringPosition.xy);
  if(r>1.36 && pixels>=4. && ringR>=1.98) discard;
  float mask = 1.-smoothstep(1.-1./pixels,1.+1./pixels,r);
  float halo = .18 * exp(-max(0.,r-1.)*10.);
  vec3 col = tint*halo;
  float alpha = halo;
  float z = sqrt(max(0.,1.-r*r));
  if (mask > 0.) {
    vec3 normal=normalize(vec3(p,z));
    vec3 n=normal;
    if(station==6.){
      n.yz=turn(partnerView.y)*n.yz;
      n.xz=turn(partnerView.x)*n.xz;
    }else{
      n.xy = turn(.30+station*.47)*n.xy;
      n.xz = turn(.7 + time*.041 + station)*n.xz;
    }
    float lon = atan(n.x,n.z)/TAU+.5;
    float lat = asin(clamp(n.y,-1.,1.))/3.141593+.5;
    vec2 uv=vec2(lon,lat);
    float relief=texture2D(clouds,uv).g;
    float mineral=texture2D(clouds,uv*2.+relief*.09).r;
    float l=max(dot(normal,normalize(vec3(-.64,.74,.43))),0.);
    float edge=pow(1.-z,2.1);
    float cloud=smoothstep(.22,.82,relief)*(.4+.6*mineral);
    float gridWidth=1./max(52.,pixels);
    vec2 grid=abs(fract(uv*vec2(34.+station*3.,22.+station)+.5)-.5);
    float gridInk=1.-smoothstep(.007,.017+gridWidth*13.,min(grid.x,grid.y));
    // Parallel engraved contours pick up a fine, broken reflection on the lit face.
    float vein=abs(fract((relief*.7+lat*.6)*26.)-.5);
    float etching=(1.-smoothstep(.025,.055+gridWidth*8.,vein))*smoothstep(.13,.5,relief);
    vec3 base=vec3(.012,.019,.058)+tint*(.08+cloud*.48)*(.16+.96*l);
    float reflection=normal.x*-.46+normal.y*.74+normal.z*.36 + .10*relief;
    float broad=exp(-19.*abs(reflection-.59));
    float filament=exp(-82.*abs(reflection-.64));
    base+=tint*(broad*.19+filament*.55)*(cloud*.7+.25);
    base+=tint*(gridInk*(.055+.16*l) + etching*(.07+.22*l)) * smoothstep(13.,72.,pixels);
    base+=mix(vec3(.48,.22,.93),tint,smoothstep(-.8,.65,p.y))*(edge*.84+pow(1.-z,7.)*.48);
    base+=vec3(.58,.78,.96)*pow(max(0.,dot(normal,normalize(vec3(-.60,.62,.47)))),38.)*(.25+.8*cloud);
    if(station==6. && abs(n.y)>.83){
      base=polarMark(base,n,z);
    }else if(station==6.){
      // Longitude wraps by one full turn at the rear. Sample a continuous
      // coordinate there so mip selection never blurs a vertical row of pixels.
      float rearLon=atan(-n.x,-n.z)/TAU;
      vec4 front=texture2D(partnerMap,vec2(lon,1.-lat));
      vec4 rear=texture2D(partnerMap,vec2(rearLon,1.-lat));
      vec4 decal=mix(front,rear,smoothstep(.22,.28,abs(lon-.5)));
      base=mix(base,decal.rgb*(.82+.18*z),decal.a*smoothstep(.04,.32,z));
    }
    col=mix(col,base,mask);alpha=mix(alpha,1.,mask);
  }
  if((r>1. || ringPosition.z>z) && ringR>1.04 && ringR<1.98){
    float angle=atan(ringPosition.y,ringPosition.x);
    if(station==6.){
      vec4 rings=saturn(ringR,angle);
      col=col*(1.-rings.a)+rings.rgb;
      alpha+=rings.a*(1.-alpha);
    }else{
      float r0=ringR+.025*sin(3.*angle+time*.68+station);
      float lane=exp(-abs(r0-1.42)*10.);
      float cloud=exp(-abs(r0-1.48)*5.);
      float sparks=fineDust(angle,r0,18.,174.,.046)+dust(angle,r0,8.,80.,.028);
      float arc=stroke(r0-1.4,.007)*.3+stroke(r0-1.57,.003)*.19;
      float amount=clamp(arc+.31*lane+cloud*sparks*2.,0.,1.);
      vec3 metal=mix(tint,vec3(.79,.76,1.),.3+.23*cos(angle-time*.5));
      col=mix(col,metal+sparks*.75,amount);alpha=alpha+amount*(1.-alpha);
    }
  }
  if(alpha<.005) discard;
  gl_FragColor=vec4(col*opacity,alpha*opacity);
}`;

const pointsVertex = `
attribute vec4 point;
attribute float brightness;
uniform vec3 camera, orbitShape;
uniform vec2 projection;
varying float alpha;
void main(){
  bool ring=brightness<0.;
  vec3 pos=point.xyz;
  if(ring) pos=vec3(point.x*orbitShape.x,point.y*orbitShape.y+1.08*point.y*point.y,-7.1*point.y);
  float dz=camera.z-pos.z;
  gl_Position=dz<(ring?1.:.8) ? vec4(2.,2.,0.,1.)
    : vec4((pos.xy-camera.xy)*vec2(2.13/projection.x,2.13),0.,dz);
  gl_PointSize=(ring?point.w:min(4.,1.+point.w*20./max(.8,dz)))*projection.y;
  alpha=ring ? .45-.29*orbitShape.z : .16+brightness*.64;
}`;
const pointsFragment = `
precision mediump float;
varying float alpha;
void main(){vec2 p=gl_PointCoord*2.-1.;float a=(1.-smoothstep(.05,1.,length(p)))*alpha;
gl_FragColor=vec4(vec3(.63,.78,1.)*a,a);}`;

function makeProgram(gl: WebGLRenderingContext, vs: string, fs: string) {
  const program=gl.createProgram();
  if (!program) return null;
  for (const [type, code] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]] as const) {
    const shader=gl.createShader(type);
    if(!shader){gl.deleteProgram(program);return null;}
    gl.shaderSource(shader,code);gl.compileShader(shader);
    gl.attachShader(program,shader);gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if(gl.getProgramParameter(program,gl.LINK_STATUS))return program;
  gl.deleteProgram(program);return null;
}

export function WebSystemFlight({progress:scrollProgress,intensity,rotation}: FlightProps) {
  const canvas=useRef<HTMLCanvasElement>(null);
  const effects=useRef(intensity);
  useEffect(()=>{effects.current=intensity;},[intensity]);
  useEffect(()=>{
    const node=canvas.current!;
    const gl=node.getContext('webgl',{alpha:true,antialias:false,depth:false,powerPreference:'low-power'});
    if(!gl)return;
    const planet=makeProgram(gl,vertex,material),stars=makeProgram(gl,pointsVertex,pointsFragment);
    if(!planet||!stars){if(planet)gl.deleteProgram(planet);if(stars)gl.deleteProgram(stars);return;}
    const where=(name:string)=>gl.getUniformLocation(planet,name);
    const fineGrains=where('fineGrains');
    const uniforms={partnerView:where('partnerView'),partnerMap:where('partnerMap'),sunCursor:where('sunCursor'),center:where('center'),radius:where('radius'),time:where('time'),station:where('station'),pixels:where('pixels'),opacity:where('opacity'),tint:where('tint')};
    const quad=gl.createBuffer(),starBuffer=gl.createBuffer(),texture=gl.createTexture();
    const corner=gl.getAttribLocation(planet,'corner'),point=gl.getAttribLocation(stars,'point');
    gl.bindBuffer(gl.ARRAY_BUFFER,quad);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
    gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,1,1,0,gl.RGB,gl.UNSIGNED_BYTE,new Uint8Array([95,85,90]));
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    const image=new Image();let dirty=true;
    image.onload=()=>{gl.bindTexture(gl.TEXTURE_2D,texture);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,image);dirty=true;};
    image.src='/lucidverse/websites-surface.webp';
    gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    let seed=8463;
    const noise=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
    // Stars and orbit samples are immutable. Reproject them in the vertex
    // shader instead of rebuilding and uploading the point buffer on scroll.
    const brightness=gl.getAttribLocation(stars,'brightness');
    const camera=gl.getUniformLocation(stars,'camera');
    const projection=gl.getUniformLocation(stars,'projection');
    const orbitShape=gl.getUniformLocation(stars,'orbitShape');
    const starCount=850,samples=420;
    const coords=new Float32Array((starCount+samples)*5);
    for(let i=0;i<starCount;i++){
      const k=i*5;
      coords[k]=(noise()-.5)*95;coords[k+1]=(noise()-.5)*70;coords[k+2]=8-noise()*128;
      coords[k+4]=noise();coords[k+3]=noise();
    }
    for(let i=0;i<samples;i++){
      const angle=i*Math.PI*2/samples,k=(starCount+i)*5;
      coords[k]=Math.cos(angle);coords[k+1]=Math.sin(angle);
      coords[k+3]=i%7===0?2.5:1.6;coords[k+4]=-1;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER,starBuffer);
    gl.bufferData(gl.ARRAY_BUFFER,coords,gl.STATIC_DRAW);
    const bodies=worlds.map((world,i)=>({...world,i,x:0,y:0,z:0}));
    const depthOrder=bodies.slice();
    const target={x:0,y:0,z:0};
    const targets=Array.from(node.closest('.web-tour')!.querySelectorAll<HTMLElement>('.web-orbit-target'));
    for(const target of targets){target.style.left='0';target.style.top='0';}
    let previewTime=0;
    let hover=0, pointer:PointerEvent|null=null, localX=0, localY=0;
    let stageLeft=0,stageTop=0;
    const trackSun=(event:PointerEvent)=>{
      if(oldProgress<1 && !motion.matches && effects.current>0)dirty=true;
      pointer=event.pointerType==='touch'?null:event;
    };
    const resetSun=()=>{previewTime=Infinity;pointer=null;setNeonSunHover(false)};
    document.addEventListener('pointermove',trackSun,{passive:true});
    document.addEventListener('pointerleave',resetSun);
    window.addEventListener('blur',resetSun);
    let frame=0,clock=0,previous=0,shown=true,oldProgress=-1,oldIntensity=-1;
    let width=1,height=1,dpr=1,compact=false,narrow=false,orbitX=0,orbitY=0;
    const readQuality=()=>effects.current<=.5?'low':getFxQuality();
    let quality=readQuality(),deviceDpr=1,renderHeight=1;
    let resolution=1,slowFrames=0,movingFor=0,recovery=0,grainMix=1;
    const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
    // Scale a centred viewport during motion. The backing buffer stays allocated
    // across gestures and the clipping parent keeps the same pointer coordinates.
    const setViewport=()=>{
      const x=Math.round(node.width*(1-resolution)*.5),y=Math.round(node.height*(1-resolution)*.5);
      const renderWidth=node.width-2*x;
      renderHeight=node.height-2*y;
      dpr=renderHeight/height;
      gl.viewport(x,y,renderWidth,renderHeight);
      node.style.transform=resolution===1?'':`scale(${node.width/renderWidth},${node.height/renderHeight})`;
    };
    const sizeBuffer=()=>{
      deviceDpr=window.devicePixelRatio || 1;
      const budget=renderBudget[quality];
      const density=Math.min(deviceDpr,narrow && quality!=='low'?1.65:budget.maxDpr,1950/Math.max(width,height),Math.sqrt(budget.pixels/(width*height)));
      const w=Math.max(1,Math.round(width*density)),h=Math.max(1,Math.round(height*density));
      if(node.width!==w)node.width=w;
      if(node.height!==h)node.height=h;
      setViewport();
      dirty=true;
    };
    const measureOrigin=()=>{
      const rect=node.parentElement!.getBoundingClientRect();
      stageLeft=rect.left;stageTop=rect.top;
    };
    const resize=()=>{
      measureOrigin();
      width=Math.max(1,node.clientWidth);height=Math.max(1,node.clientHeight);
      narrow=width<=560 || (width<=720 && height>=width);
      compact=!narrow && height<=520;
      orbitX=compact?.65:.5;
      orbitY=compact?.62:.52;
      for(const body of bodies)body.size=worlds[body.i].size*Math.min(1,width/height*(body.i?1.52:1.23));
      sizeBuffer();
    };
    const observer=new ResizeObserver(resize);observer.observe(node);resize();
    const logos=node.closest('.web-tour')!.querySelector<HTMLElement>('.partner-orbit')!;
    let lastReveal=-1,lastWidth=0;
    const decals=gl.createTexture();
    const anisotropy=gl.getExtension('EXT_texture_filter_anisotropic');
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D,decals);
    if(anisotropy)gl.texParameterf(gl.TEXTURE_2D,anisotropy.TEXTURE_MAX_ANISOTROPY_EXT,
      Math.min(4,gl.getParameter(anisotropy.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.activeTexture(gl.TEXTURE0);
    const filmWeight=where('filmWeight'),markLift=where('markLift');
    gl.useProgram(planet);
    const marks=['louisLogo','fitnessLogo','louisFilm'].map((name,i)=>{
      const id=gl.createTexture();
      gl.uniform1i(where(name),2+i);
      gl.activeTexture(gl.TEXTURE2+i);
      gl.bindTexture(gl.TEXTURE_2D,id);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.activeTexture(gl.TEXTURE0);
      return id;
    });
    function uploadMark(index:number,source:TexImageSource){
      gl!.activeTexture(gl!.TEXTURE2+index);
      gl!.texImage2D(gl!.TEXTURE_2D,0,gl!.RGBA,gl!.RGBA,gl!.UNSIGNED_BYTE,source);
      gl!.activeTexture(gl!.TEXTURE0);
    }
    const stills=['louis','fitness'].map((name,i)=>{
      const img=new Image();
      img.onload=()=>{uploadMark(i,img);dirty=true;};
      img.src='/lucidverse/web-studio/pole-'+name+'.png';
      return img;
    });
    const clip=document.createElement('video');
    clip.muted=true;clip.playsInline=true;
    let active=false,lastTime=-1,videoFrame:number|undefined,decodedTime=-1;
    function onDecoded(_:number,frame:VideoFrameCallbackMetadata){
      decodedTime=frame.mediaTime;
      videoFrame=clip.requestVideoFrameCallback(onDecoded);
    }
    function stopDecoding(){
      if(videoFrame!==undefined)clip.cancelVideoFrameCallback(videoFrame);
      videoFrame=undefined;
      clip.pause();
    }
    function playLogo(stardust:boolean){
      stopDecoding();
      lastTime=decodedTime=-1;
      clip.loop=stardust;
      clip.src=stardust?'/stardust/fallback.mp4':'/lucidverse/web-studio/pole-louis.mp4';
      if('requestVideoFrameCallback' in clip)videoFrame=clip.requestVideoFrameCallback(onDecoded);
      clip.play().catch(()=>{}); // Keep the still when autoplay is unavailable.
    }
    clip.onended=()=>{if(active && !clip.loop)playLogo(true);};
    function playMark(enabled:boolean){
      if(active===enabled)return;
      active=enabled;
      if(enabled)playLogo(false);
      else stopDecoding();
    }
    const layer=targets[0].parentElement!;
    let offset=0, spin=0;
    let gripLeft=0,gripTop=0;
    let grip:{id:number,x:number,y:number,time:number,active:boolean,slide:number}|null=null;
    const grab=(e:PointerEvent)=>{
      if(!e.isPrimary || e.button!==0)return;
      if(grip)release();
      spin=0;
      // The layer is sticky for the entire drag. Measure it once, before
      // pointer capture or style changes, not at every high-rate pointer sample.
      const bounds=layer.getBoundingClientRect();
      gripLeft=bounds.left;gripTop=bounds.top;
      grip={id:e.pointerId,x:e.clientX,y:e.clientY,time:e.timeStamp,active:false,slide:0};
    };
    const drag=(e:PointerEvent)=>{
      if(!grip || grip.id!==e.pointerId)return;
      if(!(e.buttons&1) || layer.hidden || (grip.active && !layer.hasPointerCapture(e.pointerId))){
        release();
        return;
      }
      const dx=e.clientX-grip.x,dy=e.clientY-grip.y;
      if(!grip.active){
        if(Math.hypot(dx,dy)<7)return;
        if(e.pointerType==='touch' && Math.abs(dy)>Math.abs(dx)){grip=null;return;}
        layer.setPointerCapture(e.pointerId);
        layer.dataset.dragging='';
        grip.active=true;
      }
      // Project movement onto the tangent of the flattened orbit.
      const x=(grip.x-gripLeft-width*orbitX)/Math.min(width*.33,height*.445);
      const y=(height*orbitY-grip.y+gripTop)/(height*.18);
      if(!grip.slide && (e.pointerType==='touch' || Math.hypot(x,y)<.32 ||
        (Math.abs(y)<.35 && Math.abs(dx)>Math.abs(dy)*2))){
        grip.slide=y>.12?-1:1;
      }
      const delta=grip.slide ? grip.slide*dx*6/width :
        (-y*dx/Math.min(width*.33,height*.445)-x*dy/(height*.18))/Math.max(.45,x*x+y*y);
      offset+=delta;
      spin=.6*spin+.4*Math.max(-4,Math.min(4,delta*1000/Math.max(8,e.timeStamp-grip.time)));
      grip.x=e.clientX;grip.y=e.clientY;grip.time=e.timeStamp;dirty=true;
    };
    const release=(e?:Event)=>{
      if(!grip || (e && 'pointerId' in e && e.pointerId!==grip.id))return;
      if(e?.type==='lostpointercapture' && e.target!==layer)return;
      if(e?.type!=='pointerup'||e.timeStamp-grip.time>90||motion.matches)spin=0;
      if(layer.hasPointerCapture(grip.id))layer.releasePointerCapture(grip.id);
      delete layer.dataset.dragging;
      grip=null;
    };
    const preventLinkDrag=(e:DragEvent)=>e.preventDefault();
    layer.addEventListener('dragstart',preventLinkDrag);
    layer.addEventListener('pointerdown',grab);
    window.addEventListener('pointermove',drag);
    window.addEventListener('pointerup',release,true);
    window.addEventListener('pointercancel',release,true);
    layer.addEventListener('lostpointercapture',release);
    document.addEventListener('visibilitychange',release);
    window.addEventListener('blur',release);
    function draw(now:number){
      frame=requestAnimationFrame(draw);
      if(grip && layer.hidden)release();
      const raw=scrollProgress.current,fx=effects.current;
      const limited=Math.max(0,Math.min(worlds.length-1,raw));
      const still=motion.matches || fx<=0;
      const dt=previous?Math.min(.09,(now-previous)/1000):0;
      // Ease wheel steps without delaying the initial frame or restored scroll position.
      const progress=still?Math.round(limited):!previous||Math.abs(oldProgress-limited)<.001
        ?limited:limited+(oldProgress-limited)*Math.exp(-dt*18);
      // After a resize at the footer, the sticky layer can be above the
      // viewport. Refresh its origin once when the sun comes back into view.
      if(progress<1 && (oldProgress>=1 || !previous))measureOrigin();
      const view=rotation.current;
      if(view.map){
        gl!.activeTexture(gl!.TEXTURE1);
        gl!.texImage2D(gl!.TEXTURE_2D,0,gl!.RGBA,gl!.RGBA,gl!.UNSIGNED_BYTE,view.map);
        gl!.generateMipmap(gl!.TEXTURE_2D);
        gl!.activeTexture(gl!.TEXTURE0);
        // texImage2D copies its source. Drop the decoded atlas and its
        // backing store (32 MiB at 4096 × 2048) until the artwork changes.
        view.map.width=0;
        view.map=null;
        dirty=true;
      }
      const ease=(from:number,to:number)=>still||Math.abs(to-from)<.0001?to:from+(to-from)*(1-Math.exp(-dt*22));
      const turning=view.yaw!==view.shownYaw||view.pitch!==view.shownPitch;
      if(turning){
        view.shownYaw=ease(view.shownYaw,view.yaw);
        view.shownPitch=ease(view.shownPitch,view.pitch);
        dirty=true;
      }
      const nextQuality=readQuality();
      const resizeBuffer=quality!==nextQuality || deviceDpr!==(window.devicePixelRatio || 1);
      if(!dirty && !resizeBuffer && progress===oldProgress && fx===oldIntensity){
        const interacting=grip || Math.abs(spin)>.01 || hover>.001 || previewTime<1.65 || active;
        if(still || now-previous<(interacting?15:32))return;
      }
      quality=nextQuality;
      // Ignore the first frame after idle (intentionally drawn at 30 Hz).
      // Keep one reduced viewport across closely spaced wheel or drag events.
      const travelling=!still && previous>0 && (progress!==oldProgress || turning || (grip?.active && dirty) || Math.abs(spin)>.1);
      slowFrames=travelling && movingFor>0 && dt>.022?Math.min(6,slowFrames+1):Math.max(0,slowFrames-1);
      movingFor=travelling?movingFor+Math.min(.035,dt):0;
      recovery=travelling?0:recovery+dt;
      const nextResolution=progress>5.85 && quality!=='low' ? 1 : !previous || still || recovery>1.2 ? 1 : slowFrames>=6 ? .8 :
        movingFor>.07 ? Math.min(resolution,renderBudget[quality].flight) : resolution;
      const changed=nextResolution!==resolution;
      resolution=nextResolution;
      if(resizeBuffer)sizeBuffer();
      else if(changed)setViewport();
      grainMix=still?1:resolution<1?Math.max(0,grainMix-dt*10):Math.min(1,grainMix+dt*5);
      if(!still)clock+=dt*fx;
      previous=now;oldProgress=progress;oldIntensity=fx;dirty=false;
      const aspect=width/height;
      const leg=Math.floor(progress);
      const t=smooth(Math.max(0,Math.min(1,(progress-leg-.035)/.93)));
      const approach=leg===0?t:1;
      if(grip?.active)offset-=still?0:dt*fx*.039;
      else if(!still && !grip){
        offset+=spin*(1-Math.exp(-5*dt))/5;
        spin*=Math.exp(-5*dt);
      }
      const phase=clock*.039+Math.PI+offset;
      const rx=Math.min(10,aspect*7.45);
      const ry=narrow?3.75:4.05;
      const orbit=(body:typeof target,angle:number)=>{
        const sin=Math.sin(angle);
        body.x=rx*Math.cos(angle);body.y=ry*sin+1.08*sin*sin;body.z=-7.1*sin;
      };
      for(let i=1;i<bodies.length;i++)orbit(bodies[i],phase+(i-1)*step);
      // Pull back along the same arc on every leg, including the final approach.
      orbit(target,phase+Math.max(0,leg-1+t)*step);
      const size=bodies[leg].size*(1-t)+bodies[Math.min(leg+1,bodies.length-1)].size*t;
      const transit=Math.sin(t*Math.PI)**2;
      const arrival=leg===6?1:leg===5?t:0;
      const diameter=narrow?Math.min(.245*height,.48*width):Math.min(.49*height,.39*width);
      const cardX=narrow?.38:Math.max(.73,.55+diameter/width*.5);
      const cardY=narrow?Math.max(.278,(140+diameter/2)/height):compact?.61:.525;
      // The hit surface and the rendered partner globe must agree at rest.
      const orbitWidth=Math.min(width*(narrow?.86:.43),height*(narrow?.45:compact?.48:.60));
      const centerX=orbitX*(1-approach)+cardX*(approach-arrival)+(narrow?.50:.66)*arrival;
      const centerY=orbitY*(1-approach)+cardY*(approach-arrival)+(compact?.61:.53)*arrival;
      const overviewDistance=compact?31:narrow && height<680?26:24;
      const distance=overviewDistance*(1-approach)+size*2.13*height*
        ((approach-arrival)/diameter+arrival/orbitWidth)+transit*5;
      const reveal=smooth(Math.max(0,(arrival-.84)/.16));
      if(lastReveal!==reveal){
        if(logos.inert !== (reveal<.95)) logos.inert=reveal<.95;
        logos.style.opacity=String(reveal);
        lastReveal=reveal;
      }
      if(lastWidth!==orbitWidth){
        logos.style.width=orbitWidth+'px';
        lastWidth=orbitWidth;
      }
      const cam={
        x:target.x*approach-(centerX*2-1)*aspect*distance/2.13,
        y:target.y*approach-(1-centerY*2)*distance/2.13,
        z:target.z*approach+distance
      };
      gl!.clearColor(0,0,0,0);gl!.clear(gl!.COLOR_BUFFER_BIT);
      gl!.useProgram(stars);
      gl!.uniform3f(camera,cam.x,cam.y,cam.z);
      gl!.uniform2f(projection,aspect,dpr);
      gl!.uniform3f(orbitShape,rx,ry,approach);
      gl!.bindBuffer(gl!.ARRAY_BUFFER,starBuffer);
      gl!.enableVertexAttribArray(point);gl!.vertexAttribPointer(point,4,gl!.FLOAT,false,20,0);
      gl!.enableVertexAttribArray(brightness);gl!.vertexAttribPointer(brightness,1,gl!.FLOAT,false,20,16);
      gl!.drawArrays(gl!.POINTS,0,starCount+samples);
      gl!.disableVertexAttribArray(point);gl!.disableVertexAttribArray(brightness);
      gl!.useProgram(planet);gl!.bindBuffer(gl!.ARRAY_BUFFER,quad);gl!.enableVertexAttribArray(corner);gl!.vertexAttribPointer(corner,2,gl!.FLOAT,false,0,0);
      gl!.uniform1f(uniforms.time,clock);gl!.uniform1i(uniforms.partnerMap,1);gl!.uniform2f(uniforms.partnerView,view.shownYaw,view.shownPitch);
      playMark(!still && progress>5.6 && view.shownPitch>(active ? .18 : .38));
      // The playback clock advances even between frames. Upload only new pixels.
      const stamp=videoFrame===undefined ? clip.currentTime : decodedTime;
      if(active && !clip.paused && clip.readyState>=2 && !clip.seeking && stamp!==lastTime){
        uploadMark(2,clip);
        lastTime=stamp;
      }
      const playing=active && lastTime>=0 && !clip.paused;
      const weight=playing ? (clip.loop ? smooth(Math.min(1,lastTime/.42)) : smooth(Math.min(1,lastTime/.28,(clip.duration-lastTime)/.28))) : 0;
      gl!.uniform1f(filmWeight,weight);
      gl!.uniform1f(markLift,clip.loop ? weight*smooth(Math.min(1,lastTime/.9)) : 0);
      let overSun=false;
      if(pointer && approach<1){
        const scale=cam.z/1.065/height/bodies[0].size;
        const x=(pointer.clientX-stageLeft-width/2)*scale+cam.x/bodies[0].size;
        const y=(height/2-pointer.clientY+stageTop)*scale+cam.y/bodies[0].size;
        overSun=x*x+y*y<=1;
        if(overSun){localX=x;localY=y;}
      }
      // Demonstrate the same contact once on arrival. Real input takes priority.
      if (still || overSun || grip || approach > 0) previewTime = Infinity;
      previewTime += dt;
      if (previewTime > .35 && previewTime < 1.65) {
        const phase = smooth((previewTime - .35) / 1.3);
        localX = -.68 + 1.36 * phase;
        localY = .18 * Math.sin(phase * Math.PI * 2);
        overSun = true;
      }
      const activeSun = overSun && !grip?.active;
      setNeonSunHover(activeSun);
      hover = still ? 0 : sunResponse(hover, activeSun, dt);
      gl!.uniform3f(uniforms.sunCursor,localX,localY,hover * fx);
      for(const body of depthOrder.sort((a,b)=>a.z-b.z)){
        const i=body.i,dz=cam.z-body.z;
        if(dz<.5)continue;
        const x=(body.x-cam.x)*2.13/(dz*aspect),y=(body.y-cam.y)*2.13/dz,rad=body.size*2.13/dz;
        const hit=targets[i-1];
        if(hit && !layer.hidden){
          hit.style.translate=((x+1)*width*.5).toFixed(2)+'px '+((1-y)*height*.5).toFixed(2)+'px';
          const diameter=Math.max(42,Math.round(rad*height))+'px';
          if(hit.style.width!==diameter)hit.style.width=diameter;
        }
        const nearFade=Math.min(1,Math.max(0,(dz/body.size-.65)/1.7));
        // Keep distant neighbours from flashing through the header at close range.
        const focus=Math.max(0,1-Math.abs(i-progress));
        const context=1-.86*approach*(1-transit)*(1-focus);
        const opacity=context*nearFade*Math.exp(-.018*Math.max(0,dz-distance))*(i===0?1-smooth(approach):1);
        const pixels=rad*.5*renderHeight;
        const ring=i!==0 && pixels>=4;
        if(opacity<.001||Math.abs(x)>1+rad*(ring?2:2.25)/aspect || Math.abs(y)>1+rad*(ring?1.4:2.25))continue;
        if(i!==0){
          const restPixels=rad*.5*node.height;
          const detail=smooth(Math.max(0,Math.min(1,(restPixels-(i===6?60:34))/48)));
          const light=smooth(Math.max(0,Math.min(1,(opacity-.15)/.4)));
          gl!.uniform1f(fineGrains,detail*light*smooth(grainMix));
        }
        gl!.uniform2f(uniforms.center,x,y);gl!.uniform2f(uniforms.radius,rad/aspect,rad);
        gl!.uniform3fv(uniforms.tint,body.tint);gl!.uniform1f(uniforms.station,i);gl!.uniform1f(uniforms.pixels,pixels);gl!.uniform1f(uniforms.opacity,opacity);
        gl!.drawArrays(gl!.TRIANGLE_STRIP,0,4);
      }
      gl!.disableVertexAttribArray(corner);
      if(!node.hasAttribute('data-painted'))node.dataset.painted='';
    }
    function syncVisibility(){
      if(!shown || document.hidden || gl!.isContextLost()){
        resetSun();playMark(false);cancelAnimationFrame(frame);frame=0;previous=0;
      }else if(!frame){
        dirty=true;
        frame=requestAnimationFrame(draw);
      }
    }
    const visibility=new IntersectionObserver(([entry])=>{shown=entry.isIntersecting;syncVisibility();});
    visibility.observe(node);
    document.addEventListener('visibilitychange',syncVisibility);
    const lost=()=>{syncVisibility();delete node.dataset.painted;};
    node.addEventListener('webglcontextlost',lost);
    syncVisibility();
    return ()=>{
      resetSun();
      layer.removeEventListener('dragstart',preventLinkDrag);
      layer.removeEventListener('pointerdown',grab);
      window.removeEventListener('pointermove',drag);
      release();
      window.removeEventListener('pointerup',release,true);
      window.removeEventListener('pointercancel',release,true);
      layer.removeEventListener('lostpointercapture',release);
      document.removeEventListener('visibilitychange',release);
      window.removeEventListener('blur',release);
      document.removeEventListener('pointermove',trackSun);
      document.removeEventListener('pointerleave',resetSun);
      window.removeEventListener('blur',resetSun);
      image.onload=null;node.removeEventListener('webglcontextlost',lost);observer.disconnect();visibility.disconnect();cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange',syncVisibility);
      clip.onended=null;stopDecoding();clip.removeAttribute('src');clip.load();
      stills.forEach(img=>img.onload=null);
      marks.forEach(id=>gl.deleteTexture(id));
      gl.deleteTexture(decals);gl.deleteTexture(texture);gl.deleteBuffer(quad);gl.deleteBuffer(starBuffer);gl.deleteProgram(planet);gl.deleteProgram(stars);
      delete node.dataset.painted;
    };
  },[scrollProgress,rotation]);
  return <div className="ws-flight" aria-hidden="true"><canvas ref={canvas} /></div>;
}

export default WebSystemFlight;
