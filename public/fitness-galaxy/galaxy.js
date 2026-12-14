// LUCID FITNESS • lens, accretion flow and stardust. WebGL 2, no dependencies.
const base = new URL('.',import.meta.url);
const quad=`#version 300 es
out vec2 uv;
void main(){
 uv=vec2(gl_VertexID==1?2.:0.,gl_VertexID==2?2.:0.);
 gl_Position=vec4(uv*2.-1.,0.,1.);
}`;
const shared=`#version 300 es
precision highp float;
const float TAU=6.28318530718;
uniform float time,focus,zoom;
uniform vec2 size,mouse;
float sat(float v){return clamp(v,0.,1.);}
mat2 rot(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
float a;
float angle;
float inc;
float unit;
vec2 offset;
float storm;
float cut;
float contour(vec2 q){return q.y*.74+q.x*.44+.059*sin(q.x*10.+q.y*4.)+.016*sin(q.y*32.-q.x*30.);}
float yaw;
vec2 home;
vec2 scale;
float logoAngle;
void tick(){a=time*TAU;
angle=.262+.055*sin(a)+mouse.x*.061;
inc=.316+.039*cos(a)+mouse.y*.046;
unit=3.63/zoom;
offset=vec2(.045*sin(a)+mouse.x*.025,.055*sin(a+.28)-.012+mouse.y*.025);
storm=(smoothstep(.105,.393,time)-smoothstep(.54,.845,time));
cut=1.36-2.8*storm;
yaw=.26*sin(a)+.11*mouse.x+TAU*smoothstep(.328,.692,time);
home=vec2(.012*sin(a),.128+.022*sin(2.*a)+mouse.y*.04);
scale=vec2(1.45,1.52)*(1.+.04*focus);
logoAngle=.034*sin(a);}
`;
const fs=shared+`
in vec2 uv;out vec4 frag;
uniform sampler2D noiseMap,logo;
vec2 pos,p;float r;
void init(){tick();pos=(uv-.5)*vec2(1.7777778,1.)*unit-offset;
p=rot(-angle)*pos;
r=length(p);}
float noise2(vec2 q){return textureLod(noiseMap,q/512.,0.).r;}
float fBm(vec2 q){
 float f=0.;
 mat2 m=mat2(1.71,1.27,-1.27,1.71);
 float amp=.52;
 for(int k=0;k<5;k++){f+=amp*noise2(q);q=m*q+vec2(1.7,-9.6);amp*=.5;}
 return f;
}
float sq(float f){return f*f;}
float bell(float f){return exp(-f*f);}
float halo(float f){return 1./(1.+f*f);}
float ring(float rad,float width){return halo((r-rad)/width);}
vec3 spectrum(float v,float side){
 vec3 cold=mix(vec3(.046,.22,1.16),vec3(.62,.085,.99),side);
 vec3 medium=mix(vec3(.38,.47,1.),vec3(1.,.254,.65),side);
 vec3 hot=mix(vec3(.76,.88,1.),vec3(1.,.78,.53),side);
 return v*(cold*.64+smoothstep(.12,.79,v)*medium*.78+smoothstep(.78,1.65,v)*hot*1.52);
}
vec4 emit(vec3 rgb,float alpha){return vec4(rgb,max(alpha,sat(max(rgb.r,max(rgb.g,rgb.b)))));}
`;
// Light from the far side of the disk bends over and under the central shadow.
const sky=fs+`
vec3 lens(vec2 p){
 float side=smoothstep(-1.16,1.45,p.x);
 float k=abs(p.x);
 float phi=atan(p.y,p.x);
 float top=smoothstep(-.26,.29,p.y);
 float dist=r+.19*pow(abs(p.x),2.)*smoothstep(.45,1.15,r)*top;
 float u=(dist-.93);
 float v=phi+.29*sin(2.*phi)+u*1.35;
 vec2 dir=vec2(cos(v),sin(v));
 float speed=sin(4.*u+.8);
 vec2 flow=rot(a)*dir;
 float cloud=fBm(flow*vec2(4.,4.)+dir*6.+u*13.);
 float ripple=u+.019*cloud+.014*sin(7.*phi+a)*smoothstep(.015,.39,u);
 float g=fBm(vec2(ripple*69.,flow.y*1.62+dir.x*1.5));
 float streaks=pow(g,3.)*3.1+.75*pow(noise2(vec2(ripple*170.,dir.x*2.+flow.y)),4.);
 float envelope=bell((ripple-.124)/.176)*smoothstep(-.06,.049,u);
 float light=halo((ripple-.051)/.014)*1.6+halo((ripple-.095)/.022)*.74+halo((ripple-.178)/.028)*.385;
 float intensity=(light*(.67+cloud*.71)+streaks*envelope*.91+.53*bell((u-.04)/.28)*smoothstep(-.18,.08,u))*(.36+.64*top);
 intensity*=.62+.31*side+.19*sin(phi*2.+.2*sin(a))+.15*focus;
 vec3 arc=spectrum(intensity*.67,side*.51);
 float inner=.815+.006*sin(phi*2.+a);
 arc+=vec3(.7,.47,1.)*(ring(inner,.005)*1.12+ring(inner,.022)*.24+ring(.872,.003)*.31);
 arc+=vec3(.22,.15,1.)*ring(.904,.115)*.28;
 arc+=vec3(.53,.38,1.)*(.13*ring(inner-.022,.003)+.079*ring(.791,.0035));
 return arc;
}
void main(){init();
 vec2 d=p*vec2(1.,1.56);
 float cloud=fBm(p*2.7+vec2(cos(a),sin(a))*.23+3.1);
 float neb=fBm(p*vec2(4.,8.)+vec2(cloud*3.,.21*cos(a)));
 vec3 field=mix(vec3(.12,.24,.8),vec3(.45,.065,.93),cloud)*pow(neb,2.4)*exp(-dot(d,d)*.32)*.76;
 float hole=(1.-smoothstep(.785,.834,r));
 field*=1.-hole;
 vec3 c=field+lens(p)*mix(.13,1.,smoothstep(.58,.82,r));
 c+=vec3(.024,.009,.093)*bell((r-.7)/.46)*.37;
 c+=vec3(.38,.09,1.)*.024*exp(-dot(p,p)*3.);
 vec2 q=rot(-logoAngle)*(pos-home)/scale;
 float cx=cos(yaw);
 if(abs(cx)>.07){
  q.x/=cx;
  vec2 tex=q+.5;
  float t=contour(q*2.);
  float d=cut-t;
  float visible=smoothstep(-.015,.009,d);
  if(all(lessThan(abs(q),vec2(.5)))){
   vec4 L=textureLod(logo,tex,max(0.,log2(2430./size.y)));
   vec2 dp=vec2(.004,.0);
   vec2 grad=vec2(textureLod(logo,tex+dp,0.).a-textureLod(logo,tex-dp,0.).a,textureLod(logo,tex+dp.yx,0.).a-textureLod(logo,tex-dp.yx,0.).a);
   float spec=pow(max(0.,dot(grad,normalize(vec2(cos(a),sin(a))))),2.);
   float rim=length(grad);
   float sweep=q.y-.45*q.x-.76*sin(a+.97);
   vec3 base=L.rgb*vec3(1.57,1.22,1.76)+vec3(.045,.037,.24);
   base+=vec3(.65,.39,1.)*(.42*bell(sweep*13.)+.54*bell(sweep*78.)+rim*.32);
   base+=vec3(.88,.71,1.)*(spec*.64+bell(d*24.)*2.5);
   c=mix(c,base,L.a*visible);
  }
 }
 frag=emit(c,max((1.-smoothstep(.821,.923,r)),(1.-smoothstep(.012,.20,abs(r-.95)))*.55));
}
`;// Near-side gas is composited after the logo and its free particles.
const disk=fs+`
void main(){init();
 float x=p.x,y=p.y,side=smoothstep(-1.48,1.3,x);
 float phi=atan(y/inc,x);
 float radius=length(vec2(x,y/inc));
 float gate=smoothstep(.04,.31,-y+.55*abs(x))*(1.-smoothstep(-.07,.15,y));
 float outer=1.-smoothstep(2.26,3.14,radius);
 float flow=phi+radius*2.7;
 vec2 dir=vec2(cos(flow),sin(flow));
 vec2 fast=rot(a*2.)*dir;
 vec2 slow=rot(a)*dir;
 float swirl=fBm(slow*2.+radius*3.+4.);
 float q=radius+.075*(swirl-.5)+.011*sin(phi*6.+4.*radius+a);
 float lanes=fBm(vec2(q*20.,slow.y*1.3+fast.x*2.+5.));
 float fine=noise2(vec2(q*110.+lanes,fast.y*2.+2.));
 float marble=fBm(vec2(q*63.+lanes*1.8,dir.x*2.+slow.y*2.5+q));
 float clouds=fBm(dir*vec2(4.,8.)+slow*4.+q*10.+lanes*1.6);
 float dust=pow(sat(.12*swirl+.29*marble+.26*lanes+.4*clouds+.08*fine),3.7);
 float span=smoothstep(.912,1.195,q+.065*clouds)*outer;
 float peak=halo((q-1.225)/.118);
 float light=2.3*peak*pow(.62+.52*clouds,2.)+.82*halo((q-1.14)/.025)+.12*halo((q-1.60)/.096);
 float brightness=(.14+6.5*dust)*(.19+.98*exp(-max(0.,q-1.27)*1.8));
 float near=.47+.79*pow(sat(abs(x)*.83),2.);
 float doppler=near*(.53+.66*side+.15*sin(a+flow*2.));
 float intensity=(light*.49+brightness*(.11+marble))*(doppler+.073*focus)*span;
 float backMask=1.-smoothstep(.0,.32,y-0.09*abs(x));
 float front=max(gate, smoothstep(.91,1.13,abs(x))*backMask);
 float dim=1.-.7*smoothstep(-.32,.42,y);
 float folds=fBm(vec2(q*15.+lanes,sin(phi)*9.1+cos(a)*1.3)+fast*3.1);
 float soot=smoothstep(.35,.68,folds+.19*marble+.1*fine);
 intensity*=front*dim*(.3+.66*soot)*(.96-.23*side);
 intensity*=.51+.65*smoothstep(.3,.62,clouds);
 intensity+=.55*halo((q-1.144)/.024)*front*dim*span;
 vec3 c=spectrum(intensity,side*.72);
 c+=vec3(.19,.095,.79)*outer*span*front*pow(lanes,2.)*.33;
 c*=1.-.86*bell((lanes-.14)/.16)*smoothstep(1.21,1.6,q);
 c+=vec3(1.,.34,.068)*bell((q-1.23)/.17)*bell((x-1.1)/.32)*front*soot*.89;
 float alpha=sat(span*front*dim*(.57+lanes*.74));
 float mist=bell(y*2.5)*bell((abs(x)-1.44)/.91);
 c+=vec3(.22,.076,.75)*.23*mist*pow(clouds,.88);
 float hot=halo((x-1.061)/.188)*halo((y+.22)/.068);
 c+=vec3(1.,.51,.21)*hot*(.7+.3*sin(a));
 frag=emit(c,alpha);
}
`;
const points=shared+`
layout(location=0) in vec3 position;
layout(location=1) in vec4 seed;
uniform int group;
out vec3 color;out float flare;
void main(){tick();
 vec4 h=seed;vec3 p=position;float diam=4.;float power=1.;flare=0.;
 if(group==0){
   float d=contour(p.xy*2.)-cut;
   float life=smoothstep(-.024,.055,d);
   float lift=smoothstep(.04,1.72,d)*pow(h.z,4.6);
   vec2 q=p.xy;
   p.xy+=.019*life*vec2(sin(q.y*13.+a*2.),cos(q.x*13.-a))+.014*life*(h.xy-.5);
   p.xy=rot(lift*2.65)*p.xy;
   p.xy+=lift*vec2(.6*sin(8.*q.y+2.*a+h.x),.5*cos(7.*q.x-a+h.y));
   p.z+=lift*(h.w-.47)+.019*life*sin(a+TAU*h.w);
   p.xy*=scale;
   p.xz=rot(yaw)*p.xz;
   p.xy=rot(logoAngle)*p.xy+home;
   color=mix(vec3(.21,.32,1.),vec3(1.,.075,.81),.5+.5*sin(p.y*4.+p.x*3.+a));
   color=mix(color,vec3(.63,.91,1.),pow(h.w,4.));
   diam=2.6+4.4*pow(h.y,6.)+1.6*lift;
   power=life*(.33+.67*pow(h.y,3.))*(.67+.33*sin(4.*a+h.x*55.))*(.94+lift*1.8+exp(-abs(d)*6.));
   if(h.w>.9986){float s=pow(.5+.5*cos(h.z*63.+a*6.),6.);diam=16.+s*42.;flare=1.85;power*=1.24+2.1*s;}
 }else if(group==1){
   float u=TAU*h.x+a*(h.z<.39?2.:1.);
   float radius=1.13+1.93*pow(h.y,1.24);
   p=vec3(cos(u)*radius,sin(u)*radius*inc+.095*(h.w-.5),sin(u)*radius);
   p.xy=rot(angle)*p.xy;
   color=mix(vec3(.34,.52,1.),vec3(1.,.37,.89),h.z);
   power=(.24+1.4*pow(h.w,10.))*(.62+.38*sin(4.*a+TAU*h.y*34.))*(1.-smoothstep(2.32,3.04,radius));
   if(p.z>0.)power*=smoothstep(1.,1.3,abs(p.x))*.36;
   diam=2.1+4.6*pow(h.z,4.);
   if(h.w>.996){diam=23.+h.z*18.;flare=1.52;}
 }else{
   p.xy=vec2((h.x-.5)*6.7,(h.y-.5)*3.9);
   p.xy+=vec2(.04*cos(a+5.*h.z),.047*sin(a+h.x*5.));
   float r=length(p.xy);
   color=mix(vec3(.29,.49,1.),vec3(.98,.67,1.),h.z);
   power=(.044+.9*pow(h.w,5.))*(.62+.38*sin(h.x*227.+a*2.))*smoothstep(.8,1.38,r);
   diam=2.8+4.7*pow(h.w,4.);
   if(h.w>.995){diam=26.+22.*h.z;flare=2.3;}
 }
 vec2 screen=(p.xy+offset)/vec2(1.7777778,1.)*2./unit;
 gl_Position=vec4(screen,0.,1.);
 float sz=diam*size.y/1030.*zoom;
 color*=power*min(1.,sz*sz/12.25);
 gl_PointSize=clamp(sz,3.5,160.);
 if(power<.001)gl_Position.x=4.;
}
`;
const pointFrag=`#version 300 es
precision highp float;
in vec3 color;in float flare;out vec4 frag;
void main(){
 vec2 q=abs(gl_PointCoord*2.-1.);
 float rr=dot(q,q);
 float b=exp(-19.*rr)+.116*exp(-5.*rr);
 if(flare>.0)b=exp(-97.*rr)+.074*exp(-6.*rr)+flare*pow(max(0.,1.-length(q)),2.8)*exp(-53.*min(q.x,q.y));
 frag=vec4(color*b,0.);
}`;
const finish=shared+`
in vec2 uv;out vec4 frag;uniform sampler2D image;uniform bool clear;
void main(){tick();
 vec4 orig=textureLod(image,uv,0.);
 vec3 halo=vec3(0.);
 float l=max(0.,log2(size.y/550.));
 for(int i=1;i<=5;i++){
   float w=float(i);
   vec2 h=(exp2(w+l)/size)*.58;
   vec3 col=textureLod(image,uv+h,w+l).rgb+textureLod(image,uv-h,w+l).rgb+
       textureLod(image,uv+h*vec2(-1,1),w+l).rgb+textureLod(image,uv+h*vec2(1,-1),w+l).rgb;
   halo+=col*(.021+.006*w);
 }
 vec3 c=orig.rgb+halo*(.54+.12*focus);
 c=1.-exp(-c*.92);
 c=mix(c,vec3(1.),smoothstep(1.8,5.1,max(orig.x,max(orig.y,orig.z)))*.87);
 float edge=1.-smoothstep(.805,.999,max(abs(uv.x-.5),abs(uv.y-.5))*2.);
 float mask=max(orig.a,max(c.x,max(c.y,c.z)));
 c=pow(max(c,vec3(0.)),vec3(.846));
 mask=max(mask,max(c.r,max(c.g,c.b)));
 frag=vec4(c,mask)*edge;
 if(!clear)frag=vec4(frag.rgb+(1.-frag.a)*vec3(.009,.011,.033),1.);
}`;
export async function createGalaxy(canvas,{transparent=true,small=false,capture=false}={}){
 const pic=new Image();pic.src=new URL('fitness.png',base).href;await pic.decode();
 const g=canvas.getContext('webgl2',{alpha:true,antialias:false,premultipliedAlpha:true,preserveDrawingBuffer:capture,depth:false});
 if(!g)throw Error('WebGL2 unavailable');
 let objects=[];
 function keep(kind){let obj=g['create'+kind]();objects.push(()=>g['delete'+kind](obj));return obj}
 const parallel=g.getExtension('KHR_parallel_shader_compile');
 async function program(vert,frag){
  const prog=keep('Program');
  for(const [k,s] of [[g.VERTEX_SHADER,vert],[g.FRAGMENT_SHADER,frag]]){
   const shader=g.createShader(k);g.shaderSource(shader,s);g.compileShader(shader);
   g.attachShader(prog,shader);g.deleteShader(shader);
  }
  g.linkProgram(prog);
  // Only query link status once the driver has finished its background work.
  do {
    await new Promise(resolve=>requestAnimationFrame(resolve));
    if(g.isContextLost())throw Error('Galaxy context lost');
  } while(parallel&&!g.getProgramParameter(prog,parallel.COMPLETION_STATUS_KHR));
  if(!g.getProgramParameter(prog,g.LINK_STATUS))throw Error(g.getProgramInfoLog(prog));
  const loc={};for(const k of ['time','focus','zoom','size','mouse','group','image','clear','noiseMap','logo'])loc[k]=g.getUniformLocation(prog,k);
  g.useProgram(prog);g.uniform1i(loc.noiseMap,0);g.uniform1i(loc.logo,1);g.uniform1i(loc.image,2);g.uniform1i(loc.clear,+transparent);
  return {prog,loc}
 }
 let seed=147;
 const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const T=g.TEXTURE_2D;
 function texture(i,mip,repeat=false){
   const tex=keep('Texture');g.activeTexture(g.TEXTURE0+i);g.bindTexture(T,tex);
   g.texParameteri(T,g.TEXTURE_WRAP_S,repeat?g.REPEAT:g.CLAMP_TO_EDGE);g.texParameteri(T,g.TEXTURE_WRAP_T,repeat?g.REPEAT:g.CLAMP_TO_EDGE);
   g.texParameteri(T,g.TEXTURE_MIN_FILTER,mip?g.LINEAR_MIPMAP_LINEAR:g.LINEAR);g.texParameteri(T,g.TEXTURE_MAG_FILTER,g.LINEAR);
   return tex;
 }
 const [skyP,dustP,diskP,pass]=await Promise.all([program(quad,sky),program(points,pointFrag),program(quad,disk),program(quad,finish)]);
 const noise=new Uint8Array(512*512);for(let i=0;i<noise.length;i++)noise[i]=rnd()*256;
 texture(0,false,true);g.texImage2D(T,0,g.R8,512,512,0,g.RED,g.UNSIGNED_BYTE,noise);
 const art=document.createElement('canvas');art.width=art.height=1024;
 const ctx=art.getContext('2d',{willReadFrequently:true});ctx.imageSmoothingQuality='high';ctx.drawImage(pic,0,0,1024,1024);
 const data=ctx.getImageData(0,0,1024,1024).data;
 texture(1,true);g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL,true);g.texImage2D(T,0,g.RGBA,g.RGBA,g.UNSIGNED_BYTE,art);g.generateMipmap(T);
 const fb=keep('Framebuffer'),tex=texture(2,true);
 const hdr=g.getExtension('EXT_color_buffer_float')&&g.getExtension('EXT_float_blend');
 const counts=small?[25400,9800,1600]:[48000,16500,3000],pts=new Float32Array(7*counts.reduce((a,b)=>a+b));
 for(let i=0;i<pts.length;i+=7){
   if(i%(7*16000)===0)await new Promise(resolve=>requestAnimationFrame(resolve));
   if(i<counts[0]*7){
    let x,y;
    do{x=.22+.58*rnd();y=.11+.78*rnd()}while(data[4*(Math.floor(x*1024)+1024*Math.floor(y*1024))+3]<120);
    pts[i]=x-.51;pts[i+1]=.5-y;pts[i+2]=.04*(rnd()-.5);
   }
   for(let j=3;j<7;j++)pts[i+j]=rnd();
 }
 const vao=keep('VertexArray');g.bindVertexArray(vao);g.bindBuffer(g.ARRAY_BUFFER,keep('Buffer'));g.bufferData(g.ARRAY_BUFFER,pts,g.STATIC_DRAW);
 for(let i=0;i<2;i++){g.enableVertexAttribArray(i);g.vertexAttribPointer(i,i?4:3,g.FLOAT,false,28,i*12)}
 let width=0;
 function draw(t,w,hover=0,x=0,y=0){
  const h=Math.round(w*9/16);
  if(w!==width){
   width=w;canvas.width=w;canvas.height=h;g.viewport(0,0,w,h);
   g.bindTexture(T,tex);g.texImage2D(T,0,hdr?g.RGBA16F:g.RGBA8,w,h,0,g.RGBA,hdr?g.HALF_FLOAT:g.UNSIGNED_BYTE,null);
   g.bindFramebuffer(g.FRAMEBUFFER,fb);g.framebufferTexture2D(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,T,tex,0);
   if(g.checkFramebufferStatus(g.FRAMEBUFFER)!==g.FRAMEBUFFER_COMPLETE)throw Error('Galaxy framebuffer unavailable')
  }
  function use({prog,loc}){
   g.useProgram(prog);g.uniform1f(loc.time,t);g.uniform2f(loc.size,w,h);g.uniform1f(loc.zoom,1.+hover*.039);g.uniform1f(loc.focus,hover);
   g.uniform2f(loc.mouse,x,y);
  }
  function cloud(i){use(dustP);g.bindVertexArray(vao);g.uniform1i(dustP.loc.group,i);
   g.blendFunc(g.ONE,g.ONE);g.drawArrays(g.POINTS,i===0?0:i===1?counts[0]:counts[0]+counts[1],counts[i]);g.bindVertexArray(null)}
  function screen(pr){use(pr);g.drawArrays(g.TRIANGLES,0,3)}
  g.bindFramebuffer(g.FRAMEBUFFER,fb);g.disable(g.BLEND);screen(skyP);
  g.enable(g.BLEND);cloud(2);cloud(0);g.blendFunc(g.ONE,g.ONE_MINUS_SRC_ALPHA);screen(diskP);cloud(1);
  g.disable(g.BLEND);g.bindFramebuffer(g.FRAMEBUFFER,null);g.generateMipmap(T);screen(pass);
 }
 draw.dispose=()=>{objects.forEach(fn=>fn());objects=[]};
 return draw;
}

