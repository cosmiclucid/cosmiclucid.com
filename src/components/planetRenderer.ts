import { setNeonSunHover } from './experienceSound';
import { neonSun, sunResponse } from './neonSun';
import { getFxQuality } from '../hooks/fxQuality';
export type PlanetWorld = 'production' | 'marketing' | 'websites' | 'photography' | 'film' | 'about' | 'audio';
export type PlanetOptions = { intensity: number; approaching?: boolean };

// Keep the camera and the texture budget in sync on small screens.
export function landingDiameter() {
  return Math.min(window.innerWidth, window.innerHeight) * .42;
}

const orbit = {
  audio: { speed: .18, tilt: .4, phase: 2.2 },
  about: { speed: .12, tilt: -.23, phase: 3.1 },
  production: { speed: .045, tilt: -.29, phase: .12 },
  marketing: { speed: .23, tilt: .32, phase: 1.8 },
  websites: { speed: 1, tilt: -.36, phase: 0 },
  photography: { speed: .15, tilt: .07, phase: 1.3 },
  film: { speed: .21, tilt: .64, phase: 2.8 },
};

const materials: Record<PlanetWorld, number> = { marketing: 1, production: 2, film: 3, photography: 4, audio: 5, websites: 6, about: 0 };

const vertex = `
  attribute vec2 position;
  varying vec2 disc;
  void main() {
    disc = position;
    gl_Position = vec4(position, 0., 1.);
  }`;

