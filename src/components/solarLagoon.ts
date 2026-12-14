import { portRadius, drawWetGlass, lensCamera, portSurface, undersideTop } from './lagoonLens';
import { horizon, photoFrame, rippleY, sourceY, wakeLifetime, type Frame, type Wake } from './lagoonWater';

type SceneOptions = {
  width: number; height: number; scroll: number; depth: number; time: number;
  density: number; currentRows: number;
  landing: number; reading: number; bed: HTMLCanvasElement | null;
  globe: CanvasImageSource | null;
  orbit: HTMLCanvasElement | null; lagoon: HTMLImageElement | null;
  lensBuffer: HTMLCanvasElement; ocean: HTMLImageElement | null; softOcean: HTMLCanvasElement | null;
  wakes: Wake[]; paintWater: (frame: Frame) => boolean;
};

const tau = Math.PI * 2;
const mix = (from: number, to: number, t: number) => from + (to - from) * t;
export function ramp(a: number, b: number, n: number) {
  const t = Math.max(0, Math.min(1, (n - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// Fade a few seeds at the density boundary. All other particles keep their
// trajectories and callers can stop as soon as the first seed is invisible.
export function particleAlpha(index:number, count:number, density:number) {
  return ramp(0, 6, density * (count + 5) - index);
}

function drawOrb(ctx: CanvasRenderingContext2D, texture: CanvasImageSource | null, x: number, y: number, radius: number) {
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, radius, 0, tau); ctx.clip();
  if (texture) ctx.drawImage(texture, x - radius, y - radius, 2 * radius, 2 * radius);
  else {
    const shade = ctx.createRadialGradient(x - radius * .4,y - radius * .5,0,x,y,radius * 1.2);
    shade.addColorStop(0, '#fff3b1'); shade.addColorStop(.36, '#eab758');
    shade.addColorStop(.76, '#996325'); shade.addColorStop(1, '#493014');
    ctx.fillStyle = shade; ctx.fill();
  }
  ctx.restore();
}

// Fixed seeds keep the same suspended particles in view when the visitor scrolls back up.
const motes = Array.from({ length: 62 }, (_, i) => ({
  u: (i * .618034 + .09) % 1, v: (i * .754878 + .21) % 1,
  depth: .22 + .78 * ((i * .414214 + .33) % 1),
}));

// So the bottom of the cloud deck merges into the daylight sky as the camera passes it.
export function featherClouds(image: HTMLImageElement) {
  const plate = document.createElement('canvas');
  plate.width=image.naturalWidth; plate.height=image.naturalHeight;
  const ctx=plate.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(image,0,0);
  ctx.globalCompositeOperation='destination-in';
  const feather=ctx.createLinearGradient(0,plate.height*.82,0,plate.height);
  feather.addColorStop(0,'#000'); feather.addColorStop(1,'transparent');
  ctx.fillStyle=feather;ctx.fillRect(0,0,plate.width,plate.height);
  return plate;
}

// Viewport heights from entry. The three sky chapters start at 1, 2 and 3;
// the dive invitation is at 4 and Discover at 6.5.
const cameraDescentStart = 4.44;
const cameraDescentEnd = 6.41;
export const impactScroll = 4.84;
export const deepStart = 6.12;

export function softFocusPlate(photo: HTMLImageElement) {
  const plate = document.createElement('canvas');
  plate.width = 224;
  plate.height = Math.round(plate.width * photo.naturalHeight / photo.naturalWidth);
  const ctx = plate.getContext('2d');
  if (!ctx) return null;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(photo, 0, 0, plate.width, plate.height);
  return plate;
}
export function flightFrame(width:number,height:number,scroll:number) {
  const portrait=width<=740 && height>width;
  const shoreRadius=Math.min(width*(portrait ? .157 : .15),height*.113);
  const orbitRadius=Math.min(width*.305,height*.183);
  const radius=mix(orbitRadius,shoreRadius,ramp(.32,1.53,scroll));
  const settledY=height*(portrait ? .417 : .555);
  const descent = ramp(cameraDescentStart, cameraDescentEnd, scroll);
  // Follow the ball from above. Brake gently near the surface before following it into the deep.
  const distance = 1 - 2 * descent;
  const eye = distance * (.12 + (distance > 0 ? .88 : .53) * distance * distance);
  const lens = 1 - ramp(-portRadius, portRadius, eye);
  // Keep the sphere clear of the two HUD rows on shorter viewports.
  const orbitY = portrait
    ? Math.max(height * .502, Math.min(height * .60, 255 + orbitRadius))
    : height > 500 ? Math.max(height * .514, Math.min(height * .585, 214 + orbitRadius)) : height * .514;
  const frame = photoFrame(width, height, 1 - ramp(2.83, 4.04, scroll), eye);
  // Project the splash point and the globe from the same descending eye.
  // Distant cliffs hold their bearing while the splash approaches the horizon.
  const skyline = frame.top + horizon * frame.h;
  const parallax = (frame.waterY - skyline) * (eye - 1);
  const contactY = frame.waterY + parallax;
  const skyY = height * (portrait ? .406 : .444);
  const coastY = mix(orbitY, skyY, ramp(.28, 1, scroll));
  // Match velocity on both sides of contact. Drag gradually takes over from gravity
  // and the descending camera catches the stone after the lens is underwater.
  const waterAtImpact = height * .5 + (frame.waterY - skyline);
  const fallDistance = waterAtImpact - shoreRadius - skyY;
  const duration = impactScroll - 3.35;
  const impactSpeed = Math.max(height * .53, 2 * fallDistance / duration);
  // A slow initial drift and a steeper final arc meet the underwater velocity exactly.
  const power = (impactSpeed * duration / fallDistance - .9) / .55;
  const elapsed = scroll - impactScroll;
  const t = Math.max(0, 1 + elapsed / duration);
  const terminalSpeed = height * .085;
  const travel = elapsed <= 0 ? fallDistance * (.45 * t * t + .55 * t ** power)
    : fallDistance + terminalSpeed * elapsed + (impactSpeed - terminalSpeed) * -Math.expm1(-2.2 * elapsed) / 2.2;
  // Once submerged, follow the sinking sphere. Let the relative camera velocity
  // at contact decay smoothly instead of letting the descending eye overtake it.
  const approachEye = (at: number) => {
    const d = 1 - 2 * ramp(cameraDescentStart, cameraDescentEnd, at);
    return d * (.12 + (d > 0 ? .88 : .53) * d * d);
  };
  const contactEye = approachEye(impactScroll);
  const contactVelocity = (contactEye - approachEye(impactScroll - .001)) / .001;
  const follow = elapsed <= 0 ? parallax : (frame.waterY - skyline)
    * (contactEye - 1 + contactVelocity * -Math.expm1(-3 * elapsed) / 3);
  const projectedY = coastY + travel + follow;
  const y = mix(projectedY, settledY, ramp(5.85, 6.64, scroll));
  return {radius, y, lens, frame, contactY};
}

function fallbackWater(ctx:CanvasRenderingContext2D,scene:SceneOptions,frame:Frame) {
  const {width,height,lagoon,time,wakes}=scene;
  ctx.fillStyle='#7794b1';ctx.fillRect(0,0,width,height);
  if (!lagoon) return;
  const {naturalWidth:w,naturalHeight:h}=lagoon;
  ctx.drawImage(lagoon,0,0,w,h*horizon,frame.left,frame.top,frame.w,frame.h*horizon+.5);
  const sky = ctx.createLinearGradient(0, frame.top - .78 * frame.h, 0, frame.top + .12 * frame.h);
  sky.addColorStop(0, '#2e5c91'); sky.addColorStop(.867, '#7a9ebf'); sky.addColorStop(1, 'rgba(122,158,191,0)');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, width, Math.max(0, frame.top + .12 * frame.h));
  const strip=Math.max(3,Math.ceil(height/Math.min(120,scene.currentRows)));
  const waterTop=Math.max(0,frame.top+horizon*frame.h);
  for (let py=waterTop;py<height;py+=strip) {
    const v = sourceY(frame, py), end = sourceY(frame, Math.min(height, py + strip));
    const strength=ramp(horizon,1,v);
    const shift=strength*(Math.sin(py*.046-time)*2.5+Math.cos(py*.023+time*.6));
    ctx.drawImage(lagoon,0,v*h,w,Math.max(1,(end-v)*h),frame.left-4+shift,py,frame.w+8,strip+.55);
  }
  for(const wake of wakes) {
    if (wake.lensX !== undefined) continue;
    const age=time-wake.born;
    const px=frame.left+wake.u*frame.w;
    const py = rippleY(frame, wake.v);
    const size=age*frame.w*.067+2;
    ctx.beginPath();ctx.ellipse(px,py,size,size*.24,0,0,tau);
    ctx.strokeStyle='rgba(194,242,235,'+Math.sin(Math.PI*age/wakeLifetime)*.65*wake.strength+')';ctx.lineWidth=1.3;ctx.stroke();
  }
}

function aboveWater(ctx: CanvasRenderingContext2D, scene: SceneOptions, frame: Frame) {
  const {width,height,scroll,orbit}=scene;
  const stratosphere=1-ramp(.95,3.15,scroll);
  if (scroll>.28 && !scene.paintWater(frame)) fallbackWater(ctx,scene,frame);
  if (stratosphere>0) {
    ctx.save();ctx.globalAlpha=stratosphere;
    if (orbit) {
      const scale=Math.max(width/orbit.width,height/orbit.height)*1.44;
      const w=orbit.width*scale,h=orbit.height*scale;
      const descent = .65 * ramp(.1, 1.22, scroll) + .35 * ramp(1, 2.85, scroll);
      const y=height*.894-h*.655-height*.87*descent;
      if (y > 0) { ctx.fillStyle='#050610';ctx.fillRect(0,0,width,y+1); }
      ctx.drawImage(orbit,(width-w)/2,y,w,h);
    } else {
      ctx.fillStyle='#070817';ctx.fillRect(0,0,width,height);
    }
    ctx.restore();
  }
  const tone=ctx.createLinearGradient(0,0,0,height);
  tone.addColorStop(0,'#07182748');tone.addColorStop(.52,'#0c203405');tone.addColorStop(1,'#031c2b64');
  ctx.fillStyle=tone;ctx.fillRect(0,0,width,height);
}

// Keep only the deeper reef and feather its upper edge into the open-water layer.
export function prepareSeabed(photo: HTMLImageElement) {
  const bed = document.createElement('canvas');
  bed.width = Math.min(1440, photo.naturalWidth);
  const crop = Math.round(photo.naturalHeight * .35);
  bed.height = Math.round((photo.naturalHeight - crop) * bed.width / photo.naturalWidth);
  const ctx = bed.getContext('2d');
  if (!ctx) return null;
  const { width, height } = bed;
  ctx.drawImage(photo, 0, crop, photo.naturalWidth, photo.naturalHeight - crop, 0, 0, width, height);
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = '#527c9c'; ctx.fillRect(0, 0, width, height);
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = '#0530436e'; ctx.fillRect(0, 0, width, height);
  ctx.globalCompositeOperation = 'destination-in';
  const fog = ctx.createLinearGradient(0, 0, 0, height);
  fog.addColorStop(0, 'transparent'); fog.addColorStop(.38, '#0007'); fog.addColorStop(.8, '#000');
  ctx.fillStyle = fog; ctx.fillRect(0, 0, width, height);
  return bed;
}

// Bend only the photograph. Adjacent strips share their displaced source edge,
// so the light shafts undulate continuously while the globe and type stay steady.
function drawCurrent(ctx: CanvasRenderingContext2D, plate: HTMLImageElement | HTMLCanvasElement,
  scene: SceneOptions, x: number, y: number, w: number, h: number, amplitude: number,
  projectRow?: (screenY: number) => number) {
  const { height, time } = scene;
  const sourceW = plate.width, sourceH = plate.height;
  const rows = projectRow ? scene.currentRows : Math.round(scene.currentRows * 48 / 140);
  const band = Math.max(projectRow ? 3 : 8, Math.ceil(height / rows));
  const top = Math.max(0, y), bottom = Math.min(height, y + h);
  const phase = time * .82;
  const sampleY = (py: number) => {
    const v = projectRow ? projectRow(py) : (py - y) / h;
    return v + amplitude / h * Math.sin(Math.PI * v) * Math.sin(v * 16 - phase);
  };
  let from = sampleY(top);
  for (let py = top; py < bottom; py += band) {
    const end = Math.min(py + band, bottom);
    const to = sampleY(end);
    const v = from;
    const shift = amplitude * (Math.sin(v * 13 + phase) + .47 * Math.sin(v * 26 - phase * .61));
    if (to > from) {
      ctx.drawImage(plate, 0, from * sourceH, sourceW, (to - from) * sourceH,
        x + shift, py, w, end - py + .45);
    }
    from = to;
  }
}

function underwaterPlate(ctx: CanvasRenderingContext2D, scene: SceneOptions,
  camera: ReturnType<typeof lensCamera>, immersion: number, focus: number, sunX: number) {
  const { width, height, depth, ocean, softOcean } = scene;
  if (!ocean) {
    const water = ctx.createLinearGradient(0, 0, 0, height);
    water.addColorStop(0, '#4ba6b3'); water.addColorStop(.24, '#126383'); water.addColorStop(1, '#052d50');
    ctx.fillStyle = water; ctx.fillRect(0, 0, width, height);
    return;
  }
  // The same column of water is visible through the lens during and after immersion.
  // The highlight sits at 59% of this photograph. Align it with the sun between
  // the cliffs; portrait and landscape viewports then share the same light source.
  const sunU = .59;
  const scale = Math.max((sunX + 14) / (sunU * ocean.naturalWidth),
    (width - sunX + 14) / ((1 - sunU) * ocean.naturalWidth), height * 1.56 / ocean.naturalHeight);
  const w = ocean.naturalWidth * scale, h = ocean.naturalHeight * scale;
  const x = sunX - sunU * w;
  // The distant light shafts barely shift as the port crosses the surface.
  const y = Math.max(height - h, -height * (.022 + .075 * immersion + depth * .36));
  const amplitude = Math.min(width * .012, 10) * (1 - .52 * depth);
  const release = ramp(6.20, 7.72, scene.scroll);
  const top = undersideTop(camera);
  const span = Math.max(1, camera.skyline - top);
  const edgeV = .113 + .52 * span / h;
  // At grazing incidence the textured ceiling is edge-on. As the eye drops,
  // upward rays see more of its underside. The deeper rays stay horizon-anchored.
  const projectRow = (py: number) => {
    const t = Math.max(0, Math.min(1, (py - top) / span));
    const wet = py < camera.skyline
      ? edgeV * t + (edgeV - Math.min(edgeV * 2.5, span / h)) * t * t * (1 - t)
      : edgeV + (py - camera.skyline) / h;
    return Math.max(0, Math.min(1, mix(wet, (py - y) / h, release)));
  };
  function paint(plate: HTMLCanvasElement | HTMLImageElement) {
    if (release < 1) drawCurrent(ctx, plate, scene, x, 0, w, height, amplitude, projectRow);
    else drawCurrent(ctx, plate, scene, x, y, w, h, amplitude);
  }
  if (softOcean && focus < 1) {
    paint(softOcean);
    ctx.save(); ctx.globalAlpha *= focus;
    paint(ocean); ctx.restore();
  } else {
    paint(ocean);
  }
}

function underwaterAtmosphere(ctx: CanvasRenderingContext2D, scene: SceneOptions, immersion: number) {
  const { width, height, time, depth } = scene;
  ctx.fillStyle = 'rgba(3,28,84,' + .95 * depth * (1 - depth) + ')';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = 'rgba(1,8,24,' + (1 - Math.exp(-2.85 * depth)) + ')';
  ctx.fillRect(0, 0, width, height);
  const shade = ctx.createLinearGradient(0, 0, 0, height);
  shade.addColorStop(0, '#00182f2b'); shade.addColorStop(.45, '#095e7110'); shade.addColorStop(1, '#010e22b8');
  ctx.fillStyle = shade; ctx.fillRect(0, 0, width, height);
  if (scene.landing > 0 && scene.bed) {
    const scale = Math.max(width * 1.035 / scene.bed.width, height * .77 / scene.bed.height);
    const w = scene.bed.width * scale, h = scene.bed.height * scale;
    const top = height - h + (1 - scene.landing) * height * .57;
    ctx.save(); ctx.globalAlpha = scene.landing * .94;
    drawCurrent(ctx, scene.bed, scene, (width - w) / 2, top, w, h, Math.min(3, width * .004));
    ctx.restore();
  }
  for (let i=0; i<motes.length; i++) {
    const alpha=particleAlpha(i,motes.length,scene.density);
    if(!alpha)break;
    const mote=motes[i];
    const travel = mote.v - immersion * (.025 + .11 * mote.depth ** 2)
      - depth * (.65 + mote.depth * 2.5) - time * .004 * mote.depth;
    const y = ((travel % 1 + 1) % 1) * (height + 12) - 6;
    const x = width * mote.u + 5 * Math.sin(time * .28 + mote.v * 15);
    ctx.beginPath(); ctx.arc(x, y, .45 + mote.depth * 1.25, 0, tau);
    ctx.fillStyle = 'rgba(207,252,242,' + alpha * (.09 + .42 * mote.depth ** 2) * (1 - .52 * depth) + ')'; ctx.fill();
  }
}

function surfaceContact(ctx: CanvasRenderingContext2D, scene: SceneOptions, y: number, waterY: number, r: number) {
  const { width, height, scroll, globe } = scene;
  const x = width / 2;
  const immersion = (y - waterY) / r;
  const near = ramp(-3.2, -.55, immersion);
  // A shallow, curved meniscus reveals precisely the dry portion of the sphere.
  const chord = r * Math.sqrt(Math.max(0, 1 - immersion ** 2));
  const split = new Path2D();
  split.moveTo(0, 0); split.lineTo(width, 0); split.lineTo(width, waterY); split.lineTo(x + chord, waterY);
  if (chord > 0) split.ellipse(x, waterY, chord, chord * .085, 0, 0, Math.PI);
  split.lineTo(0, waterY); split.closePath();

  ctx.save();
  ctx.beginPath(); ctx.rect(0,waterY,width,height); ctx.clip();
  if (immersion < .8) {
    ctx.save(); ctx.globalAlpha = .32 * near * (1 - ramp(-1,.8,immersion));
    ctx.translate(x,waterY); ctx.scale(1,-.38);
    drawOrb(ctx,globe,0,y-waterY,r); ctx.restore();
  }
  // The gold remains visible through the disturbed water before the lens crosses.
  if (immersion > -1) {
    // The swell remains visible over the sphere; enough of its shape transmits through
    // the clear water to follow it until the lens and sphere are both submerged.
    ctx.globalAlpha = (.70 - .13 * ramp(-.5, 1, immersion)) * (1 - .52 * ramp(5.05, 5.76, scroll));
    // Through the surface, the underwater portion appears shallower to an eye in air.
    ctx.translate(0, waterY); ctx.scale(1, .78); ctx.translate(0, -waterY);
    drawOrb(ctx,globe,x,y,r); ctx.globalAlpha = 1;
  }
  ctx.restore();
  ctx.save(); ctx.clip(split); drawOrb(ctx,globe,x,y,r); ctx.restore();
  if (immersion <= -1) return;
  const contact = (1 + immersion) / 2;
  const splash = ramp(0,.84,contact);
  if (splash > 0 && splash < 1) {
    for (let i = 0; i < 20; i++) {
      const m = motes[i], angle = tau * m.u;
      const dx = Math.cos(angle) * r * (.28 + splash * (.85 + m.depth * .48));
      const dy = Math.sin(angle) * r * .09 - 4 * splash * (1 - splash) * r * (.14 + m.depth * .48);
      ctx.beginPath(); ctx.ellipse(x + dx, waterY + dy, .65 + m.depth, 1.25 + 1.5 * m.depth, angle * .16, 0, tau);
      ctx.fillStyle = 'rgba(227,255,247,' + .78 * Math.sin(Math.PI * splash) + ')'; ctx.fill();
    }
  }
  if (chord > 0) {
    ctx.beginPath(); ctx.ellipse(x,waterY,chord,chord * .085,0,0,Math.PI);
    ctx.strokeStyle = '#dbfff3ba'; ctx.lineWidth = 1.5; ctx.stroke();
  }
}

export function drawLagoon(ctx: CanvasRenderingContext2D, scene: SceneOptions, flight: ReturnType<typeof flightFrame>) {
  const { width, height, scroll, time, depth, globe, lensBuffer } = scene;
  const x = width * .5;
  const { lens, frame, contactY } = flight;
  const r = flight.radius * (1 - .12 * scene.landing);
  const floorY = Math.min(height * .77, Math.max(height * .5, height - 210));
  const y = mix(flight.y, floorY - r, scene.landing);
  const bob = (Math.sin(time*.85) + .32*Math.sin(time*1.63+.8)) * Math.min(3,height*.0031);
  ctx.clearRect(0, 0, width, height);
  if (lens < 1) {
    aboveWater(ctx, scene, frame);
    if (scroll < 3.85) drawOrb(ctx,globe,x,y,r);
    else surfaceContact(ctx, scene, y, contactY + bob, r);
  }
  if (lens === 0) return;

  const camera = lensCamera(width, height, frame);
  const view = lens < 1 ? portSurface(camera, time, scene.wakes) : null;
  if (view && view.min > height) return;
  ctx.save();
  if (view) ctx.clip(view.below);
  const focus = 1 - .10 * ramp(.63, 1, lens) * (1 - ramp(deepStart, 6.39, scroll));
  const sunX = frame.left + .515 * frame.w;
  underwaterPlate(ctx, scene, camera, lens, focus, sunX);
  underwaterAtmosphere(ctx, scene, lens);
  ctx.save();
  ctx.globalAlpha = 1 - scene.reading;
  if (scene.landing > 0) {
    ctx.save(); ctx.translate(x, floorY); ctx.scale(1, .14);
    const sandShadow = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 1.24);
    sandShadow.addColorStop(0, 'rgba(0,12,23,' + scene.landing * .75 + ')');
    sandShadow.addColorStop(1, 'transparent');
    ctx.fillStyle = sandShadow; ctx.fillRect(-r * 1.24, -r * 1.24, r * 2.48, r * 2.48);
    ctx.restore();
  }
  drawOrb(ctx,globe,x,y,r);
  ctx.save(); ctx.beginPath(); ctx.arc(x,y,r,0,tau); ctx.clip();
  const light = ctx.createLinearGradient(x-r,y-r,x+r,y+r);
  light.addColorStop(0,'#fff0c04a'); light.addColorStop(.41,'#efe5ac07'); light.addColorStop(1,'#12384426');
  ctx.fillStyle=light; ctx.fillRect(x-r,y-r,2*r,2*r);
  ctx.fillStyle = 'rgba(13,25,32,' + .31 * depth + ')'; ctx.fillRect(x-r,y-r,2*r,2*r);
  ctx.restore();
  for (let i = 0; i < 13; i++) {
    const m = motes[i];
    const rise = (m.v + time * .1 + depth * 2.3) % 1;
    const bx = x + (m.u > .5 ? 1 : -1) * r * (.35 + m.depth * .69) + Math.sin(rise * 7 + i) * r * .075;
    const by = y - r * (.30 + rise * 2.4);
    if (by < -4 || by > height + 4) continue;
    ctx.globalAlpha = (1 - scene.reading) * Math.sin(rise * Math.PI) * (.63 - .33 * depth);
    ctx.beginPath(); ctx.arc(bx,by,.85 + 2.1 * m.depth,0,tau); ctx.strokeStyle='#c2f6f0'; ctx.lineWidth=.85; ctx.stroke();
  }
  ctx.restore();
  ctx.restore();
  if (view) drawWetGlass(ctx, lensBuffer, view, width, height, sunX);
}
