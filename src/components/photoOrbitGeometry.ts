import { attachPlanet } from './planetRenderer';
import { photoRegions } from './photoOrbitRegions';

// Coordinates are in units of the surrounding photo shell. North is up.
export const PHOTO_GLOBE_RADIUS = .74;
const horizon = -Math.sqrt(1 - PHOTO_GLOBE_RADIUS ** 2);

export function projectPhoto(longitude: number, latitude: number, yaw: number, pitch: number) {
  const longitudeFromCamera = longitude - yaw;
  const meridianRadius = Math.cos(latitude);
  const north = Math.sin(latitude);
  const forward = meridianRadius * Math.cos(longitudeFromCamera);
  const z = north * Math.sin(pitch) + forward * Math.cos(pitch);
  return {
    x: meridianRadius * Math.sin(longitudeFromCamera),
    y: forward * Math.sin(pitch) - north * Math.cos(pitch),
    z,
    visible: z > horizon,
    scale: .54 + .58 * ((z + 1) / 2) ** 2,
  };
}

export function createSectorLights(planet: HTMLElement, regions = photoRegions) {
  const lights = regions.map(region => ({
    region, element: planet.querySelector<HTMLElement>(`[data-sector="${region.id}"]`)!,
  }));
  let lastYaw: number | undefined, lastPitch: number | undefined;
  return function setView(yaw: number, pitch: number) {
    if (yaw === lastYaw && pitch === lastPitch) return;
    lastYaw = yaw;
    lastPitch = pitch;
    for (const { region, element } of lights) {
      const { x, y, z } = projectPhoto(region.longitude, region.latitude, yaw, pitch);
      element.hidden = z <= 0;
      if (element.hidden) continue;
      // A circular pool of light projects to an ellipse as its sector rounds the limb.
      const center = 50 * (1 - .07 * (1 - z));
      element.style.transform = `translate(${x * center}%,${y * center}%) rotate(${Math.atan2(y, x)}rad) scale(${.82 * z},.82)`;
      element.style.opacity = String(Math.min(1, z / .34));
    }
  };
}

export function attachPhotoGlobe(canvas: HTMLCanvasElement, world: 'audio' | 'film' | 'photography' = 'photography') {
  const surface = attachPlanet(canvas, world);
  if (surface) {
    surface.setView(0, 0);
    return { setView: surface.setView, dispose: surface.dispose };
  }

  // The planet poster beneath the canvas still shows when WebGL is unavailable.
  // Project its geographic grid in 2D so dragging retains its orientation cues.
  const ctx = canvas.getContext('2d');
  canvas.width = canvas.height = 640;
  let yaw = 0, pitch = 0, frame = 0;
  function draw() {
    frame = 0;
    if (!ctx) return;
    const r = canvas.width / 2;
    ctx.clearRect(0, 0, r * 2, r * 2);
    ctx.strokeStyle = 'rgba(177,207,236,.36)';
    ctx.lineWidth = .85;
    ctx.beginPath();
    const line = (fixed: number, meridian: boolean) => {
      let penDown = false;
      const segments = meridian ? 48 : 96;
      for (let i = 0; i <= segments; i++) {
        const t = (i / segments - .5) * Math.PI;
        const p = projectPhoto(meridian ? fixed : t * 2, meridian ? t : fixed, yaw, pitch);
        if (p.z < 0) { penDown = false; continue; }
        const x = r + r * p.x, y = r + r * p.y;
        if (penDown) ctx.lineTo(x, y); else ctx.moveTo(x, y);
        penDown = true;
      }
    };
    for (let i = 0; i < 24; i++) line(i * Math.PI / 12, true);
    for (let i = -3; i <= 3; i++) line(i * Math.PI / 8, false);
    ctx.stroke();
  }
  draw();
  return {
    setView(nextYaw: number, nextPitch: number) {
      if (yaw === nextYaw && pitch === nextPitch) return;
      yaw = nextYaw; pitch = nextPitch;
      if (!frame) frame = requestAnimationFrame(draw);
    },
    dispose() { cancelAnimationFrame(frame); },
  };
}
