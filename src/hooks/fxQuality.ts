export type FxQuality = 'high' | 'balanced' | 'low';

const levels: FxQuality[] = ['low', 'balanced', 'high'];
let quality: FxQuality = 'high';
const subscribers = new Set<() => void>();

// The render loops read this directly. A tier change never remounts a scene,
// restarts a flight or changes the user's stored animation intensity.
export const getFxQuality = () => quality;

export function subscribeFxQuality(callback: () => void) {
  subscribers.add(callback);
  return () => { subscribers.delete(callback); };
}

function publish(next: FxQuality) {
  document.documentElement.dataset.fxQuality = next;
  if (quality === next) return;
  quality = next;
  subscribers.forEach(notify => notify());
}

// Measure browser frames, independent of the lower update rates of individual
// shaders. One stall may spoil a good window but cannot cause a downgrade.
export function createFxSampler(initial: FxQuality, change: (next: FxQuality) => void, ceiling: FxQuality = 'high') {
  let index = levels.indexOf(initial);
  let elapsed = 0, frames = 0, late = 0;
  let strained = 0, stable = 0;
  let recovery = 10, sinceUpgrade = Infinity;

  return (delta: number) => {
    if (delta <= 0) return;
    elapsed += Math.min(delta, 80);
    frames++;
    if (delta > 22) late++;
    if (elapsed < 800) return;

    const mean = elapsed / frames;
    const slow = late >= 3 && (mean > 20 || late / frames > .15);
    const smooth = mean < 18.2 && late / frames < .05;
    elapsed = frames = late = 0;
    strained = slow ? strained + 1 : 0;
    stable = smooth ? stable + 1 : 0;
    sinceUpgrade++;

    if (index > 0 && strained >= 2) {
      // If the last increase quickly proved too expensive, wait longer
      // before trying again, up to 32 seconds of smooth frames.
      recovery = sinceUpgrade <= 6 ? Math.min(40, recovery * 2) : 10;
      strained = 0;
      change(levels[--index]);
    } else if (index < levels.indexOf(ceiling) && stable >= recovery) {
      stable = sinceUpgrade = 0;
      change(levels[++index]);
    }
  };
}

export function monitorFxQuality(ceiling: FxQuality) {
  publish(ceiling);
  if (ceiling === 'low') return;

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let frame = 0, previous = 0;
  let sample: ReturnType<typeof createFxSampler>;
  function tick(now: number) {
    if (previous) sample(now - previous);
    previous = now;
    frame = requestAnimationFrame(tick);
  }
  function visibility() {
    cancelAnimationFrame(frame);
    if (document.hidden || reduced.matches) return;
    previous = 0;
    sample = createFxSampler(quality, publish, ceiling);
    frame = requestAnimationFrame(tick);
  }
  visibility();
  document.addEventListener('visibilitychange', visibility);
  reduced.addEventListener('change', visibility);
  return () => {
    cancelAnimationFrame(frame);
    document.removeEventListener('visibilitychange', visibility);
    reduced.removeEventListener('change', visibility);
  };
}
