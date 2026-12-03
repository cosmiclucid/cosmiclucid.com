import { Suspense, lazy, useEffect } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { Header } from './components/Header';
import { Footer } from './components/Footer';
import { CookieBanner } from './components/ui/CookieBanner';
import { useFxPreference } from './hooks/useFxPreference';
import pageMeta from './seo/pages.json';
import { useLanguage, translate } from './i18n/LanguageProvider';

const Home = lazy(() => import('./pages/Home'));
const Portfolio = lazy(() => import('./pages/Portfolio'));
const Websites = lazy(() => import('./pages/Websites'));
const Production = lazy(() => import('./pages/Production'));
const About = lazy(() => import('./pages/About'));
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

const SmokeyCursorFullScreen = lazy(() => import('./components/lightswind/smokey-cursor-full'));

const SMOKE_BACKGROUND = { r: 0.02, g: 0.03, b: 0.08 };

export default function App() {
  const { preference, setPreference, intensity, setIntensity } = useFxPreference();
  const fxEnabled = preference === 'on';
  const location = useLocation();
  const { language } = useLanguage();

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

  return (
    <>
      <div className="relative z-0 min-h-screen overflow-x-hidden">
        {/* Background: full = animated, lite = static */}
        {fxEnabled ? (
          <Suspense fallback={null}>
            <CosmicBackground intensity={intensity} />
          </Suspense>
        ) : (
          <div
            aria-hidden
            className="pointer-events-none fixed inset-0 -z-[10]"
            style={{
              background:
                'radial-gradient(circle at 20% 20%, rgba(90,0,255,0.22), transparent 55%), radial-gradient(circle at 80% 30%, rgba(56,189,248,0.16), transparent 52%), radial-gradient(circle at 50% 85%, rgba(17,24,39,0.9), rgba(2,6,23,1))',
            }}
          />
        )}
        
        {/* smokey cursor animation */}
        {fxEnabled && (
          <Suspense fallback={null}>
            <SmokeyCursorFullScreen
              className="-z-[5]"
              simulationResolution={96}
              dyeResolution={768}
              captureResolution={512}
              densityDissipation={2.4}
              velocityDissipation={1.9}
              pressure={0.12}
              pressureIterations={18}
              curl={12}
              splatRadius={0.2}
              splatForce={4200}
              colorUpdateSpeed={2.6}
              enableShading
              backgroundColor={SMOKE_BACKGROUND}
              transparent
              autoColors
              intensity={Math.max(0.1, intensity / 100)}
            />
          </Suspense>
        )}

        {/* Main content */}
        <Header
          fxPreference={preference}
          onFxPreferenceChange={setPreference}
          intensity={intensity}
          onIntensityChange={setIntensity}
        />
        <main>
          <Suspense fallback={null}>
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/home" element={<Navigate to="/" replace />} />
              <Route path="/portfolio" element={<Portfolio />} />
              <Route path="/portfolio/film" element={<Film />} />
              <Route path="/portfolio/photography" element={<Photography />} />
              <Route path="/portfolio/audio" element={<Audio />} />
              <Route path="/portfolio/marketing" element={<Marketing />} />
              <Route path="/websites" element={<Websites />} />
              <Route path="/branding" element={<Navigate to="/" replace />} />
              <Route path="/production" element={<Production />} />
              <Route path="/mentoring" element={<Navigate to="/websites" replace />} />
              <Route path="/coaching" element={<Navigate to="/websites" replace />} />
              <Route path="/academy" element={<Navigate to="/websites" replace />} />
              <Route path="/about" element={<About />} />
              <Route path="/contact" element={<Contact />} />
              <Route path="/impressum" element={<Impressum />} />
              <Route path="/datenschutz" element={<Datenschutz />} />
              <Route path="/your-content" element={<YourContent />} />
            </Routes>
          </Suspense>
        </main>
        <Footer />
        <CookieBanner />
      </div>
    </>
  );
}
