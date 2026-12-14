import { useLayoutEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { LanguageProvider } from './i18n/LanguageProvider';
import { Guide } from './guide/Guide';
import { fitnessOrigin } from './guide/client';
import { LucidPilot } from './components/LucidPilot';
import './fitnessGuide.css';

// This document is served by louislucid.com so the rig, visitor session, voice
// and future API use the same origin as the main site. No chat data is relayed.
const query = new URLSearchParams(location.search);
const arrival = query.has('arrive');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

function FitnessGuide() {
  const host = useRef<HTMLDivElement>(null);
  const [still, setStill] = useState(reduced.matches || query.has('still'));
  useLayoutEffect(() => {
    const node = host.current!;
    const anchor = node.querySelector('button')!;
    const actor = node.querySelector('louis-float')!;
    let frame = 0;
    function report() {
      frame = 0;
      const r = node.getBoundingClientRect();
      // Leave space for the aura, but keep the rest of the site clickable.
      parent.postMessage({
        type: 'lucid:bounds', open: anchor.getAttribute('aria-expanded') === 'true',
        insets: [r.top - 10, innerWidth - r.right - 8, innerHeight - r.bottom - 8, r.left - 8],
      }, fitnessOrigin);
    }
    function schedule() { if (!frame) frame = requestAnimationFrame(report); }
    function reset() {
      node.style.removeProperty('translate');
      schedule();
    }
    function receive(event: MessageEvent) {
      if (event.source !== parent || event.origin !== fitnessOrigin) return;
      const data = event.data;
      if (data?.type === 'lucid:motion') setStill(reduced.matches || !data.enabled);
      if (data?.type === 'lucid:pointer' && Number.isFinite(data.x) && Number.isFinite(data.y)) {
        window.dispatchEvent(new PointerEvent('pointermove', {clientX:data.x,clientY:data.y,pointerType:'mouse'}));
      }
    }
    const observer = new MutationObserver(schedule);
    observer.observe(node, {attributes:true,attributeFilter:['style']});
    observer.observe(anchor, {attributes:true,attributeFilter:['aria-expanded']});
    const size = new ResizeObserver(schedule);
    size.observe(node);
    window.addEventListener('resize', reset);
    window.addEventListener('message', receive);
    window.addEventListener('pageshow', schedule);
    // Keep an uninterrupted arrival even when GPU initialization takes a moment.
    const materialize = () => node.setAttribute('data-landed','');
    actor.addEventListener('louis-ready',materialize);
    actor.addEventListener('louis-error',materialize);
    const timer = setTimeout(materialize, 5500);
    report();
    void import('./character/louis-float.js').catch(materialize);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      size.disconnect();
      observer.disconnect();
      window.removeEventListener('resize', reset);
      window.removeEventListener('message', receive);
      window.removeEventListener('pageshow', schedule);
      actor.removeEventListener('louis-ready',materialize);
      actor.removeEventListener('louis-error',materialize);
    };
  }, []);
  return <div ref={host} className="fitness-pilot" data-portal={arrival && !still || undefined}>
    <Guide className="fitness-trigger">
      {open => <LucidPilot still={still} arriving={arrival && !still} cursorLocked={open} />}
    </Guide>
  </div>;
}

createRoot(document.getElementById('root')!).render(
  <BrowserRouter><LanguageProvider><FitnessGuide/></LanguageProvider></BrowserRouter>
);
