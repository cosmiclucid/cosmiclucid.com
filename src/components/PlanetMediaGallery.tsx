import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, Expand, MoveHorizontal, Play, X } from 'lucide-react';
import { useLanguage, type Language } from '../i18n/LanguageProvider';
import { useClientEnv } from '../hooks/useClientEnv';
import '../styles/planet-media-gallery.css';

type Title = string | Record<Language, string>;
type Work = { title: Title; src: string; videoId?: string };
type World = 'photo' | 'film';
const localized = (en: string, de: string, es: string, ru: string) => ({ en, de, es, ru });
const text = {
  photo: localized('Photography', 'Fotografie', 'Fotografía', 'Фотография'),
  film: localized('Film', 'Film', 'Cine', 'Кино'),
  drag: localized('Drag or scroll to explore', 'Ziehen oder scrollen zum Entdecken', 'Arrastra o desplázate para explorar', 'Тяните или прокручивайте галерею'),
  previous: localized('Previous work', 'Vorheriges Werk', 'Obra anterior', 'Предыдущая работа'),
  next: localized('Next work', 'Nächstes Werk', 'Obra siguiente', 'Следующая работа'),
  open: localized('View photograph', 'Foto öffnen', 'Ver fotografía', 'Открыть фотографию'),
  play: localized('Play film', 'Film abspielen', 'Reproducir película', 'Смотреть фильм'),
  close: localized('Close', 'Schließen', 'Cerrar', 'Закрыть'),
  collections: localized('Collections', 'Kollektionen', 'Colecciones', 'Коллекции'),
  youtube: localized('Watch on YouTube', 'Auf YouTube ansehen', 'Ver en YouTube', 'Смотреть на YouTube'),
};
const photos: Work[] = [
  { title: localized('The crowd under green light', 'Publikum im grünen Licht', 'El público bajo la luz verde', 'Толпа в зелёном свете'), src: '/Photography/events/A7402767-Enhanced-NR.webp' },
  { title: localized('Red against concrete', 'Rot vor Beton', 'Rojo sobre hormigón', 'Красный на фоне бетона'), src: '/Photography/brands/A7408292.webp' },
  { title: localized('Portrait with a sports car', 'Porträt mit Sportwagen', 'Retrato con un deportivo', 'Портрет со спорткаром'), src: '/Photography/Portraits/A7404918.webp' },
  { title: 'Arthur & Maria', src: '/Photography/weddings/A7406805.webp' },
  { title: 'Elektrisch', src: '/Photography/creative-edits/elektrisch.webp' },
  { title: localized('Portrait in gold', 'Porträt in Gold', 'Retrato en dorado', 'Портрет в золотом свете'), src: '/Photography/Portraits/A7407432.webp' },
  { title: localized('Stage lights', 'Bühnenlicht', 'Luces de escenario', 'Свет сцены'), src: '/Photography/events/A7406793.webp' },
  { title: 'Lia & Joshua', src: '/Photography/weddings/A7406091.webp' },
];
const films: Work[] = [
  ['aSMSqcw3UUE', 'Event Showreel'],
  ['PFDPVj7wT-M', 'KIRIC & LUCID — Breathing Exercise'],
  ['BPqTFAAC2Sc', 'Cosmic Fusion'],
  ['WfrPoyAVnF0', 'Frogging Hell'],
  ['XRyHbwbO6ZI', 'Arthur & Maria'],
  ['W3vKqelgV_M', 'Brand Showreel'],
  ['Uzhbw3YcWcY', 'Mannheims lange Nacht der Clubs'],
  ['0TiAQ2He40w', 'Swedish Bounce'],
].map(([videoId, title]) => ({ videoId, title, src: '/lucidverse/film-stills/' + videoId + '.webp' }));
const workTitle = (work: Work, language: Language) =>
  typeof work.title === 'string' ? work.title : work.title[language];
const featured = 2;

