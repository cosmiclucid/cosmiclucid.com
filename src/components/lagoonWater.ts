// The lagoon shot is sampled in photo coordinates: cliffs and sky are fixed, only the water refracts.
export const horizon = .596;
export const contact = .754;
export const wakeLifetime = 2.6;
export const maxWakes = 6;
export type Wake = { u: number; v: number; born: number; strength: number; lensX?: number };
export type Frame = { left: number; top: number; w: number; h: number; waterY: number; foreground: number; eye: number };

export function photoFrame(width: number, height: number, highSky: number, eye: number): Frame {
  const scale = Math.max(width / 1672, height / 941);
  const w = 1672 * scale, h = 941 * scale;
  // Keep the horizon level while the globe enters the water ahead of the viewer.
  const base = height * .5 - h * horizon;
  const top = base + highSky * Math.max(height * .85, height * 1.35 - base - h * horizon);
  const waterY = top + h * contact;
  return { eye, left: (width - w) / 2, top, w, h, waterY, foreground: Math.max(h * (1 - contact), height - waterY + 2) };
}

export function focalLength(width: number, height: number) {
  return Math.max(.93 * height, .46 * width);
}

export function sourceY(frame: Frame, y: number) {
  const skyline = frame.top + frame.h * horizon;
  if (y <= skyline) return (y - frame.top) / frame.h;
  // A finite photographic footprint keeps the foreground wave faces resolved
  // even when a ray nearly skims the surface. Both ends of the interval stay fixed.
  const span = frame.waterY + frame.foreground - skyline;
  const ray = (y - skyline) / span;
  const eye = .12 + .88 * Math.min(1, Math.max(0, frame.eye));
  const projected = skyline + span * ray / (eye + (1 - eye) * ray);
  return projected < frame.waterY ? (projected - frame.top) / frame.h
    : contact + (projected - frame.waterY) / frame.foreground * (1 - contact);
}

export function rippleY(frame: Frame, v: number) {
  const reference = v < contact ? frame.top + v * frame.h : frame.waterY + (v - contact) * frame.foreground / (1 - contact);
  const skyline = frame.top + horizon * frame.h;
  const span = frame.waterY + frame.foreground - skyline;
  const q = (reference - skyline) / span;
  const eye = .12 + .88 * Math.min(1, Math.max(0, frame.eye));
  return skyline + span * eye * q / (1 - (1 - eye) * q);
}

const vertex = 'attribute vec2 point; void main(){gl_Position=vec4(point,0.,1.);}';
const fragment = `
precision highp float;
uniform sampler2D photo;
uniform vec2 resolution;
uniform vec4 rect;
uniform float foreground, time, eye;
uniform vec4 wakes[6];
void main(){
  vec2 screen = vec2(gl_FragCoord.x / resolution.x, 1. - gl_FragCoord.y / resolution.y);
  vec2 uv = (screen - rect.xy) / rect.zw;
  float hit = rect.y + rect.w * .754;
  float skyline = rect.y + rect.w * .596;
  float span = hit + foreground - skyline;
  float ray = max(0.,screen.y - skyline) / span;
  float footprintEye = .12 + .88 * clamp(eye,0.,1.);
  float projectedY = skyline + span * ray / (footprintEye + (1.-footprintEye)*ray);
  if (screen.y > skyline) uv.y = projectedY < hit ? (projectedY-rect.y)/rect.w
      : .754 + (projectedY-hit)*.246/foreground;
  float depth = smoothstep(.596, .98, uv.y);
  vec2 shift = vec2(0.);
  float light = 0.;
  if (depth > 0.) {
    // Broad swells carry the photographed crests, finer capillary waves move across them.
    float swell = sin(uv.y*56. - time*1.02 + uv.x*8.);
    float crossSea = sin(uv.x*33. + uv.y*94. + time*.73);
    shift = depth * vec2(.0038*swell + .0014*crossSea,
      .0031*sin(uv.y*39.+uv.x*16.-time*.84) + .0010*crossSea);
    for(int i=0;i<6;i++) {
      vec4 wake = wakes[i];
      if(wake.w <= 0.) break;
      vec2 delta = (uv - wake.xy) * vec2(1.777, 2.7);
      float dist = length(delta);
      float d = dist - wake.z*.103;
      // Outside this band the Gaussian contributes less than 0.02% of a crest.
      if(abs(d) > .075) continue;
      float falloff = exp(-d*d/.00064) * (1.-smoothstep(.1,2.6,wake.z)) * wake.w;
      float slope = sin(d*172.) * falloff;
      shift += vec2(delta.x,delta.y*.42) / max(.004,dist) * slope * .009;
      light += slope*.12;
    }
  }
  vec3 color=texture2D(photo,clamp(uv + shift,vec2(.0005),vec2(.9995))).rgb;
  // Extend the photographed sky above its frame without stretching its outermost pixels.
  vec3 sky = mix(vec3(.48,.62,.75), vec3(.18,.36,.57), smoothstep(0.,.78,-uv.y));
  color = mix(sky, color, smoothstep(0.,.12,uv.y));
  color += vec3(.56,.91,.94)*light*smoothstep(.596,.63,uv.y);
  gl_FragColor=vec4(color,1.);
}`;