// Reconstruct the visible hemisphere, rotate its coordinates, then sample a
// seamless spherical map. The surface turns beneath a fixed light and horizon.
const fragment = `
  precision highp float;
  varying vec2 disc;
  uniform sampler2D albedo;
  uniform float angle, tilt, materialKind;
  uniform vec4 viewBasis;
  uniform float atlasTexel, solarExtent;
  uniform vec3 touchPoint;
  ${neonSun}
  void main() {
    if(materialKind==6.){
      gl_FragColor=renderSun(disc*solarExtent,albedo,angle,touchPoint);
      return;
    }
    vec2 sphere = materialKind == 2. ? disc * solarExtent : disc;
    bool ringed = materialKind == 0. && solarExtent > 1.5;
    if(ringed) sphere *= solarExtent;
    float depth = 1. - dot(sphere, sphere);
    if (materialKind == 2. && depth <= 0.) {
      float r = length(sphere)-1.;
      float a = atan(sphere.y,sphere.x);
      float clock = angle*4.;
      vec2 dir = normalize(sphere);
      vec2 noiseUV = dir*.32 + vec2(r*.18,clock*.025);
      float haze = texture2D(albedo,noiseUV).r;
      float rays = texture2D(albedo,dir*2.7 + haze*.09 + clock*.012).g;
      float fine = texture2D(albedo,dir*9. + haze*.17).r;
      float lightSide = .58+.42*dot(dir,normalize(vec2(.45,.88)));
      float plume = pow(.5+.5*cos(3.*a-.8+.16*sin(clock)),12.);
      float reach = .045+.14*rays+.16*plume;
      float glow = exp(-r/reach)*(.65+.35*fine)*(.48+.65*lightSide);
      float dust = smoothstep(.70,.86,texture2D(albedo,sphere*3.+clock*.028).b);
      float spray = plume*dust*exp(-r*4.5);
      float opacity = clamp(glow+.34*spray,0.,1.)*(1.-smoothstep(.65,.94,r));
      vec3 warmth = mix(vec3(.82,.36,.10),vec3(1.,.91,.37),exp(-r*6.));
      // Bend the tip more than the root as each short tongue rises and recedes.
      float bend = a + r*(.62*sin(6.*a+clock*3.)+.34*sin(11.*a-clock*4.));
      float tuft = pow(.5+.5*cos(31.*bend+2.7*sin(7.*bend)),3.);
      float breath = .5+.5*sin(clock*4.+5.*a+.9*sin(7.*a-clock));
      float height = tuft*(.024+.060*breath);
      float flame = tuft*(1.-smoothstep(.0,height+.004,r))*(.48+.38*breath);
      gl_FragColor = vec4(mix(warmth*opacity,vec3(1.,.72,.22),flame),
                          opacity+(1.-opacity)*flame); return;
    }
    vec4 frontRing=vec4(0.);
    if (ringed) {
      // Intersect the view ray with the tilted ring plane and depth-test the sphere.
      float lean=.314+.095*sin(angle*2.1);
      vec2 plane = mat2(cos(lean),sin(lean),-sin(lean),cos(lean))*sphere;
      float ringZ = -plane.y*2.7;
      float radius = length(vec3(sphere,ringZ));
      if(radius>1.08 && radius<1.57 && (depth<0. || ringZ>sqrt(max(0.,depth)))) {
        // Wrap the particle cells at one revolution, keeping the ring seamless.
        float turn=atan(plane.y*2.88,plane.x)/6.2831853+angle*.115;
        vec2 cell=vec2(turn*164.,(radius-1.08)*24.);
        vec2 id=floor(cell);
        id.x=mod(id.x,164.);
        float seed=fract(sin(dot(id,vec2(12.9898,78.233)))*43758.5453);
        vec2 d=fract(cell)-.5-.44*(vec2(seed,fract(seed*37.))-.5);
        float spark=(1.-smoothstep(.05,.46,length(d)))*smoothstep(.51,.96,seed);
        float belt=smoothstep(1.09,1.18,radius)*(1.-smoothstep(1.42,1.56,radius));
        float lane=1.-smoothstep(.005,.024,abs(radius-1.305));
        float grain=.74+.15*cos(radius*112.)+.08*cos(radius*202.)+.12*(seed-.5);
        vec3 band=mix(vec3(1.,.51,.17),vec3(1.,.83,.48),smoothstep(.35,.91,grain));
        band=mix(band,vec3(.17,.79,.82),smoothstep(1.37,1.49,radius));
        float alpha=max(belt*(.66+.23*grain)*(1.-.75*lane),spark)
          *smoothstep(1.08,1.11,radius)*(1.-smoothstep(1.54,1.57,radius));
        vec3 light=mix(band*grain,vec3(1.,.98,.85),spark);
        if(depth<0.){gl_FragColor=vec4(light*alpha,alpha);return;}
        frontRing=vec4(light,alpha);
      }
    }
    if (depth <= 0.) { gl_FragColor = vec4(0.); return; }
    vec3 n = vec3(sphere, sqrt(depth));
    vec3 surfaceNormal = n;
    float grid = 0.;
    if (atlasTexel > 0.) {
      // Inverse of the longitude/latitude rotation used to project the photographs.
      vec2 yz = vec2(viewBasis.w*n.y + viewBasis.z*n.z, viewBasis.w*n.z - viewBasis.z*n.y);
      surfaceNormal = vec3(viewBasis.y*n.x + viewBasis.x*yz.y, yz.x, viewBasis.y*yz.y - viewBasis.x*n.x);
      float longitude = atan(surfaceNormal.x, surfaceNormal.z);
      float latitude = asin(clamp(surfaceNormal.y, -1., 1.));
      vec2 steps = vec2(longitude * 12., latitude * 8.) / 3.14159265;
      vec2 arc = abs(fract(steps + .5) - .5) * vec2(.2618 * cos(latitude), .3927);
      // Narrow lines contract toward the limb and fade gently near the poles.
      float width = atlasTexel / max(.3, n.z);
      grid = (1. - smoothstep(.2*width, 1.5*width, min(arc.x, arc.y))) * smoothstep(.04, .23, cos(latitude));
    }
    if (materialKind == 2.) {
      // Inverse-warp the sample away from the pointer so the visible crust pulls inward.
      vec2 delta = sphere - touchPoint.xy*solarExtent;
      float pull = .58*exp(-5.0*dot(delta,delta))*touchPoint.z*smoothstep(.0,.42,1.-dot(sphere,sphere));
      vec2 sampleXY = sphere + pull*(delta + .15*vec2(-delta.y,delta.x));
      surfaceNormal = normalize(vec3(sampleXY,sqrt(max(.001,1.-dot(sampleXY,sampleXY)))));
    }
    vec2 axis = mat2(cos(tilt), -sin(tilt), sin(tilt), cos(tilt)) * surfaceNormal.xy;
    float surfaceAngle = materialKind == 2. ? angle*.64 : angle;
    vec2 uv = vec2((atan(axis.x, surfaceNormal.z) + surfaceAngle) / 6.2831853 + .5,
                   .5 - asin(clamp(axis.y, -1., 1.)) / 3.14159265);
    vec3 surface = texture2D(albedo, uv).rgb;
    float light = dot(n, normalize(vec3(-.69,.55,.49)));
    float rim = pow(1. - n.z, 3.5) * (.25 + .75 * max(0., light));
    vec3 color = surface * (.14 + .97 * pow(max(light, 0.), .71));
    color += rim * mix(surface, vec3(.84,.83,1.), .64);
    if (materialKind == 1.) {
      // The mineral map travels with the sphere; the sun and sky reflections stay in world space.
      float grain = dot(surface, vec3(.23,.60,.17));
      vec3 alloy = mix(vec3(.54,.28,.065), vec3(1.,.79,.335), smoothstep(.10,.86,grain));
      vec3 reflected = reflect(vec3(0.,0.,-1.), n);
      float skyBand = exp(-pow(abs(reflected.y - .30 - .14*reflected.x)*3.2, 2.));
      float sun = pow(max(0.,dot(n,normalize(vec3(-.34,.41,.83)))),34.);
      color = alloy * (.27 + .85*max(light,0.) + .19*skyBand);
      color += vec3(1.,.89,.63) * (sun*(.47+.25*grain) + .36*rim);
      if (touchPoint.z > .001) {
        vec2 d = sphere - touchPoint.xy;
        float r2 = dot(d,d);
        float halo = exp(-5.4*r2);
        float core = exp(-24.*r2);
        float shimmer = .5+.5*sin(grain*18.+angle*14.);
        color += touchPoint.z * (vec3(1.,.64,.12)*halo*(.86+.25*shimmer)
          + vec3(1.,.92,.62)*core*(.88+.24*grain));

        // Anchor glints to the rotating mineral map and wrap the longitude seam.
        if (r2 < .42) {
          vec2 patchUV = fract(uv)*vec2(42.,21.);
          vec2 cell = floor(patchUV);
          float seed = hash(cell);
          vec2 q = abs(fract(patchUV)-.5-.43*(vec2(seed,hash(cell+7.))-.5));
          float pulse = .5+.5*sin(angle*19.+seed*6.2831853);
          float sparkle = smoothstep(.44,1.,pulse);
          float facet = 1.-smoothstep(.035,.13,q.x+q.y);
          float rays = exp(-38.*min(q.x,q.y))*(1.-smoothstep(.04,.28,max(q.x,q.y)));
          float lightPool = 1.-smoothstep(.015,.42,r2);
          color += vec3(1.,.89,.58)*touchPoint.z*lightPool*smoothstep(.04,.33,n.z)
            * (.18+.82*sparkle)*(1.55*facet+1.85*rays);
        }
      }
    }
    float grain = dot(surface, vec3(.30,.55,.15));
    if (materialKind == 2.) {
      vec2 p = uv * vec2(3.,1.5);
      vec2 flow = texture2D(albedo,p + .055*vec2(sin(surfaceAngle*2.),cos(surfaceAngle*3.))).rg - .5;
      vec2 currents = texture2D(albedo,p*1.8 + flow*.80 + .022*vec2(cos(surfaceAngle*4.),sin(surfaceAngle*3.))).gb - .5;
      vec3 cells = texture2D(albedo,p*2.6 + currents*.76 + flow*.48).rgb;
      float fissure = 1.-smoothstep(.004,.045,abs(cells.r-.50));
      float heat = smoothstep(.40,.70,cells.g+.40*flow.y);
      float limb = pow(1.-n.z,1.3);
      color = mix(vec3(.027,.005,.014),vec3(.39,.053,.017),heat);
      color += vec3(.96,.27,.028)*fissure*(.10+.90*heat);
      color += vec3(1.,.42,.048)*limb*(.76+.78*cells.b);
      color += vec3(.68,.46,.12)*smoothstep(.52,.96,limb);
    } else if (materialKind == 3.) {
      float streams = sin(uv.y*72. + surface.r*16. + sin(uv.x*31.4)*1.8);
      float heat = smoothstep(.18,.85,grain+.16*streams);
      color = mix(vec3(.24,.015,.42),vec3(1.,.27,.68),heat)*(.63+.45*max(light,0.)) + rim*vec3(.82,.18,.72);
    } else if (materialKind == 4.) {
      float moonLight = max(0.,dot(n,normalize(vec3(-.52,.45,.72))));
      color = surface * (.30+.50*pow(moonLight,.78));
    } else if (materialKind == 5.) {
      float foam = smoothstep(.55,.88,grain+.05*sin(uv.y*95.+surface.g*13.+angle*4.));
      color = mix(mix(surface,vec3(.025,.44,.53),.38),vec3(.65,.94,.89),foam*.7)*(.34+.87*max(light,0.)) + rim*vec3(.14,.72,.83);
    }
    if (materialKind == 0.) {
      // Advect fine filaments through broad currents in the spherical texture.
      vec2 flow = texture2D(albedo, uv*vec2(2.,1.)).rg;
      vec2 stream = uv + .065*(flow-.5);
      float eddy = texture2D(albedo, stream*vec2(4.,2.)).r;
      float thread = .5+.5*cos(87.*uv.y+eddy*33.+flow.g*18.);
      float lace = pow(thread,12.)*smoothstep(.26,.64,eddy);
      float day = max(0.,dot(n,normalize(vec3(.64,.74,.36))));
      float limb = pow(1.-n.z,2.4);
      vec3 sea = mix(vec3(.008,.113,.17),vec3(.09,.49,.54),smoothstep(.14,.81,eddy));
      color = sea*(.23+1.25*day) + vec3(.38,.62,.56)*lace*(.04+.33*day)
        + vec3(.53,.94,.87)*limb*(.09+.83*day) + vec3(.20,.31,.25)*pow(day,8.);
      grid=0.;
    }
    color = mix(color, vec3(.68,.81,.95), grid * (materialKind == 4. ? .15 : .47));
    gl_FragColor = vec4(mix(color,frontRing.rgb,frontRing.a), 1.);
  }`;

