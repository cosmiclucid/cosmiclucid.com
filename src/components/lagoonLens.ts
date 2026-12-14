import { focalLength, horizon, type Frame, type Wake } from './lagoonWater';

// Distances are in units of the camera's starting height above the lagoon.
export const portRadius = .12;
export function lensCamera(width: number, height: number, frame: Frame) {
  return { width, height, focal: focalLength(width, height), skyline: frame.top + horizon * frame.h, eye: frame.eye };
}
type Camera = ReturnType<typeof lensCamera>;

// The near limit of the visible underside is the intersection at the rim of
// the port. The far limit stays on the horizon as the camera passes through.
export function undersideTop(camera: Camera) {
  const { width, height, focal, eye, skyline } = camera;
  const below = Math.max(0, -eye);
  const rim = Math.hypot(focal, width * .5);
  const chord = Math.sqrt(Math.max(portRadius ** 2 * .065, portRadius ** 2 - below ** 2));
  return Math.max(-height * .022, skyline - height * .028 - rim * below * 1.22 / chord);
}

// Intersect the travelling surface with the spherical glass of the camera port.
// A level camera keeps a stable horizon; it is the near water that crosses it.
export function waterlineAt(camera: Camera, x: number, time: number, wakes: Wake[]) {
  const { width, height, focal, skyline, eye } = camera;
  const ray = (x - width / 2) / focal;
  const bearing = 1 / Math.hypot(1, ray);
  const z = portRadius * bearing;
  const worldX = ray * z;
  let swell = .015 * Math.sin(8.6 * worldX + 4.1 * z - 1.5 * time)
    + .009 * Math.sin(16.2 * worldX - 7.3 * z + 1.14 * time)
    + .0036 * Math.sin(30 * worldX + 5.2 * z - 2.27 * time);
  // Follow the large swell at eye level. Small travelling ripples still cross the glass.
  swell *= .24 + .76 * Math.min(1, Math.abs(eye) / .16);
  for (const wake of wakes) {
    if (wake.lensX === undefined) continue;
    const age = Math.max(0, time - wake.born);
    const distance = Math.abs(x / width - wake.lensX);
    swell += .023 * wake.strength * Math.exp(-2.2 * age - distance * 5)
      * Math.sin(8 * age - 22 * distance);
  }
  // At the crossing both views share one horizon, including during pointer wakes.
  const rippleWeight = Math.min(1, Math.abs(eye) / .055);
  const offset = eye - swell * rippleWeight * .4;
  const chord = Math.sqrt(Math.max(.0001, portRadius * portRadius - offset * offset));
  return Math.max(-height, Math.min(2 * height, skyline + focal * offset / (chord * bearing)));
}

export function portSurface(camera: Camera, time: number, wakes: Wake[]) {
  const { width, height } = camera;
  const count = Math.min(220, Math.max(48, Math.ceil(width / 9)));
  const below = new Path2D(), crest = new Path2D(), refraction = new Path2D();
  const edge: { x: number; y: number; thickness: number }[] = [];
  let min = Infinity, max = -Infinity;
  for (let i = 0; i <= count; i++) {
    const x = width * i / count;
    const y = waterlineAt(camera, x, time, wakes);
    const slope = i ? (y - edge[i - 1].y) / (width / count) : 0;
    const edgeOn = Math.min(1, Math.abs(camera.eye) / .22);
    const thickness = (.7 + edgeOn * Math.min(4, height * .004)) * (1 + Math.min(.45, Math.abs(slope)));
    edge.push({ x, y, thickness });
    min = Math.min(min, y); max = Math.max(max, y + thickness);
    if (!i) crest.moveTo(x, y); else crest.lineTo(x, y);
  }
  below.addPath(crest); below.lineTo(width, height * 2 + 1); below.lineTo(0, height * 2 + 1); below.closePath();
  refraction.addPath(crest);
  for (let i = count; i >= 0; i--) {
    const { x, y, thickness } = edge[i];
    refraction.lineTo(x, y + thickness);
  }
  refraction.closePath();
  return { below, crest, refraction, min, max };
}

// The wet edge bends a narrow band of the actual rendered scene, including the globe.
export function drawWetGlass(ctx: CanvasRenderingContext2D, buffer: HTMLCanvasElement,
  view: ReturnType<typeof portSurface>, width: number, height: number, sunX: number) {
  const top = Math.max(0, Math.floor(view.min - 2));
  const bend = Math.max(1.2, Math.min(3, height * .003));
  const bottom = Math.min(height, Math.ceil(view.max + bend + 2));
  if (bottom <= top) return;
  const sample = buffer.getContext('2d');
  if (sample) {
    const dpr = ctx.getTransform().a;
    const size = bottom - top;
    sample.globalCompositeOperation = 'copy';
    sample.drawImage(ctx.canvas, 0, top * dpr, width * dpr, size * dpr, 0, 0, buffer.width, buffer.height);
    ctx.save(); ctx.clip(view.refraction); ctx.globalAlpha = .85;
    ctx.drawImage(buffer, -width * .008, top - bend, width * 1.016, size * 1.012);
    ctx.fillStyle = '#467d812e'; ctx.fillRect(0, top, width, size);
    ctx.restore();
  }
  ctx.save();
  const sheen = ctx.createLinearGradient(0, 0, width, 0);
  const sun = Math.max(.22, Math.min(.78, sunX / width));
  sheen.addColorStop(0, '#d7efef40'); sheen.addColorStop(sun - .20, '#e3ece56b');
  sheen.addColorStop(sun, '#ffedbed4'); sheen.addColorStop(sun + .20, '#c6e4e67d');
  sheen.addColorStop(1, '#d0eeee3d');
  ctx.strokeStyle = sheen; ctx.lineWidth = Math.max(.6, Math.min(1.2, height * .001));
  ctx.lineJoin = 'round'; ctx.stroke(view.crest); ctx.restore();
}
