import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { worldPoster } from './planetWorlds';
import { LoadingCursor } from './LoadingCursor';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import { useReducedMotion } from 'motion/react';
import type { PlanetWorld } from './planetRenderer';
import '../styles/planet-flight.css';

type Destination = { id: PlanetWorld; title: string; path: string };
type Passage = { world: Destination; from: string; arriving: boolean; keyboard: boolean; intensity: number; ready: Promise<unknown> };
type Controls = {
  open: (world: Destination, keyboard: boolean, intensity: number, ready: Promise<unknown>) => void;
  dismiss: () => void;
  landed: (path: string, key: string) => void;
};
const Journey = createContext<Controls | null>(null);
export function usePlanetJourney() {
  const journey = useContext(Journey);
  if (!journey) throw new Error('Planet journey requires a provider');
  return journey;
}

function focusDestination() {
  const target = document.querySelector<HTMLElement>('main h1') ?? document.querySelector('main');
  if (!target) return;
  if (!target.hasAttribute('tabindex')) {
    target.tabIndex = -1;
    target.addEventListener('blur', () => target.removeAttribute('tabindex'), { once: true });
  }
  target.focus({ preventScroll: true });
}

// The portal lives outside Suspense so both sides of the route cut share one image.
export function PlanetJourney({ children }: { children: ReactNode }) {
  const location = useLocation();
  const previousKey = useRef(location.key);
  const reduced = useReducedMotion();
  const [passage, setPassage] = useState<Passage | null>(null);
  const dismiss = useCallback(() => setPassage(null), []);
  const open = useCallback((world: Destination, keyboard: boolean, intensity: number, ready: Promise<unknown>) => {
    setPassage({ world, from: location.key, arriving: false, keyboard, intensity, ready });
  }, [location.key]);
  const landed = useCallback((path: string, key: string) => {
    setPassage(p => p && !p.arriving && p.from !== key && p.world.path === path ? { ...p, arriving: true } : p);
  }, []);
  const controls = useMemo(() => ({ open, dismiss, landed }), [open, dismiss, landed]);

  useLayoutEffect(() => {
    const navigated = previousKey.current !== location.key;
    previousKey.current = location.key;
    if (passage && (reduced || (navigated && location.pathname !== passage.world.path))) dismiss();
  }, [location.key, location.pathname, passage, reduced, dismiss]);
  useEffect(() => {
    if (!passage?.arriving) return;
    if (passage.keyboard) focusDestination();
    const timer = window.setTimeout(dismiss, 590);
    return () => window.clearTimeout(timer);
  }, [passage, dismiss]);

  return <Journey.Provider value={controls}>
    {children}
    {passage && createPortal(
      <div className="lv-transfer" data-world={passage.world.id} data-arriving={passage.arriving ? '' : undefined}
        style={{ '--strength': passage.intensity } as CSSProperties} role="status" aria-live="polite">
        <div className="lv-transfer-art" aria-hidden="true">
          <img className="lv-transfer-planet" src={worldPoster(passage.world.id)} alt="" />
        </div>
        {passage.intensity > 0 && <LoadingCursor ready={passage.ready} />}
        <span className="lv-transfer-name">{passage.world.title}</span>
      </div>, document.body)}
  </Journey.Provider>;
}

// This signal is committed together with the lazy destination, even on a slow connection.
export function PlanetLanding() {
  const { pathname, key } = useLocation();
  const { landed } = usePlanetJourney();
  useLayoutEffect(() => landed(pathname, key), [pathname, key, landed]);
  return null;
}
