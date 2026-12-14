
import { Geometry, Mesh, Program, Renderer } from 'ogl';
import { getFxQuality } from '../hooks/fxQuality';

// Cylindrical grain coordinates are projected with the same pitch and radius as the cards.
const vertex = `
precision highp float;
attribute vec4 grain;
uniform vec2 viewport;
uniform float center, radius, sphereRadius, pitch, clock, yaw, wake, loft, pixelRatio;
varying vec3 tint;
varying float shade, halo;
void main(){
  float lane = grain.x, phase = grain.y, seed = grain.z, size = grain.w;
  halo=0.;
  if(size<0.){
    vec2 sky=vec2(phase/6.283185*2.-1.,lane*2.-1.);
    sky.x=fract(sky.x*.5+.5+sin(yaw)*seed*.018)*2.-1.;
    sky.y+=.004*sin(clock*.2+phase);
    vec2 delta=(sky*vec2(1.,-1.)+1.)*.5*viewport-vec2(viewport.x*.5,center);
    bool covered=length(delta)<sphereRadius || length(vec2(delta.x,delta.y/sin(pitch)))<radius;
    gl_Position=vec4(covered?vec2(3.):sky,0.,1.);
    gl_PointSize=pixelRatio*(1.+3.*seed);halo=.75;tint=vec3(.67,.84,1.);
    shade=.48+.22*sin(phase+clock*(.45+seed));return;
  }
  float ember=step(1.,size);
  size=min(size,1.);
  float loose = smoothstep(.83,1.,seed);
  float a = phase - yaw + clock*(.010+.005*(1.-lane)) + wake*loose*.11;
  float swell = sin(a*5.+clock*.44+lane*19.);
  float lift = (.0025*swell + (seed-.5)*.011 + loose*(.016+.013*sin(phase+clock*.63)+abs(wake)*.030))*radius;
  float eddy=sin(phase*7.+clock*.56);
  lift+=ember*radius*(.003+.005*eddy+loft*(.045+.018*eddy));
  a+=ember*wake*.055;
  lane+=.007*swell+.003*sin(phase*9.+lane*23.)+ember*.012*loft;
  float x = sin(a)*radius*lane;
  float z = cos(a)*radius*lane;
  float y = z*sin(pitch)-lift*cos(pitch);
  float cameraDepth = z*cos(pitch)+lift*sin(pitch);
  float d2 = x*x+y*y;
  bool hidden = d2 < sphereRadius*sphereRadius && cameraDepth < sqrt(max(0.,sphereRadius*sphereRadius-d2));
  gl_Position = hidden ? vec4(3.,3.,0.,1.) : vec4(2.*x/viewport.x,1.-2.*(center+y)/viewport.y,0.,1.);
  gl_PointSize = pixelRatio*(.8+size*size*2.9)*(.83+.25*cos(a));
  halo=ember*smoothstep(-.15,.85,cos(a));
  gl_PointSize+=pixelRatio*halo*(5.+6.*seed);
  vec3 copper = mix(vec3(.84,.34,.075), vec3(1.,.86,.55),size);
  vec3 teal = mix(vec3(.045,.46,.48),vec3(.69,.95,.85),size);
  tint = mix(copper,teal,smoothstep(.71,.79,lane));
  tint = mix(tint,vec3(.98,.65,.76), smoothstep(.87,.899,lane)*(1.-smoothstep(.907,.94,lane))*.79);
  shade = (.48+.50*size)*(.84+.16*swell);
}`;
const fragment = `
precision mediump float;
varying vec3 tint;
varying float shade, halo;
void main(){
  vec2 p=gl_PointCoord*2.-1.;
  float r=dot(p,p);
  float alpha=(1.-smoothstep(.35,1.,r))*shade;
  float glint=exp(-6.*dot(p+vec2(.28,.29),p+vec2(.28,.29)));
  alpha=mix(alpha,shade*(exp(-r*5.)*.46+exp(-r*26.)*.54),halo);
  gl_FragColor=vec4((tint*(.79+.21*glint)+.21*glint)*alpha,alpha);
}`;

