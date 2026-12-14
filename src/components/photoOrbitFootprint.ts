import { projectPhoto } from './photoOrbitGeometry';
import { samplePhotoPatch, type PhotoPatch } from './photoOrbitSurface';

// Local east and south on a region's map, expressed in camera coordinates.
// Keeping one chart across a collection also keeps the photographs upright at the poles.
export function regionFrame(longitude: number, latitude: number, yaw: number, pitch: number) {
  const d = longitude - yaw;
  const sin = Math.sin(d), cos = Math.cos(d);
  const sp = Math.sin(pitch), cp = Math.cos(pitch);
  const sl = Math.sin(latitude), cl = Math.cos(latitude);
  return {
    normal: projectPhoto(longitude, latitude, yaw, pitch),
    across: { x: cos, y: -sin * sp, z: -sin * cp },
    down: { x: sl * sin, y: sl * cos * sp + cl * cp, z: sl * cos * cp - cl * sp },
  };
}

type UV = { u: number; v: number };
const corners: UV[] = [{ u: 0, v: 0 }, { u: 1, v: 0 }, { u: 1, v: 1 }, { u: 0, v: 1 }];

// A tile meeting the horizon gets a curved, clipped pointer target that follows
// the same surface as its texture. A hidden back face cannot intercept a click.
export function photoFootprint(p: PhotoPatch, cx: number, cy: number) {
  const depth = ({ u, v }: UV) =>
    p.normal.z + (2 * u - 1) * p.halfWidth * p.across.z + (2 * v - 1) * p.halfHeight * p.down.z;
  const polygon: UV[] = [];
  let previous = corners[3], previousZ = depth(previous);
  for (const point of corners) {
    const z = depth(point);
    if ((z >= 0) !== (previousZ >= 0)) {
      const t = previousZ / (previousZ - z);
      polygon.push({ u: previous.u + t * (point.u - previous.u), v: previous.v + t * (point.v - previous.v) });
    }
    if (z >= 0) polygon.push(point);
    previous = point; previousZ = z;
  }
  if (polygon.length < 3) return;
  const outline = [];
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i], b = polygon[(i + 1) % polygon.length];
    for (let step = 0; step < 6; step++) {
      const t = step / 6;
      const point = samplePhotoPatch(p, a.u + (b.u - a.u) * t, a.v + (b.v - a.v) * t, cx, cy);
      left = Math.min(left, point.x); top = Math.min(top, point.y);
      right = Math.max(right, point.x); bottom = Math.max(bottom, point.y);
      outline.push(point);
    }
  }
  if (right - left < 1 || bottom - top < 1) return;
  return { left, top, right, bottom, clip: 'polygon(' + outline.map(point =>
    (point.x - left).toFixed(1) + 'px ' + (point.y - top).toFixed(1) + 'px').join(',') + ')' };
}
