import { worlds, prepareWorld, worldPoster } from './planetWorlds';
import { createPortal } from 'react-dom';
import { useHudZoomSlot } from './LucidHud';
import { focusAudioPreview } from './experienceSound';
import { AudioOrbitPreview, SecretWave } from './AudioOrbitPreview';
import type { PhotoRegion } from './photoOrbitWorks';
import { NearbyPlanets } from './PlanetNavigation';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpRight, Minus, Play, Plus, RotateCcw, X } from 'lucide-react';
import { useReducedMotion } from 'motion/react';
import { useLanguage, translate } from '../i18n/LanguageProvider';
import { createPhotoOrbit } from './photoOrbitController';
import { photoOrbitTitle } from './photoOrbitWorks';
import { photographyAtlas } from './photoOrbitRegions';
import type { PhotoOrbitArrival } from './photoOrbitArrival';
import '../styles/photography-orbit.css';

const copy = {
  en: { drag: 'Orbit with two fingers · Pinch to zoom · Click a photo to open', touch: 'Swipe to orbit · Pinch to zoom · Tap to open', keys: 'Use the arrows to orbit and plus or minus to zoom. Tab to a collection to unfold it, then tab to a photo and press Enter. Escape gathers the collection.', zoomIn: 'Zoom in', zoomOut: 'Zoom out', reset: 'Reset view', close: 'Close', back: 'Previous photograph', next: 'Next photograph' },
  de: { drag: 'Mit zwei Fingern drehen · Zum Zoomen spreizen · Foto anklicken', touch: 'Wischen zum Drehen · Spreizen zum Zoomen · Antippen zum Öffnen', keys: 'Mit den Pfeiltasten drehen, mit Plus und Minus zoomen. Mit Tab eine Sammlung und ein Foto wählen, mit der Eingabetaste öffnen. Escape schließt die Sammlung.', zoomIn: 'Vergrößern', zoomOut: 'Verkleinern', reset: 'Ansicht zurücksetzen', close: 'Schließen', back: 'Vorheriges Foto', next: 'Nächstes Foto' },
  es: { drag: 'Gira con dos dedos · Sepáralos para acercar · Haz clic en una foto', touch: 'Desliza para girar · Separa dos dedos para acercar · Toca para abrir', keys: 'Gira con las flechas y ajusta el zoom con más o menos. Usa Tab para elegir una colección y una foto. Intro abre la foto y Escape recoge la colección.', zoomIn: 'Acercar', zoomOut: 'Alejar', reset: 'Restablecer vista', close: 'Cerrar', back: 'Foto anterior', next: 'Foto siguiente' },
  ru: { drag: 'Вращайте двумя пальцами · Разведите их для увеличения · Нажмите на фото', touch: 'Смахните для вращения · Разведите пальцы для увеличения · Коснитесь для открытия', keys: 'Вращайте стрелками, меняйте масштаб плюсом и минусом. Выберите коллекцию и снимок клавишей Tab. Enter открывает снимок, Escape сворачивает коллекцию.', zoomIn: 'Приблизить', zoomOut: 'Отдалить', reset: 'Сбросить вид', close: 'Закрыть', back: 'Предыдущее фото', next: 'Следующее фото' },
};
type OrbitMarker = {
  longitude: number; latitude: number; label: string; icon: ReactNode; content: ReactNode;
};