export default function PlanetMediaGallery({ world, intensity = 1 }: { world: World; intensity?: number }) {
  const { language } = useLanguage();
  const { prefersReducedMotion } = useClientEnv();
  const depth = prefersReducedMotion ? 0 : intensity;
  const items = world === 'film' ? films : photos;
  const rail = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [active, setActive] = useState(featured);
  const [opened, setOpened] = useState<number | null>(null);
  const index = useRef(featured);
  const ignoreClick = useRef(false);
  const goTo = useRef<(n: number) => void>(() => {});
  const current = opened === null ? null : items[opened];

  useLayoutEffect(() => {
    const viewport = rail.current;
    if (!viewport) return;
    const cards = Array.from(viewport.querySelectorAll<HTMLButtonElement>('.planet-gallery__tile'));
    let step = 1;
    let frame = 0;
    let gesture: { pointer: number; x: number; start: number; moved: boolean } | null = null;
    const clamp = (n: number) => Math.min(cards.length - 1, Math.max(0, n));
    const paint = () => {
      frame = 0;
      const position = clamp(viewport.scrollLeft / step);
      const nearest = Math.round(position);
      if (index.current !== nearest) {
        index.current = nearest;
        setActive(nearest);
      }
      cards.forEach((card, i) => {
        const d = i - position;
        const distance = Math.min(3, Math.abs(d));
        const lean = Math.max(-1.5, Math.min(1.5, d));
        const y = Math.sin(i * 2.3) * Math.min(distance, 1) * (world === 'film' ? 23 : 31);
        card.style.transform = `translate(-50%, -50%) perspective(1000px) translateY(${y * depth}px) translateZ(${-distance * 168 * depth}px) rotateY(${-lean * (world === 'film' ? 17 : 23) * depth}deg) rotateZ(${lean * 1.6 * depth}deg)`;
        card.style.opacity = String(1 - distance * .16 * depth);
        card.parentElement!.style.zIndex = String(10 - Math.round(distance * 2));
      });
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(paint); };
    const move = (n: number) => {
      viewport.scrollTo({ left: clamp(n) * step, behavior: depth ? 'smooth' : 'instant' });
    };
    goTo.current = move;
    const resize = () => {
      step = cards[0].parentElement!.getBoundingClientRect().width || 1;
      viewport.scrollTo({ left: index.current * step, behavior: 'instant' });
      paint();
    };
    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey || !event.cancelable) return;
      const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
      if (!delta || (delta < 0 && viewport.scrollLeft <= 1) ||
          (delta > 0 && viewport.scrollLeft >= (cards.length - 1) * step - 1)) return;
      event.preventDefault();
      const unit = event.deltaMode === 1 ? 17 : event.deltaMode === 2 ? step : 1;
      viewport.scrollLeft += delta * unit;
    };
    const onDown = (event: PointerEvent) => {
      ignoreClick.current = false;
      if (event.button !== 0 || !event.isPrimary || event.pointerType === 'touch') return;
      gesture = { pointer: event.pointerId, x: event.clientX, start: viewport.scrollLeft, moved: false };
    };
    const onMove = (event: PointerEvent) => {
      if (!gesture || event.pointerId !== gesture.pointer) return;
      const dx = event.clientX - gesture.x;
      if (!gesture.moved && Math.abs(dx) < 6) return;
      if (!gesture.moved) {
        viewport.setPointerCapture(event.pointerId);
        viewport.dataset.dragging = 'true';
        gesture.moved = true;
      }
      event.preventDefault();
      viewport.scrollLeft = gesture.start - dx * 1.18;
    };
    const finish = (event: PointerEvent) => {
      if (!gesture || gesture.pointer !== event.pointerId) return;
      const { moved, pointer } = gesture;
      gesture = null;
      if (viewport.hasPointerCapture(pointer)) viewport.releasePointerCapture(pointer);
      delete viewport.dataset.dragging;
      if (moved) {
        ignoreClick.current = true;
        move(Math.round(viewport.scrollLeft / step));
      }
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(viewport);
    viewport.addEventListener('scroll', onScroll, { passive: true });
    viewport.addEventListener('wheel', onWheel, { passive: false });
    viewport.addEventListener('pointerdown', onDown);
    viewport.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      viewport.removeEventListener('scroll', onScroll);
      viewport.removeEventListener('wheel', onWheel);
      viewport.removeEventListener('pointerdown', onDown);
      viewport.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
    };
  }, [depth, world]);

  useEffect(() => {
    const modal = dialog.current;
    if (opened !== null && modal && !modal.open) modal.showModal();
  }, [opened]);

  const open = (i: number) => {
    goTo.current(i);
    setOpened(i);
  };
  return (
    <section className={`planet-gallery planet-gallery--${world}`} aria-labelledby="planet-gallery-title">
      <div className="planet-gallery__top">
        <h1 id="planet-gallery-title">{text[world][language]}</h1>
        <span className="planet-gallery__hint"><MoveHorizontal size={19} aria-hidden="true" />{text.drag[language]}</span>
      </div>
      <div ref={rail} className="planet-gallery__rail" role="group" aria-labelledby="planet-gallery-title"
        onKeyDown={(event) => {
          if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight' && event.key !== 'Home' && event.key !== 'End') return;
          event.preventDefault();
          const i = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 :
            Math.min(items.length - 1, Math.max(0, index.current + (event.key === 'ArrowLeft' ? -1 : 1)));
          goTo.current(i);
          rail.current?.querySelectorAll<HTMLButtonElement>('.planet-gallery__tile')[i]?.focus({ preventScroll: true });
        }}
        onClickCapture={event => {
          if (event.detail && ignoreClick.current) { event.preventDefault(); event.stopPropagation(); ignoreClick.current = false; }
        }}>
        {items.map((item, i) => (
          <div className="planet-gallery__slot" key={item.src}>
            <button type="button" className="planet-gallery__tile" data-current={i === active}
              aria-label={`${text[item.videoId ? 'play' : 'open'][language]} · ${workTitle(item, language)}`}
              tabIndex={i === active ? 0 : -1} onClick={() => open(i)}>
              <img src={item.src} alt={workTitle(item, language)} draggable="false" decoding="async" loading={Math.abs(i - featured) <= 2 ? 'eager' : 'lazy'} />
              <span className="planet-gallery__mark">{item.videoId ? <Play size={16} fill="currentColor" /> : <Expand size={16} />}</span>
            </button>
          </div>
        ))}
      </div>
      <div className="planet-gallery__bottom">
        <div className="planet-gallery__caption" aria-live="polite">
          <span className="planet-gallery__counter">{String(active + 1).padStart(2, '0')} / {String(items.length).padStart(2, '0')}</span>
          <span>{workTitle(items[active], language)}</span>
        </div>
        <div className="planet-gallery__nav">
          <button type="button" disabled={active === 0} aria-label={text.previous[language]} onClick={() => goTo.current(index.current - 1)}><ArrowLeft size={18} /></button>
          <button type="button" disabled={active === items.length - 1} aria-label={text.next[language]} onClick={() => goTo.current(index.current + 1)}><ArrowRight size={18} /></button>
        </div>
      </div>
      <a className="planet-gallery__collections lucid-action" href="#planet-collections">{text.collections[language]} <ArrowDown size={14} /></a>

      <dialog className="planet-gallery__dialog" ref={dialog} onClose={() => {
        setOpened(null);
        rail.current?.querySelectorAll<HTMLButtonElement>('.planet-gallery__tile')[index.current]?.focus({ preventScroll:true });
      }} aria-label={current ? workTitle(current, language) : text[world][language]}
        onClick={event => { if (event.target === dialog.current) dialog.current.close(); }}>
        {current && <div className="planet-gallery__viewer">
          <div className="planet-gallery__viewer-head"><strong>{workTitle(current, language)}</strong>
            <button type="button" autoFocus aria-label={text.close[language]} onClick={() => dialog.current?.close()}><X size={21}/></button>
          </div>
          {current.videoId ? <>
            <iframe src={`https://www.youtube-nocookie.com/embed/${current.videoId}?autoplay=1`} title={workTitle(current, language)}
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen />
            <a className="lucid-action" href={`https://www.youtube.com/watch?v=${current.videoId}`} target="_blank" rel="noopener noreferrer">{text.youtube[language]} ↗</a>
          </> : <img src={current.src} alt={workTitle(current, language)} />}
        </div>}
      </dialog>
    </section>
  );
}
