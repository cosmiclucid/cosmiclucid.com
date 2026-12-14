import { readIntensity, readPreference } from './hooks/fxSettings';

// The intro is in the initial HTML. Keep its input independent of React and route downloads.
class LoadingInk extends HTMLElement {
  private session?: AbortController;
  private stop?: () => void;

  connectedCallback() {
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const level = readIntensity() / 100;
    if (motion.matches || readPreference() === 'off' || !level) return;
    this.style.setProperty('--ink-opacity', String(level));
    const session = new AbortController();
    this.session = session;
    const options = { signal: session.signal, passive: true };
    const module = import('./components/lightswind/fluidInk').catch(() => null);
    let started = false;
    const start = async (event: PointerEvent) => {
      if (started || !event.isPrimary) return;
      started = true;
      const engine = await module;
      if (!engine || session.signal.aborted || this.closest('[data-ink-released], [data-arriving]')) return;
      const canvas = document.createElement('canvas');
      this.append(canvas);
      this.stop = engine.attachFluidInk(canvas, this, {
        simulationResolution: 80, dyeResolution: innerWidth < 760 ? 384 : 512, densityDissipation: 2.4,
        velocityDissipation: 1.9, pressure: .12, pressureIterations: 10, pixelRatioCap: 1.25, idleMs: 2600,
        curl: 12, splatForce: 4200, colorUpdateSpeed: 2.6,
        backgroundColor: { r: .02, g: .03, b: .08 },
      }, event);
    };
    this.addEventListener('pointermove', start, options);
    this.addEventListener('pointerdown', start, options);
    motion.addEventListener('change', () => { if (motion.matches) this.disconnectedCallback(); }, options);
  }

  disconnectedCallback() {
    this.session?.abort();
    this.stop?.();
    this.stop = undefined;
    this.replaceChildren();
  }
}

if (!customElements.get('lucid-loading-ink')) customElements.define('lucid-loading-ink', LoadingInk);