export function PhotographyOrbit({ intensity, arrival, atlas = photographyAtlas, world = 'photography', marker }: {
  intensity: number; arrival?: PhotoOrbitArrival; atlas?: typeof photographyAtlas;
  world?: 'photography' | 'film' | 'audio'; marker?: OrbitMarker;
}) {
  const { language } = useLanguage();
  const { works: photoOrbitWorks, regions: photoRegions } = atlas;
  const text = copy[language];
  const film = world !== 'photography';
  const title = world === 'audio' ? 'Audio' : film ? 'Film' : 'Photography';
  const mediaText = (value: string) => film ? value.replace(/photograph|photo|Foto|foto|фото|снимок/gi, { en: 'film', de: 'Film', es: 'vídeo', ru: 'фильм' }[language]) : value;
  const reduced = useReducedMotion();
  const stage = useRef<HTMLDivElement>(null);
  const planet = useRef<HTMLDivElement>(null);
  const slot = useHudZoomSlot();
  const meter = useRef<HTMLOutputElement>(null);
  const orbit = useRef<ReturnType<typeof createPhotoOrbit> | null>(null);
  const presentedArrival = useRef<PhotoOrbitArrival | undefined>(undefined);
  const viewer = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const [selected, setSelected] = useState<number | 'marker' | null>(null);
  const [activeRegion, setActiveRegion] = useState<PhotoRegion>();
  const work = typeof selected === 'number' ? photoOrbitWorks[selected] : null;
  const openMarker = selected === 'marker' ? marker : undefined;
  const selectedRegion = work && photoRegions.find(region => region.id === work.region);
  const still = !!reduced || intensity <= 0;

  const videoFrame = useRef<HTMLIFrameElement>(null);
  const videoId = work?.videoId;
  // Spotify opens outside the site. Its playback state isn't available here,
  // and an embedded player can send transient pause events while loading.
  // Hold the audio planet's music until the visitor closes the player/card.
  const holdMusic = world === 'audio' && !!(openMarker || videoId);
  useLayoutEffect(() => {
    if (holdMusic) return focusAudioPreview();
  }, [holdMusic]);
  useEffect(() => {
    const frame = videoFrame.current;
    if (holdMusic || !videoId || !frame) return;
    const origin = 'https://www.youtube-nocookie.com';
    let release: (() => void) | undefined = focusAudioPreview();
    function listen() {
      frame?.contentWindow?.postMessage(JSON.stringify({event:'listening', id:'lucid-player', channel:'widget'}), origin);
    }
    function onMessage(event: MessageEvent) {
      if (event.origin !== origin || event.source !== frame?.contentWindow) return;
      let message;
      try { message = JSON.parse(event.data); } catch { return; }
      if (!message) return;
      if (message.event === 'onReady' || message.event === 'initialDelivery') {
        clearInterval(handshake);
        frame?.contentWindow?.postMessage(JSON.stringify({event:'command',func:'addEventListener',args:['onStateChange']}), origin);
      }
      const state = message.event === 'onStateChange' ? message.info : message.info?.playerState;
      if (state === 1 || state === 3) release ??= focusAudioPreview();
      if (state === 0 || state === 2 || message.event === 'onError') { release?.(); release = undefined; }
    }
    const handshake = window.setInterval(listen, 500);
    window.addEventListener('message', onMessage);
    listen();
    return () => { clearInterval(handshake); window.removeEventListener('message', onMessage); release?.(); };
  }, [holdMusic, videoId]);

  useEffect(() => {
    const connection = (navigator as Navigator & {connection?: {saveData?: boolean; effectiveType?: string}}).connection;
    if (connection?.saveData || /2g/.test(connection?.effectiveType || '')) return;
    function warmSystem() {
      const system = worlds.find(item => item.id === 'production')!;
      void prepareWorld(system).catch(() => {});
      for (const id of ['audio','film','photography'] as const) {
        const image = new Image();
        image.fetchPriority = 'low';
        image.src = worldPoster(id);
      }
    }
    if ('requestIdleCallback' in window) {
      const handle = window.requestIdleCallback(warmSystem, {timeout:1800});
      return () => window.cancelIdleCallback(handle);
    }
    const timer = setTimeout(warmSystem, 900);
    return () => clearTimeout(timer);
  }, []);

  useLayoutEffect(() => {
    const entering = arrival !== presentedArrival.current ? arrival : undefined;
    const controller = createPhotoOrbit(stage.current!, planet.current!, meter, still, intensity, entering, atlas, world, world === 'audio' ? setActiveRegion : undefined);
    orbit.current = controller;
    // A discarded StrictMode mount never paints. A later FX change uses the settled orbit.
    const frame = entering && requestAnimationFrame(() => { presentedArrival.current = entering; });
    return () => {
      if (frame !== undefined) cancelAnimationFrame(frame);
      controller.dispose();
      setActiveRegion(undefined);
      orbit.current = null;
    };
  }, [still, intensity, arrival, atlas, world]);

  useLayoutEffect(() => {
    if (selected !== null && viewer.current && !viewer.current.open) viewer.current.showModal();
  }, [selected]);
  function nextPhoto(delta: number) {
    if (!work || typeof selected !== 'number') return;
    const indices = photoOrbitWorks.flatMap((item, index) => item.region === work.region ? [index] : []);
    setSelected(indices[(indices.indexOf(selected) + delta + indices.length) % indices.length]);
  }

  return <section className="photo-orbit" data-world={world} aria-labelledby="photo-orbit-title">
    <h1 id="photo-orbit-title" className="photo-orbit__title" lang="en" translate="no" children={title} />
    <div className="photo-orbit__stage" ref={stage} role="group" tabIndex={0}
      data-still={still ? '' : undefined}
      aria-labelledby="photo-orbit-title" aria-describedby="photo-orbit-keys">
      <svg className="photo-orbit__filter" width="0" height="0" aria-hidden="true" focusable="false">
        <defs>
          <filter id="photo-orbit-motion-blur" x="-20%" y="-20%" width="140%" height="140%" colorInterpolationFilters="sRGB">
            <feGaussianBlur in="SourceGraphic" stdDeviation=".7" result="soft" />
            <feOffset in="soft" data-orbit-tap="1" result="tap" />
            <feComposite in="soft" in2="tap" operator="arithmetic" k2=".5" k3=".5" result="pair" />
            <feOffset in="pair" data-orbit-tap="2" result="trail" />
            <feComposite in="pair" in2="trail" operator="arithmetic" k2=".5" k3=".5" />
          </filter>
        </defs>
      </svg>
      <div className="photo-orbit__planet" ref={planet} style={film ? { backgroundImage: `url(/lucidverse/${world}.webp)` } : undefined} aria-hidden="true">
        <canvas />
        <div className="photo-orbit__lights">
          {photoRegions.map(region => <span key={region.id} data-sector={region.id}
            style={{ backgroundImage: `radial-gradient(closest-side, ${region.light}c4 0%, ${region.light}85 34%, ${region.light}30 66%, ${region.light}00 100%)` }} />)}
        </div>
      </div>
      <NearbyPlanets id={world} intensity={still ? 0 : intensity} />
      {marker && <button type="button" className="photo-orbit__marker" hidden
        data-longitude={marker.longitude} data-latitude={marker.latitude}
        aria-label={marker.label} aria-haspopup="dialog" aria-expanded={!!openMarker}
        onClick={e => {
          trigger.current = e.currentTarget;
          setSelected('marker');
        }}>
        {marker.icon}
      </button>}
      {film && <div className="film-card-lights" aria-hidden="true">{photoOrbitWorks.map((item, index) =>
        <i key={index} data-card-light={index} style={{color: photoRegions.find(r => r.id === item.region)?.light}} />)}</div>}
      <canvas className="photo-orbit__surface" aria-hidden="true" />
      {photoRegions.map(region => <div key={region.id} role="group" aria-labelledby={`photo-label-${region.id}`}>
        <h2 id={`photo-label-${region.id}`} hidden className="photo-orbit__region-heading" data-region={region.id}>
          <button type="button" aria-expanded="false" aria-controls={`photo-series-${region.id}`}
            onClick={() => orbit.current?.focusRegion(region.id)}>
            {region.title[language]}<ArrowUpRight size={14} aria-hidden="true" />
          </button>
        </h2>
        <div id={`photo-series-${region.id}`}>
          {photoOrbitWorks.map((item, index) => item.region === region.id && <button
            key={item.src} type="button" className="photo-orbit__print" data-region={item.region} data-work-index={index}
            hidden tabIndex={-1} aria-label={photoOrbitTitle(item, language)} aria-haspopup="dialog"
            onClick={e => {
              const openVideo = item.videoId && e.currentTarget.hasAttribute('data-open');
              if (!item.offerUrl && !openVideo && !orbit.current?.allowPhotoOpen(item.region, e.detail)) return;
              trigger.current = e.currentTarget;
              setSelected(index);
            }}>
            <span className="photo-orbit__mount">
              <img alt="" draggable="false" decoding="async" width={item.width} height={item.height}
                onLoad={event => event.currentTarget.parentElement?.setAttribute('data-ready', 'loaded')}
                onError={event => event.currentTarget.parentElement?.setAttribute('data-ready', 'fallback')} />
              <span className="photo-orbit__caption" aria-hidden="true">{photoOrbitTitle(item, language)}</span>
            </span>
            {item.videoId && <span className="film-orbit-play" aria-hidden="true"><Play size={16} fill="currentColor" /></span>}
          </button>)}
        </div>
      </div>)}
    </div>

    {world === 'audio' && <AudioOrbitPreview region={activeRegion} viewing={selected !== null} stage={stage} />}


    {slot && createPortal(<>
        <button type="button" onClick={() => orbit.current?.zoomBy(.78)} aria-label={text.zoomOut} title={text.zoomOut}><Minus size={17} /></button>
        <output ref={meter} aria-hidden="true">100%</output>
        <button type="button" onClick={() => orbit.current?.zoomBy(1 / .78)} aria-label={text.zoomIn} title={text.zoomIn}><Plus size={17} /></button>
        <button type="button" className="photo-orbit__reset" onClick={() => orbit.current?.reset()} aria-label={text.reset} title={text.reset}><RotateCcw size={15} /></button>
    </>, slot)}
    <p className="sr-only" id="photo-orbit-keys">{mediaText(text.keys)}</p>
    <dialog ref={viewer} className="photo-orbit__viewer" data-offer={work?.offerUrl || openMarker ? "" : undefined}
      aria-label={work ? photoOrbitTitle(work, language) : openMarker?.label ?? title}
      onClose={() => {
        setSelected(null);
        (trigger.current && !trigger.current.hidden ? trigger.current : stage.current)?.focus({ preventScroll: true });
      }}
      onClick={e => { if (e.target === e.currentTarget) viewer.current?.close(); }}
      onKeyDown={e => {
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          e.preventDefault(); nextPhoto(e.key === 'ArrowLeft' ? -1 : 1);
        }
      }}>
      {(work || openMarker) && <figure>
        <div className="photo-orbit__viewer-bar">
          <button type="button" autoFocus aria-label={text.close} onClick={() => viewer.current?.close()}><X size={20} /></button>
        </div>
        {!work ? openMarker?.content : work.offerUrl ? <div className="audio-secret-offer">
          <SecretWave/>
          <h2>Secret Sound</h2>
          <p>8 Lucid Frequencies + 4 bonus frequencies<br/>WAV / MP3</p>
          <a className="lucid-action" href={work.offerUrl} target="_blank" rel="noopener noreferrer">Unlock Secret Sound <ArrowUpRight size={17}/></a>
        </div> : work.videoId ? <iframe ref={videoFrame} key={work.videoId} style={{width:'min(92vw, 1100px, 128dvh)', aspectRatio:'16 / 9', border:0}} src={`https://www.youtube-nocookie.com/embed/${work.videoId}?enablejsapi=1&origin=${encodeURIComponent(window.location.origin)}&autoplay=1${work.startSeconds ? `&start=${work.startSeconds}` : ''}`} title={photoOrbitTitle(work, language)} referrerPolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowFullScreen /> : <img src={work.src} alt={photoOrbitTitle(work, language)} width={work.width} height={work.height} />}
        {work && !work.offerUrl && <figcaption>
          <span>{selectedRegion && <small className="photo-orbit__viewer-region">{selectedRegion.title[language]}</small>}{photoOrbitTitle(work, language)} {work.videoId && <a className="lucid-action" href={`https://www.youtube.com/watch?v=${work.videoId}`} target="_blank" rel="noreferrer">YouTube ↗</a>}</span>
          <div>
            <button type="button" aria-label={mediaText(text.back)} onClick={() => nextPhoto(-1)}><ArrowLeft size={18}/></button>
            <button type="button" aria-label={mediaText(text.next)} onClick={() => nextPhoto(1)}><ArrowRight size={18}/></button>
          </div>
        </figcaption>}
      </figure>}
    </dialog>
  </section>;
}