interface Surface {
  canvas: HTMLCanvasElement;
  context: CanvasRenderingContext2D;
  world: PlanetWorld;
  width: number;
  landingWidth?: number;
  visible: boolean;
  dirty: boolean;
  overview: boolean;
  lastPaint?: number;
  lastSlot?: number;
  texture?: WebGLTexture;
  angle: number;
  view?: { yaw: number; pitch: number };
  goldVelocity?: { x:number; y:number };
  hover?: { x: number; y: number; aimX:number; aimY:number; strength: number; target: number };
  options: PlanetOptions;
}

// All planets use one GPU context. Each DOM canvas receives just its own
// square, so the existing links, CSS rings and camera transforms remain native.
function createRenderer() {
  const buffer = document.createElement('canvas');
  const device = buffer.getContext('webgl', {
    alpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'low-power',
  });
  if (!device) return;
  const gl = device;
  const program = gl.createProgram();
  if (!program) return;
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(type);
    if (!shader) return;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return;
  }
  gl.useProgram(program);
  const triangle = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, triangle);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, 'position');
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
  const solarExtent = gl.getUniformLocation(program, 'solarExtent');
  const angle = gl.getUniformLocation(program, 'angle');
  const touchPoint = gl.getUniformLocation(program, 'touchPoint');
  const tilt = gl.getUniformLocation(program, 'tilt');
  const materialKind = gl.getUniformLocation(program, 'materialKind');
  const viewBasis = gl.getUniformLocation(program, 'viewBasis');
  const atlasTexel = gl.getUniformLocation(program, 'atlasTexel');
  const surfaces = new Set<Surface>();
  const uploads = new Map<Surface,HTMLImageElement>();
  let frame = 0;
  let lost = false;

  function schedule() {
    if (!frame && !lost && !document.hidden) frame = requestAnimationFrame(draw);
  }

  // Decodes often complete in one batch on a warm cache. Mipmap creation
  // is expensive, so upload at most one texture per animation frame.
  const upload = (s: Surface, img: HTMLImageElement) => {
    const texture = gl.createTexture();
    if (!texture) { s.canvas.dataset.fallback = 'true'; return; }
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, s.world === 'production' ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);
    s.texture = texture;
  };

  function draw(now: number) {
    frame = 0;
    if(document.hidden || lost)return;
    const pending=uploads.entries().next().value;
    if(pending){
      uploads.delete(pending[0]);
      upload(pending[0],pending[1]);
      if(uploads.size)schedule();
    }
    const visible = [...surfaces].filter(s => s.visible && s.texture);
    if (!visible.length) return;
    const quality = getFxQuality();
    const scale = quality === 'low' ? .76 : quality === 'balanced' ? .88 : 1;
    for (const s of visible) {
      if (!s.dirty && s.options.intensity === 0) continue;
      // Split the seven texture copies across display frames. The sun and
      // web globe are the two costliest shaders, so give them opposite slots.
      // CSS orbits, pointer tracking and the flight camera remain continuous.
      const interactive = s.options.approaching || (s.hover?.target ?? 0)>0 || (s.hover?.strength ?? 0)>.01;
      const hz = interactive && quality!=='low' ? 60
        : s.overview ? (quality==='low' && !interactive ? 20 : 30)
        : s.world==='production' || s.options.approaching ? 30 : 24;
      const offset = s.overview && (s.world==='websites' || s.world==='audio' || s.world==='about') ? .5 : 0;
      const slot = Math.floor(now*hz/1000+offset);
      if (!s.dirty && s.lastSlot===slot) continue;
      const dt = s.lastPaint===undefined ? 0 : Math.min((now-s.lastPaint)/1000,.1);
      s.lastPaint=now;
      s.lastSlot=slot;
      // ResizeObserver reports layout pixels independently of hover and camera transforms.
      const overviewRing = s.world === 'about' && s.overview;
      const density = overviewRing ? 3 : Math.min(devicePixelRatio, 2);
      const size = s.view ? 1024 : s.landingWidth
        ? Math.min(1024, Math.max(512, Math.ceil(s.landingWidth * Math.max(1.5, density))))
        : Math.max(overviewRing ? 384 : 32, Math.min(s.world === 'production' ? 1024 : 640, Math.round(s.width * density)));
      if (s.canvas.width !== size || s.canvas.height !== size) s.canvas.width = s.canvas.height = size;
      if (buffer.width < size || buffer.height < size) buffer.width = buffer.height = size;
      // Shade a smaller square in the shared buffer under load. Preserve the
      // presentation canvas, tiny globes and the photo atlas at full size.
      const pixels = s.view && s.world !== 'about' ? size : Math.min(size, Math.max(160, Math.round(size * scale)));
      gl.viewport(0, 0, pixels, pixels);
      s.angle += dt * (overviewRing ? .34 : orbit[s.world].speed) * s.options.intensity;
      const hover = s.hover;
      if (hover && s.world === 'websites') {
        hover.strength = sunResponse(hover.strength, !!hover.target, dt);
      } else if (hover && s.world === 'marketing') {
        // Critically damped tracking keeps acceleration continuous at direction changes.
        const v = s.goldVelocity ??= {x:0,y:0};
        const decay = Math.exp(-19*dt);
        const dx = hover.x-hover.aimX, dy = hover.y-hover.aimY;
        const ax = v.x+19*dx, ay = v.y+19*dy;
        hover.x = hover.aimX+(dx+ax*dt)*decay;
        hover.y = hover.aimY+(dy+ay*dt)*decay;
        v.x = (v.x-19*ax*dt)*decay;
        v.y = (v.y-19*ay*dt)*decay;
        if (hover.target > 0) hover.target = .46 + (hover.target-.46)*Math.exp(-dt*5);
        hover.strength += (hover.target-hover.strength)*(1-Math.exp(-dt*(hover.target ? 12 : 7)));
      } else if (hover) {
        const follow = 1 - Math.exp(-dt * 8);
        hover.x += (hover.aimX - hover.x) * follow;
        hover.y += (hover.aimY - hover.y) * follow;
        hover.strength += (hover.target - hover.strength) * follow;
      }
      gl.uniform3f(touchPoint, hover?.x ?? 0, hover?.y ?? 0, (hover?.strength ?? 0)*s.options.intensity);
      gl.uniform1f(solarExtent, s.world==='websites' ? 1.65 : overviewRing ? 1.6 : s.world === 'production' && s.canvas.closest('.studio-sun, .lv-globe-body') ? 1.95 : 1.16);
      gl.uniform1f(angle, s.angle);
      gl.uniform1f(tilt, orbit[s.world].tilt);
      gl.uniform1f(materialKind, materials[s.world]);
      gl.uniform1f(atlasTexel, s.view ? 1.65 / size : 0);
      if (s.view) {
        const { yaw, pitch } = s.view;
        gl.uniform4f(viewBasis, Math.sin(yaw), Math.cos(yaw), Math.sin(pitch), Math.cos(pitch));
      }
      gl.bindTexture(gl.TEXTURE_2D, s.texture!);
      // Linear sampling can reach outside the viewport into the previous sun.
      if (overviewRing) gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (overviewRing || s.world === 'production' || s.world === 'websites') s.context.clearRect(0, 0, size, size);
      s.context.drawImage(buffer, 0, buffer.height - pixels, pixels, pixels, 0, 0, size, size);
      if (!s.canvas.dataset.ready) s.canvas.dataset.ready = 'true';
      s.dirty = false;
    }
    if (visible.some(s => s.options.intensity > 0)) schedule();
    else for (const s of visible) s.lastPaint=undefined;
  }

  function onVisibilityChange() {
    for (const s of surfaces) s.lastPaint=undefined;
    if (!document.hidden) schedule();
  }
  buffer.addEventListener('webglcontextlost', () => {
    lost = true;
    uploads.clear();
    cancelAnimationFrame(frame);
    surfaces.forEach(s => {
      s.context.clearRect(0, 0, s.canvas.width, s.canvas.height);
      delete s.canvas.dataset.ready;
      s.canvas.dataset.fallback = 'true';
    });
  });
  document.addEventListener('visibilitychange', onVisibilityChange);

  return {
    add(s: Surface) {
      surfaces.add(s);
      if (lost) { s.canvas.dataset.fallback = 'true'; return; }
      void textureImage(s.world).then(img=>{
        if (!surfaces.has(s) || lost) return;
        uploads.set(s,img);
        schedule();
      }).catch(()=>{if(surfaces.has(s))s.canvas.dataset.fallback='true';});
    },
    schedule,
    remove(s: Surface) {
      uploads.delete(s);
      surfaces.delete(s);
      if (s.texture) gl.deleteTexture(s.texture);
      if (surfaces.size) return;
      cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      gl.deleteBuffer(triangle);
      gl.deleteProgram(program);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      renderer = undefined;
    },
  };
}

