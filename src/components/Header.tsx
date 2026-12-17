import { useContactAction } from './contactActions';
import { useRef, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { motion } from 'motion/react';
import { PlanetNavigation } from './PlanetNavigation';
import { worlds, worldPoster } from './planetWorlds';
import './Header.css';
import { WebsiteSettings } from './WebsiteSettings';
import type { FxPreference } from '../hooks/useFxPreference';

type HeaderProps = {
  fxPreference: FxPreference;
  onFxPreferenceChange: (preference: FxPreference) => void;
  intensity: number;
  onIntensityChange: (intensity: number) => void;
};

export function Header({
  fxPreference,
  onFxPreferenceChange,
  intensity,
  onIntensityChange,
}: HeaderProps) {
  const header = useRef<HTMLElement>(null);
  const { pathname } = useLocation();
  const action = useContactAction();
  const currentWorld = worlds.find(world => world.path === pathname.replace(/\/$/, ''));
  const hasPlanetNavigation = !!currentWorld;
  useEffect(() => {
    // The full-size transfer posters are only used by interplanetary links.
    if (!hasPlanetNavigation) return;
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    if (connection?.saveData || connection?.effectiveType?.includes('2g')) return;
    const timer = window.setTimeout(() => {
      for (const world of worlds) {
        const image = new Image();
        image.fetchPriority = 'low';
        image.src = worldPoster(world.id);
      }
    }, 750);
    return () => clearTimeout(timer);
  }, [hasPlanetNavigation]);
  useEffect(() => {
    const node = header.current!;
    let fade = -1;
    const handleScroll = () => {
      const progress = Math.min(1, Math.max(0, window.scrollY / 180));
      if (progress === fade) return;
      fade = progress;
      node.style.setProperty('--header-shade', String(fade));
    };
    handleScroll(); // initialize on mount
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  return (
    <motion.header
      initial={{ y: -100 }}
      animate={{ y: 0 }}
      transition={{ duration: 0.6 }}
      className="site-header fixed top-0 left-0 right-0 z-50 transition-all duration-300"
      ref={header}
    >
      <div className="site-header__inner max-w-[1440px] mx-auto px-20 h-20 flex items-center justify-between">
        <Link to="/#services" className="site-logo" aria-label="LUCIDVERSE overview" onClick={event => {
          if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
          window.scrollTo({ top: 0, behavior: 'instant' });
        }}>
          <svg width="0" height="0" aria-hidden="true" style={{position:'absolute'}}>
            <defs>
              <filter id="lucid-mark-alpha">
                <feComponentTransfer>
                  <feFuncA type="gamma" amplitude="1" exponent="3" offset="0" />
                </feComponentTransfer>
              </filter>
            </defs>
          </svg>
          <span aria-hidden="true" className="site-logo-mark" data-swing={fxPreference === 'on' && intensity > 0} />
        </Link>

        {pathname !== '/' && <PlanetNavigation key={pathname} id={currentWorld?.id} focusId={(pathname.startsWith('/contact') || pathname.startsWith('/about/'))?'about':currentWorld?.id} animate={fxPreference === 'on' && intensity > 0} />}
        <div className="header-tools">
          <Link className="header-contact" to={action.to} aria-label={action.contact}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
              <rect x="2" y="5" width="20" height="14" rx="3"/><path d="m3 7 9 6 9-6"/>
            </svg><span>{action.contact}</span>
          </Link>
          <WebsiteSettings fxPreference={fxPreference} onFxPreferenceChange={onFxPreferenceChange}
            intensity={intensity} onIntensityChange={onIntensityChange}
            />
        </div>
      </div>
    </motion.header>
  );
}
