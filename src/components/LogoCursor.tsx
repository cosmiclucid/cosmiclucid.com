import { fireTrail } from './fireTrail';
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import './logoCursor.css';

export function LogoCursor({ intensity }: { intensity: number }) {
  const layer = useRef<HTMLDivElement>(null);
  const outline = useRef<HTMLElement>(null);
  const anchor = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const field = layer.current!;
    const rim = outline.current!;
    const root = document.documentElement;
    const enabled = matchMedia('(any-hover: hover) and (any-pointer: fine) and (prefers-reduced-motion: no-preference)');
    if (!intensity) return;
    const listeners = new AbortController();
    const options = { signal: listeners.signal, capture: true, passive: true };
    let x = 0, y = 0, rimX = 0, rimY = 0;
    let frame = 0, previous = 0;
    // Manual popovers share the browser top layer with modal viewers.
    const topLayer = typeof field.showPopover === 'function';
    if (topLayer) field.setAttribute('popover','manual');
    function raise(){
      if (!topLayer || !root.hasAttribute('data-logo-cursor')) return;
      if (field.matches(':popover-open')) field.hidePopover();
      field.showPopover();
    }
    const modalChanges = new MutationObserver(records=>{
      if(records.some(record=>record.target instanceof HTMLDialogElement && record.target.open)) raise();
    });
    modalChanges.observe(document.body,{subtree:true,attributes:true,attributeFilter:['open']});
    // Touch-only visits never need a viewport-sized canvas or a trail brush.
    let trail: ReturnType<typeof fireTrail> | undefined;
    function place(element: HTMLElement, px: number, py: number) {
      element.style.transform = `translate3d(${px}px,${py}px,0)`;
    }
    function follow(now: number) {
      const remaining = Math.exp(-Math.max(0, now - previous) / 125);
      previous = now;
      rimX = x + (rimX - x) * remaining;
      rimY = y + (rimY - y) * remaining;
      if (Math.hypot(x - rimX, y - rimY) < .15) {
        place(rim, x, y);
        rimX = x;
        rimY = y;
        frame = 0;
        return;
      }
      place(rim, rimX, rimY);
      frame = requestAnimationFrame(follow);
    }
    function hide() {
      if (!root.hasAttribute('data-logo-cursor')) return;
      cancelAnimationFrame(frame);
      frame = 0;
      trail?.clear();
      root.removeAttribute('data-logo-cursor');
      if(topLayer && field.matches(':popover-open')) field.hidePopover();
      field.removeAttribute('data-pressed');
    }

    function position(event: PointerEvent) {
      if (event.pointerType !== 'mouse' || !enabled.matches) {
        hide();
        return;
      }
      const editable = event.composedPath().some(node => node instanceof Element &&
        node.matches('textarea,input:not([type]),input:is([type=text],[type=email],[type=search],[type=password],[type=url],[type=tel],[type=number]),[contenteditable=true],iframe'));
      if (editable || (!topLayer && document.querySelector('dialog:modal'))) {
        hide();
        return;
      }
      const active = root.hasAttribute('data-logo-cursor');
      x = event.clientX;
      y = event.clientY;
      trail ??= fireTrail(field, intensity);
      trail.move(x,y);
      place(anchor.current!, x, y);
      if (!active) {
        root.setAttribute('data-logo-cursor', '');
        raise();
        rimX = x;
        rimY = y;
        place(rim, x, y);
      } else if (!frame) {
        previous = performance.now();
        frame = requestAnimationFrame(follow);
      }
      field.toggleAttribute('data-pressed', Boolean(event.buttons & 1));
    }

    window.addEventListener('pointermove', position, options);
    window.addEventListener('pointerdown', position, options);
    window.addEventListener('pointerup', position, options);
    window.addEventListener('pointercancel', hide, options);
    window.addEventListener('pointerout', e => { if (!e.relatedTarget) hide(); }, options);
    window.addEventListener('blur', hide, options);
    enabled.addEventListener('change', hide, options);
    return () => { listeners.abort(); modalChanges.disconnect(); hide(); trail?.dispose(); };
  }, [intensity]);

  return createPortal(<div ref={layer} className="lucid-logo-cursor" aria-hidden="true">
    <i ref={outline} className="crystal-rim" /><span ref={anchor} className="crystal-core" />
  </div>, document.body);
}