export function createWaterSurface(canvas: HTMLCanvasElement, image: HTMLImageElement) {
  const gl = canvas.getContext('webgl', { alpha:false, antialias:false, depth:false, stencil:false, powerPreference:'low-power' });
  if (!gl) return null;
  const program = gl.createProgram()!;
  const shaders = [gl.VERTEX_SHADER,gl.FRAGMENT_SHADER].map((type, i) => {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader,i ? fragment : vertex); gl.compileShader(shader); gl.attachShader(program,shader);
    return shader;
  });
  gl.linkProgram(program);
  for (const shader of shaders) gl.deleteShader(shader);
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) { gl.deleteProgram(program); return null; }
  gl.useProgram(program);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer); gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
  const pos = gl.getAttribLocation(program,'point');
  gl.enableVertexAttribArray(pos); gl.vertexAttribPointer(pos,2,gl.FLOAT,false,0,0);
  const texture=gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,image);
  const location=(name:string)=>gl.getUniformLocation(program,name);
  const resolution=location('resolution'), rect=location('rect'), foreground=location('foreground'), time=location('time'), impulses=location('wakes[0]');
  const eye=location('eye');
  const packed=new Float32Array(maxWakes*4);
  let skyTop:number|undefined;
  return {
    paint(frame:Frame,width:number,height:number,now:number,wakes:Wake[],ratio:number) {
      if (gl.isContextLost()) { skyTop=undefined; return false; }
      const w=Math.round(width*ratio), h=Math.round(height*ratio);
      if (canvas.width!==w || canvas.height!==h) {
        canvas.width=w; canvas.height=h; gl.viewport(0,0,w,h);
        skyTop=undefined;
      }
      // The sky and distant cliffs do not depend on time. Keep their composited
      // frame while the horizon is below the screen; the foreground animates
      // independently. Repaint when the camera moves or the layer reappears.
      const skyOnly=frame.top+horizon*frame.h>=height;
      if(skyOnly && skyTop===frame.top && canvas.hasAttribute('data-ready'))return true;
      skyTop=skyOnly?frame.top:undefined;
      gl.uniform2f(resolution,w,h);
      gl.uniform4f(rect,frame.left/width,frame.top/height,frame.w/width,frame.h/height);
      gl.uniform1f(eye,frame.eye);
      gl.uniform1f(foreground,frame.foreground/height); gl.uniform1f(time,now);
      // Keep active ripples contiguous so an idle surface exits on the first slot.
      let n=0;
      for (const wake of wakes) {
        if(wake.lensX!==undefined || wake.strength<=0)continue;
        packed[n++]=wake.u; packed[n++]=wake.v;
        packed[n++]=now-wake.born; packed[n++]=wake.strength;
      }
      packed.fill(0,n);
      gl.uniform4fv(impulses,packed); gl.drawArrays(gl.TRIANGLES,0,3);
      return true;
    },
    dispose() {gl.deleteTexture(texture);gl.deleteBuffer(buffer);gl.deleteProgram(program);}
  };
}