const textures=new Map<PlanetWorld,Promise<HTMLImageElement>>();
function textureImage(world:PlanetWorld){
  const cached=textures.get(world);
  if(cached)return cached;
  const image=new Image();
  image.decoding='async';
  image.src=world==='production'?'/lucidverse/solar-convection.png':'/lucidverse/'+world+'-surface.webp';
  const task=image.decode().then(()=>image);
  textures.set(world,task);
  void task.catch(()=>textures.delete(world));
  return task;
}

let renderer: ReturnType<typeof createRenderer>;
export function attachPlanet(canvas: HTMLCanvasElement, world: PlanetWorld) {
  const context = canvas.getContext('2d');
  if (!context) { canvas.dataset.fallback = 'true'; return; }
  const engine = renderer ??= createRenderer();
  if (!engine) { canvas.dataset.fallback = 'true'; return; }
  const surface: Surface = {
    canvas, context, world, width: canvas.clientWidth, visible: true, dirty: true,
    overview: !!canvas.closest('.lv-scene'), angle: orbit[world].phase, options: { intensity: 0 },
  };
  const hit = canvas.closest('.lv-destination, .studio-sun') ?? canvas;
  function setGoldTouch(aimX:number, aimY:number, speed:number) {
    if (speed < 0) return release();
    const target = .46 + .64*Math.min(1,speed/1.8);
    const prev = surface.hover;
    if (prev && (prev.target || prev.strength > .02)) {
      prev.aimX = aimX;
      prev.aimY = aimY;
      prev.target = Math.max(prev.target, target);
    } else {
      surface.goldVelocity = {x:0,y:0};
      surface.hover = {x:aimX,y:aimY,aimX,aimY,strength:0,target};
    }
  }
  let lastGoldMove = 0;
  function hoverAt(e: PointerEvent) {
    const rect = canvas.getBoundingClientRect();
    const aimX = 2*(e.clientX-rect.left)/rect.width-1, aimY = 1-2*(e.clientY-rect.top)/rect.height;
    if(world==='websites'){
      const x=aimX*1.65,y=aimY*1.65;
      if(x*x+y*y>1 || e.pointerType==='touch')return release();
      if (surface.options.approaching) return release();
      setNeonSunHover(true);
      surface.hover={x,y,aimX:x,aimY:y,strength:surface.hover?.strength??0,target:1};
      return;
    }
    if (world === 'marketing') {
      if (aimX*aimX + aimY*aimY > 1 || e.pointerType !== 'mouse') return release();
      const elapsed = e.timeStamp - lastGoldMove;
      lastGoldMove = e.timeStamp;
      const speed = elapsed > 0 && elapsed < 180 ? Math.hypot(e.movementX, e.movementY) / elapsed : 0;
      setGoldTouch(aimX, aimY, speed);
      return;
    }
    if (aimX*aimX + aimY*aimY > .34) return release();
    surface.hover = { x:surface.hover?.x ?? aimX, y:surface.hover?.y ?? aimY, aimX, aimY,
      strength: surface.hover?.strength ?? 0, target: 1 };
  }
  function release() {
    if (world === 'websites' && surface.hover?.target) setNeonSunHover(false);
    if (surface.hover) surface.hover.target = 0;
  }
  if (world === 'production' || world === 'websites' || world === 'marketing') {
    hit.addEventListener('pointermove', hoverAt as EventListener);
    hit.addEventListener('pointerleave', release);
    hit.addEventListener('pointercancel', release);
    window.addEventListener('blur', release);
  }
  engine.add(surface);
  const resize = new ResizeObserver(([entry]) => {
    surface.width = entry.contentRect.width;
    surface.dirty = true;
    engine.schedule();
  });
  resize.observe(canvas);
  const observer = new IntersectionObserver(([entry]) => {
    surface.visible = entry.isIntersecting;
    if (!surface.visible) surface.lastPaint=undefined;
    engine.schedule();
  });
  observer.observe(canvas);
  return {
    setGoldTouch,
    update(options: PlanetOptions) {
      // Include the halo outside the globe. Measure once on take-off, never
      // from the moving canvas during the flight.
      const globeWidth = options.approaching && canvas.parentElement?.clientWidth;
      surface.landingWidth = globeWidth
        ? surface.width * Math.max(1, landingDiameter() / globeWidth)
        : undefined;
      surface.options = options;
      surface.dirty = true;
      engine.schedule();
    },
    setView(yaw: number, pitch: number) {
      if (surface.view?.yaw === yaw && surface.view.pitch === pitch) return;
      surface.view = { yaw, pitch };
      surface.dirty = true;
      engine.schedule();
    },
    dispose() {
      release();
      hit.removeEventListener('pointermove', hoverAt as EventListener);
      hit.removeEventListener('pointerleave', release);
      hit.removeEventListener('pointercancel', release);
      window.removeEventListener('blur', release);
      resize.disconnect();
      observer.disconnect();
      engine.remove(surface);
      delete canvas.dataset.ready;
      delete canvas.dataset.fallback;
    },
  };
}
