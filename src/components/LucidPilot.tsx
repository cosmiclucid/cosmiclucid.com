import { createElement, useLayoutEffect, useRef } from 'react';
import './LucidPilot.css';

interface FloatElement extends HTMLElement {
  pause(): void;
  play(): void;
}

export function LucidPilot({ still = false, cursorLocked = false, transmitting = false, hint = false, arriving = false }: { still?: boolean; cursorLocked?: boolean; transmitting?: boolean; hint?:boolean; arriving?:boolean }) {
  const ref = useRef<FloatElement>(null);
  useLayoutEffect(() => {
    const actor = ref.current;
    let active = true;
    void customElements.whenDefined('louis-float').then(() => {
      if (!active || !actor) return;
      if (still || matchMedia('(prefers-reduced-motion: reduce)').matches) actor.pause();
      else actor.play();
    });
    return () => { active = false; };
  }, [still]);
  return createElement('louis-float', { ref, class: 'lucid-pilot-model', 'data-hint': hint ? '' : undefined, 'data-arrive': arriving ? '' : undefined, 'data-still': still ? '' : undefined, 'data-cursor-locked': cursorLocked ? '' : undefined, 'data-transmitting': transmitting ? '' : undefined, 'aria-hidden': true });
}
