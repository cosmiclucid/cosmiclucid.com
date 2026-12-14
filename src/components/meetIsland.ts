import {Geometry, Mesh, Program, type OGLRenderingContext, type ProgramOptions} from 'ogl';

type Point = [number,number,number];
type Color = [number,number,number];
const tau=2*Math.PI;
const vertex=`
precision highp float;
attribute vec3 position, normal, color;
uniform vec2 viewport;
uniform float center, sphereRadius, pitch, yaw, clock;
varying vec3 lit;
varying vec3 projected, localPoint;
vec3 orient(vec3 p){
  float x=p.x*cos(yaw)-p.z*sin(yaw), z=p.z*cos(yaw)+p.x*sin(yaw);
  return vec3(x,p.y*cos(pitch)-z*sin(pitch),p.y*sin(pitch)+z*cos(pitch));
}
void main(){
  vec3 p=position;
  float leaf=smoothstep(1.20,1.43,p.y);
  p.x+=leaf*.007*sin(clock*1.35+p.z*10.);
  localPoint=position;
  projected=orient(p);
  vec2 pixel=vec2(viewport.x*.5,center)+sphereRadius*projected.xy*vec2(1.,-1.);
  gl_Position=vec4(pixel/viewport*vec2(2.,-2.)+vec2(-1.,1.),-projected.z*.45,1.);
  float light=dot(normalize(orient(normal)),normalize(vec3(.55,.74,.38)));
  lit=color*(.72+.35*light);
}`;
const fragment=`
precision mediump float;
varying vec3 lit,projected,localPoint;
void main(){
  if(projected.z<0. && dot(projected.xy,projected.xy)<1.)discard;
  vec3 tone=lit;
  if(localPoint.y<1.068){
    vec2 cell=floor(localPoint.xz*590.);
    float grit=fract(sin(dot(mod(cell,119.),vec2(12.99,38.23)))*4375.3);
    tone*=.90+.14*grit+.035*sin(localPoint.x*71.+localPoint.z*54.);
  }
  gl_FragColor=vec4(tone,1.);
}`;

// Build a polar sand cay, curved palm trunk and individual folded leaflets.
export function makeMeetIsland(gl:OGLRenderingContext, uniforms:ProgramOptions['uniforms']){
  const positions:number[]=[], normals:number[]=[], colors:number[]=[];
  function triangle(a:Point,b:Point,c:Point,color:Color){
    const u=b.map((v,i)=>v-a[i]),v=c.map((n,i)=>n-a[i]);
    const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
    positions.push(...a,...b,...c);normals.push(...n,...n,...n);colors.push(...color,...color,...color);
  }
  const rings=[
    [1,.993,[.28,.72,.69]],[.93,1.005,[.70,.85,.69]],
    [.84,1.016,[.94,.76,.49]],[.58,1.046,[.88,.71,.44]],
    [.39,1.060,[.49,.62,.34]],[0,1.066,[.54,.67,.36]]
  ] as const;
  function shore(t:number,k:number):Point{
    const [r,h]=rings[k],edge=1+.088*Math.sin(3*t+.5)+.07*Math.cos(5*t);
    const x=r*.37*edge*Math.cos(t),z=r*.265*edge*Math.sin(t);
    return [x,Math.sqrt(Math.max(0,1-x*x-z*z))+h-1,z];
  }
  for(let k=1;k<rings.length;k++)for(let i=0;i<64;i++){
    const t=i*tau/64,u=(i+1)*tau/64;
    const a=shore(t,k-1),b=shore(u,k-1),c=shore(t,k),d=shore(u,k);
    const sand:Color=[...rings[k-1][2]];
    triangle(a,c,b,sand);triangle(c,d,b,sand);
  }
  function trunk(t:number,a:number):Point{
    const radius=.016*(1-.5*t);
    return [-.13-.075*t+.04*t*t+radius*Math.cos(a),1.035+.39*t,.035+radius*Math.sin(a)];
  }
  for(let j=0;j<12;j++)for(let i=0;i<8;i++){
    const t=j/12,u=(j+1)/12,a=i*tau/8,b=(i+1)*tau/8;
    const bark:Color=j%3===0?[.46,.31,.18]:[.57,.41,.25];
    triangle(trunk(t,a),trunk(u,a),trunk(t,b),bark);
    triangle(trunk(t,b),trunk(u,a),trunk(u,b),bark);
  }
  for(let j=0;j<13;j++){
    const a=j*2.39996,reach=.22+.045*Math.sin(j*4);
    function rib(t:number,side=0,drop=0):Point{
      return [-.165+Math.cos(a)*reach*t-Math.sin(a)*side,1.425+.092*Math.sin(t*Math.PI)-(.055+.035*Math.cos(j))*t*t-drop,.035+Math.sin(a)*reach*t+Math.cos(a)*side];
    }
    for(let i=0;i<16;i++){
      const t=i/16,u=(i+1)/16;
      const green:Color=[.11+.045*Math.cos(j),.47+.09*Math.sin(j),.25];
      triangle(rib(t,-.002),rib(u),rib(t,.003),green);
      for(const sign of [-1,1]){
        const spread=.039*Math.pow(Math.sin(Math.PI*(t+.025)),.65)*sign;
        triangle(rib(t),rib(u),rib(u+.11,spread,.022),green);
      }
    }
  }
  const geometry=new Geometry(gl,{position:{size:3,data:new Float32Array(positions)},normal:{size:3,data:new Float32Array(normals)},color:{size:3,data:new Float32Array(colors)}});
  const program=new Program(gl,{vertex,fragment,uniforms,cullFace:null});
  return {mesh:new Mesh(gl,{geometry,program}),dispose(){geometry.remove();program.remove();}};
}
