import { useLocation } from 'react-router-dom';
import { createPortal } from 'react-dom';
import { isMusicPlaying, playAccent, playPanelClose } from './experienceSound';
import { createContext, useContext, useCallback, useSyncExternalStore, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { LucidDial } from './LucidDial';
import { callMusic, setSoundPreferences, useSoundPreferences } from './experienceSound';
import { translate, useLanguage } from '../i18n/LanguageProvider';
import './LucidHud.css';

const ZoomSlot = createContext<HTMLDivElement | null>(null);
export const useHudZoomSlot = () => useContext(ZoomSlot);

const ModelZoom = createContext({size:200, adjust:(_delta:number)=>{}});
export const useModelZoom = () => useContext(ModelZoom);

function subscribePlayback(listener: () => void) {
  window.addEventListener('lucid-music-state', listener);
  return () => window.removeEventListener('lucid-music-state', listener);
}

export function HudProvider({ children }: { children: ReactNode }) {
  const [slot, setSlot] = useState<HTMLDivElement | null>(null);
  const {pathname,hash}=useLocation();
  const overview = pathname === '/';
  useLayoutEffect(()=>{
    if(pathname.replace(/\/$/,'')!=='/about/live')return;
    function receive(event:MessageEvent){
      const frame=document.querySelector<HTMLIFrameElement>('.live-room-frame');
      if(frame && event.origin===location.origin && event.source===frame.contentWindow &&
        event.data?.type==='lucid-call' && typeof event.data.active==='boolean')callMusic(event.data.active);
    }
    window.addEventListener('message',receive);
    return ()=>{window.removeEventListener('message',receive);callMusic(false)};
  },[pathname,hash]);
  const scope = overview ? 'overview' : 'pages';
  const [sizes,setSizes] = useState(() => {
    function read(key:string, fallback:number) {
      try {
        const value = Number(localStorage.getItem('lucid-model-size-'+key));
        return value > 0 && value <= 400 ? Math.max(100,value) : fallback;
      } catch { return fallback; }
    }
    return {overview:read('overview',200), pages:read('pages',100)};
  });
  useLayoutEffect(()=>{
    function spawn(){setSizes(previous=>({...previous,overview:200}));}
    window.addEventListener('lucid-enter',spawn);
    window.addEventListener('lucid-pilot-spawn',spawn);
    return ()=>{
      window.removeEventListener('lucid-enter',spawn);
      window.removeEventListener('lucid-pilot-spawn',spawn);
    };
  },[]);
  const size = sizes[scope];
  const displayed = useRef(size);
  const lastScope = useRef(scope);
  const lastFrame = useRef(performance.now());
  const adjust = useCallback((delta:number) => {
    setSizes(previous=>({...previous,[scope]:Math.min(400,Math.max(100,previous[scope]+delta))}));
  },[scope]);
  useLayoutEffect(()=>{
    try { localStorage.setItem('lucid-model-size-'+scope,String(size)); } catch {}
  },[scope,size]);
  useLayoutEffect(() => {
    const root = document.documentElement.style;
    if (lastScope.current !== scope || matchMedia('(prefers-reduced-motion: reduce)').matches)
      displayed.current = size;
    lastScope.current = scope;
    let frame = 0;
    function glide(now:number) {
      const dt = Math.min(64,now-lastFrame.current);
      lastFrame.current = now;
      displayed.current += (size-displayed.current)*(1-Math.exp(-dt/155));
      if (Math.abs(size-displayed.current)<.1) displayed.current=size;
      if (overview) root.setProperty('--overview-depth',String((displayed.current-100)/300));
      root.setProperty('--lucid-body-scale', String(Math.min(2,displayed.current/100)));
      root.setProperty('--lucid-portrait-scale', String(Math.max(1,displayed.current/200)));
      if (displayed.current!==size) frame=requestAnimationFrame(glide);
    }
    glide(performance.now());
    return ()=>cancelAnimationFrame(frame);
  },[scope,size]);
  const sound = useSoundPreferences();
  const playing = useSyncExternalStore(subscribePlayback, isMusicPlaying);
  const { language } = useLanguage();
  return <ZoomSlot.Provider value={slot}>
    <ModelZoom.Provider value={{size,adjust}}>{children}</ModelZoom.Provider>
    {createPortal(<details onToggle={event => { if (event.currentTarget.open) playAccent('panel'); else playPanelClose(); }} className="lucid-hud" onKeyDown={event => {
      if (event.key === 'Escape') {
        event.currentTarget.open = false;
        event.currentTarget.querySelector('summary')?.focus();
      }
    }}>
      <summary aria-label="Lucid HUD" title="Lucid HUD"><span className="hud-wave" aria-hidden="true" data-playing={sound.enabled && sound.volume > 0 && playing}>
        {[3,6,9,5,11,7,4].map((height,index)=><i key={index} style={{height,animationDelay:index*-.127+'s'}} />)}
      </span><LucidDial /></summary>
      <section className="lucid-hud__panel" aria-label="Lucid HUD">
        <div className="lucid-hud__row">
          <div className="lucid-hud__zoom" ref={setSlot} />
          <button type="button" aria-label={translate('Sound', language)} aria-pressed={sound.enabled}
            onClick={() => setSoundPreferences({ enabled: !sound.enabled })}>
            {sound.enabled ? <Volume2 size={18}/> : <VolumeX size={18}/>}
          </button>
        </div>
        <label>
          <span>LUCID</span><output>{Math.round(size)}%</output>
          <input type="range" min="100" max="400" step="1" value={size}
            aria-label={translate('LUCID size', language)} aria-valuetext={Math.round(size)+'%'}
            style={{ '--level': (size-100)/300*100+'%' } as CSSProperties}
            onChange={event=>adjust(Number(event.target.value)-size)}/>
        </label>
        {(['volume', 'sfxVolume'] as const).map(channel =>
          <label key={channel}>
            <span>{channel === 'volume' ? translate('Music', language) : 'SFX'}</span>
            <output>{sound[channel]}%</output>
            <input type="range" min="0" max="100" value={sound[channel]}
              aria-label={channel === 'volume' ? translate('Music', language) : 'SFX'}
              aria-valuetext={sound[channel] + '%'}
              style={{ '--level': sound[channel] + '%' } as CSSProperties}
              onChange={event => setSoundPreferences({ [channel]: Number(event.target.value), enabled: true })}/>
          </label>)}
      </section>
    </details>, document.body)}
  </ZoomSlot.Provider>;
}
