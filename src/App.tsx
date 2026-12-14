import { liveRoomEnabled } from './hooks/watchPresence';
import { useCardHover } from './components/useCardHover';
import { useActionLight } from './components/useActionLight';
import { CardGlass } from "./components/CardGlass";
import { LogoCursor } from './components/LogoCursor';
import { LouisCompanion } from './components/LouisCompanion';
import { Suspense, lazy, useEffect } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { PlanetJourney, PlanetLanding } from './components/PlanetLanding';
import { selectSiteTheme } from './components/experienceSound';
import { HudProvider } from './components/LucidHud';
import { Header } from './components/Header';
import { Footer } from './components/Footer';
import { CookieBanner } from './components/ui/CookieBanner';
import { useFxPreference } from './hooks/useFxPreference';
import pageMeta from './seo/pages.json';
import { useLanguage, translate } from './i18n/LanguageProvider';

const Home = lazy(() => import('./pages/Home'));
const Websites = lazy(() => import('./pages/Websites'));
const Production = lazy(() => import('./pages/Production'));
const MeetLouis = lazy(() => import('./pages/MeetLouis'));
const About = lazy(() => import('./pages/About'));
const Faq = lazy(() => import("./pages/Faq"));
const Contact = lazy(() => import('./pages/Contact'));
const Datenschutz = lazy(() => import('./pages/Datenschutz'));
const Film = lazy(() => import('./pages/Film'));
const Photography = lazy(() => import('./pages/Photography'));
const Audio = lazy(() => import('./pages/Audio'));
const Marketing = lazy(() => import('./pages/Marketing'));
const Impressum = lazy(() => import('./pages/Impressum'));
const YourContent = lazy(() => import('./pages/YourContent'));

const CosmicBackground = lazy(async () => ({
  default: (await import('./components/CosmicBackground')).CosmicBackground,
}));

export default function App() {
  const { preference, setPreference, intensity, setIntensity, automatic, setAutomatic } = useFxPreference();
  const fxEnabled = preference === 'on';
  const effects = fxEnabled ? intensity / 100 : 0;
  const location = useLocation();
  const route = location.pathname.replace(/\/$/, '') || '/';
  const immersiveTour = route === '/websites' || route === '/portfolio/marketing';
  const planetView = ['/', '/production', '/portfolio', '/portfolio/film', '/portfolio/audio', '/portfolio/photography'].includes(route);
  const { language } = useLanguage();
  useEffect(() => selectSiteTheme(location.pathname), [location.pathname]);


  useEffect(() => {
    const pathname = location.pathname.replace(/\/$/, '') || '/';
    const meta = pageMeta[pathname as keyof typeof pageMeta] ?? pageMeta['/'];
    document.title = translate(meta.title, language);
    document.querySelector('meta[name="description"]')?.setAttribute('content', translate(meta.description, language));
    let canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.rel = 'canonical';
      document.head.appendChild(canonical);
    }
    canonical.href = `https://louislucid.com${pathname}`;
  }, [location.pathname, language]);

  useActionLight();
  useCardHover(effects);
  return (
    <PlanetJourney>
      <CardGlass />
      <LogoCursor intensity={effects} />
      <div className={planetView ? "planet-viewport" : "relative min-h-screen overflow-x-hidden"} style={{ isolation: 'isolate' }}>
        <Suspense fallback={null}>
          {route !== '/' && !immersiveTour && <CosmicBackground pointerLight={effects} />}
        </Suspense>

        {/* Main content */}
        <Header
          fxPreference={preference}
          onFxPreferenceChange={setPreference}
          intensity={intensity}
          onIntensityChange={setIntensity}
          automatic={automatic}
          onAutomaticChange={setAutomatic}
        />
        <HudProvider>
        <main>
          <Suspense fallback={null}>
            <Routes>
              <Route path="/" element={<Home intensity={effects} />} />
              <Route path="/amnesia" element={
                <iframe title="Amnesia interactive anime" src="/amnesia-art/index.html" style={{ display: "block", width: "100%", height: "100svh", border: 0 }} />
              } />
              <Route path="/home" element={<Navigate to="/" replace />} />
              <Route path="/portfolio" element={<Navigate to="/production" replace />} />
              <Route path="/portfolio/film" element={<Film intensity={effects} />} />
              <Route path="/portfolio/photography" element={<Photography intensity={effects} />} />
              <Route path="/portfolio/audio" element={<Audio intensity={effects} />} />
              <Route path="/portfolio/marketing" element={<Marketing intensity={effects} />} />
              <Route path="/websites" element={<Websites intensity={effects} />} />
              <Route path="/branding" element={<Navigate to="/" replace />} />
              <Route path="/production" element={<Production intensity={effects} />} />
              <Route path="/mentoring" element={<Navigate to="/websites" replace />} />
              <Route path="/coaching" element={<Navigate to="/websites" replace />} />
              <Route path="/academy" element={<Navigate to="/websites" replace />} />
              <Route path="/about" element={<MeetLouis intensity={effects} />} />
              <Route path="/about/live" element={
                location.hash==='#waitingroom' || location.hash==='#host' || new URLSearchParams(location.hash.slice(1)).has('invite') ?
                <iframe title="Talk Live with Louis" allow="camera; microphone; fullscreen" allowFullScreen
                  className="live-room-frame"
                  src={!liveRoomEnabled ? '/live-room/?preview=1#lobby' : '/live-room/' + (location.hash==='#waitingroom' ? '#lobby' : location.hash)} />
                : <MeetLouis intensity={effects} livePage />
              } />
              <Route path="/about/faq" element={<Faq />} />
              <Route path="/about/story" element={<About />} />
              <Route path="/contact" element={<Contact intensity={effects} />} />
              <Route path="/impressum" element={<Navigate to="/imprint" replace />} />
              <Route path="/datenschutz" element={<Navigate to="/privacy-policy" replace />} />
              <Route path="/imprint" element={<Impressum />} />
              <Route path="/privacy-policy" element={<Datenschutz />} />
              <Route path="/your-content" element={<YourContent />} />
            </Routes>
            <PlanetLanding />
          </Suspense>
        </main>
        {location.pathname !== '/' && <LouisCompanion still={effects === 0} />}
        </HudProvider>
        {!planetView && !immersiveTour && <Footer />}
        <CookieBanner />
      </div>
    </PlanetJourney>
  );
}