export function attachMeetRingDust(canvas:HTMLCanvasElement, ring:HTMLElement, sphere:HTMLCanvasElement, pitch:number) {
  let renderer:Renderer;
  try { renderer=new Renderer({canvas,alpha:true,antialias:false,depth:true,webgl:1}); }
  catch { return; }
  const gl=renderer.gl;
  const count=innerWidth<650?20000:46000;
  const skyCount=360;
  const grains=new Float32Array((count+skyCount)*4);
  // Keep the finest grains at the start of the buffer. Moving the first
  // vertex leaves every bright ember, belt and background star in place.
  let fine=0, bright=count;
  // Narrow, densely populated belts with sparse particles in the gaps.
  const belts=[[.465,.038],[.56,.092],[.673,.044],[.784,.085],[.89,.025],[.94,.035]];
  for(let i=0;i<count;i++){
    const [middle,width]=belts[i%belts.length];
    const size=i%407===0?1.1:Math.random()**2;
    const index=size<.17?fine++:--bright;
    grains.set([middle+width*(Math.random()+Math.random()-1),Math.random()*2*Math.PI,Math.random(),size],index*4);
  }
  for(let i=count;i<count+skyCount;i++)grains.set([Math.random(),Math.random()*2*Math.PI,Math.random(),-1],i*4);
  const geometry=new Geometry(gl,{grain:{size:4,data:grains}});
  const uniforms={ viewport:{value:[1,1]},center:{value:0},radius:{value:1},sphereRadius:{value:1},pitch:{value:pitch},clock:{value:0},yaw:{value:0},wake:{value:0},loft:{value:0},pixelRatio:{value:1} };
  const program=new Program(gl,{vertex,fragment,uniforms,transparent:true,depthTest:false,depthWrite:false});
  program.setBlendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  const mesh=new Mesh(gl,{geometry,program,mode:gl.POINTS});

  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let frame=0,last=0,desiredYaw=0,liftVelocity=0;
  let skipped=0;
  function paint(now:number){
    frame=0;
    if(document.hidden)return;
    const dt=Math.min(.08,(now-last)/1000);
    if(dt>=1/32 || reduced.matches){
      last=now;
      const delta=desiredYaw-uniforms.yaw.value;
      const quality=getFxQuality();
      const target=quality==='low'?fine:quality==='balanced'?fine*.5:0;
      skipped=reduced.matches?target:skipped+(target-skipped)*(1-Math.exp(-dt*7));
      const first=Math.round(skipped);
      geometry.setDrawRange(first,count+skyCount-first);
      uniforms.wake.value=reduced.matches?0:uniforms.wake.value*Math.exp(-dt*3)+Math.max(-.35,Math.min(.35,delta))*2;
      const liftTarget=reduced.matches?0:Math.min(1,Math.abs(delta)/dt*.28);
      // A critically damped spring lets dislodged grains settle after the turn.
      for(let elapsed=0;elapsed<dt;){
        const h=Math.min(.012,dt-elapsed);
        liftVelocity+=(36*(liftTarget-uniforms.loft.value)-12*liftVelocity)*h;
        uniforms.loft.value+=liftVelocity*h;elapsed+=h;
      }
      uniforms.yaw.value=desiredYaw;
      if(!reduced.matches)uniforms.clock.value+=dt;
      renderer.render({scene:mesh,frustumCull:false,clear:true});
    }
    if(!reduced.matches)schedule();
  }
  function schedule(){if(!frame&&!document.hidden)frame=requestAnimationFrame(paint);}
  function resize(){
    const box=canvas.parentElement!;
    renderer.dpr=Math.min(devicePixelRatio,1.5);
    renderer.setSize(box.clientWidth,box.clientHeight);
    uniforms.viewport.value=[box.clientWidth,box.clientHeight];
    uniforms.center.value=sphere.offsetTop;
    uniforms.sphereRadius.value=sphere.offsetWidth/2;
    uniforms.radius.value=ring.offsetWidth/2;
    uniforms.pixelRatio.value=renderer.dpr;
    schedule();
  }
  const observer=new ResizeObserver(resize);observer.observe(canvas.parentElement!);
  resize();
  document.addEventListener('visibilitychange',schedule);
  reduced.addEventListener('change',schedule);
  return {setYaw(angle:number){desiredYaw=angle;schedule();},dispose(){
    cancelAnimationFrame(frame);observer.disconnect();document.removeEventListener('visibilitychange',schedule);
    reduced.removeEventListener('change',schedule);geometry.remove();program.remove();gl.getExtension('WEBGL_lose_context')?.loseContext();
  }};
}
