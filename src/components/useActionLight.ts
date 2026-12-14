import { useEffect } from 'react';
import '../styles/actions.css';

export function useActionLight() {
  useEffect(() => {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let active: HTMLElement | null = null;
    function reset() {
      active?.style.removeProperty('--light-x');
      active?.style.removeProperty('--lean');
      active = null;
    }
    function move(event: PointerEvent) {
      if (event.pointerType === 'touch' || reduced.matches) return;
      const button = event.target instanceof Element ? event.target.closest<HTMLElement>('.lucid-action') : null;
      if (button !== active) reset();
      if (!button) return;
      active = button;
      const rect = button.getBoundingClientRect();
      const t = (event.clientX - rect.left) / rect.width;
      button.style.setProperty('--light-x', t * 100 + '%');
      button.style.setProperty('--lean', (t - .5) * 8 + 'deg');
    }
    const controller = new AbortController();
    const options = {signal:controller.signal, passive:true};
    document.addEventListener('pointermove', move, options);
    document.addEventListener('pointerleave', reset, options);
    window.addEventListener('blur', reset, options);
    return () => { controller.abort(); reset(); };
  }, []);
}
