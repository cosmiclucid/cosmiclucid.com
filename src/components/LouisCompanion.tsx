import { useContactAction } from './contactActions';
import { Guide } from '../guide/Guide';
import { useEffect, useRef, useState } from 'react';
import { useLanguage } from '../i18n/LanguageProvider';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { LucidPilot } from './LucidPilot';

import './LouisCompanion.css';

const hints = {
  gallery: ['Drag to orbit. Select a collection to open it.', 'Zieh zum Drehen. Wähle eine Sammlung zum Öffnen.', 'Arrastra para girar. Selecciona una colección.', 'Потяни, чтобы повернуть планету. Выбери коллекцию.'],
  system: ['Choose a planet to fly there.', 'Wähle einen Planeten, um dorthin zu fliegen.', 'Elige un planeta para volar hacia él.', 'Выбери планету для перелёта.'],
  marketing: ['Scroll to follow the golden planet underwater.', 'Scrolle, um der goldenen Kugel unter Wasser zu folgen.', 'Desplázate para seguir al planeta dorado bajo el agua.', 'Прокручивай страницу вслед за золотой планетой.'],
  default: ['Use the gear at the bottom to adjust music and effects.', 'Am Zahnrad unten stellst du Musik und Effekte ein.', 'Usa el engranaje de abajo para ajustar música y efectos.', 'Настрой музыку и эффекты с помощью шестерёнки.'],
};
const webHints:Record<string,string[]> = {
  Orbit:['Pick a planet or scroll to fly.','Wähle einen Planeten oder scrolle.','Elige un planeta o desplázate.','Выбери планету или прокрути вниз.'],
  Visual:['Scroll to fly with me.','Scrolle und flieg mit mir.','Desplázate para volar conmigo.','Прокручивай страницу и лети со мной.'],
  Performance:['Try the mobile preview.','Probier die mobile Vorschau aus.','Prueba la vista móvil.','Попробуй мобильный вид.'],
  Why:['Here’s how I connect design and film.','Hier treffen mein Webdesign und meine Filmarbeit zusammen.','Así combino diseño y cine.','Здесь я соединяю дизайн и кино.'],
  Services:['Open a service to see what’s included.','Öffne eine Leistung für die Details.','Abre un servicio para ver los detalles.','Открой услугу, чтобы узнать подробности.'],
  Works:['Open a project to explore it.','Öffne ein Projekt und erkunde es.','Abre un proyecto y explóralo.','Открой проект и изучи его.'],
  Partners:['Swipe the globe to see the partners.','Wische über den Globus, um die Partner zu sehen.','Elige un nombre para leer su opinión.','Нажми на имя, чтобы прочитать отзыв.'],
};
export function LouisCompanion({still}:{still:boolean}) {
  const action=useContactAction();
  const {pathname,state,hash}=useLocation();
  const onIsland=pathname==='/about'||(pathname==='/about/live' && (!hash||hash==='#lobby'));

  const navigate=useNavigate();
  const energy=action.show && !onIsland;
  useEffect(()=>{
    if(!energy)return;
    const build=()=>{
      if(document.querySelector('.louis-companion louis-float[data-button-ready]:not([data-departing])'))navigate(action.to);
    };
    window.addEventListener('lucid:build-website',build);
    return ()=>window.removeEventListener('lucid:build-website',build);
  },[energy,navigate,action.to]);
  const [visible,setVisible]=useState(false);
  const companion=useRef<HTMLElement>(null);
  const {language}=useLanguage();
  const [surprise,setSurprise]=useState('');
  const [discovered,setDiscovered]=useState(false);
  useEffect(()=>{
    const host=companion.current!;
    let timer=0, flips=0;
    setSurprise('');
    function reactToTrick(message:string){
      clearTimeout(timer);
      setSurprise(message);
      timer=window.setTimeout(()=>setSurprise(''),2700);
    }
    function landed(){
      setDiscovered(true);
      setVisible(false);
      flips++;
      if(flips===1)reactToTrick(language==='de'?'Landung geglückt. ✦':'Stuck the landing. ✦');
      if(flips===3)reactToTrick(language==='de'?'Drei Saltos! Wo ist jetzt oben?':'Three flips! Which way is up?');
    }
    function dropped(){
      if(!host.hasAttribute('data-placed'))return;
      const box=host.getBoundingClientRect();
      if(box.top<innerHeight*.15 && box.left<innerWidth*.2)
        reactToTrick(language==='de'?'Hier oben wohnt mein Logo.':'Hey, this is where my logo lives.');
    }
    host.addEventListener('lucid-landed',landed);
    host.addEventListener('pointerup',dropped);
    return ()=>{
      clearTimeout(timer);
      host.removeEventListener('lucid-landed',landed);
      host.removeEventListener('pointerup',dropped);
    };
  },[pathname,language]);
  const [webStation,setWebStation]=useState(document.body.dataset.webStation || 'Visual');
  useEffect(()=>{
    if(pathname!=='/websites')return;
    const sync=()=>setWebStation(document.body.dataset.webStation || 'Visual');
    sync();window.addEventListener('lucid-web-station',sync);
    return ()=>window.removeEventListener('lucid-web-station',sync);
  },[pathname]);
  useEffect(()=>{
    setVisible(false);
    if(onIsland)return;
    const marketing=pathname==='/portfolio/marketing';
    const start=setTimeout(()=>{
      if(!marketing || window.scrollY<innerHeight*.1)setVisible(true);
    },pathname==='/websites'?1000:pathname==='/contact'?2400:5500);
    const hideHint=()=>{if(window.scrollY>=innerHeight*.1)setVisible(false);};
    if(marketing)window.addEventListener('scroll',hideHint,{passive:true});
    const end=setTimeout(()=>setVisible(false),pathname==='/websites'?6000:pathname==='/contact'?7400:11000);
    return ()=>{clearTimeout(start);clearTimeout(end);window.removeEventListener('scroll',hideHint);};
  },[pathname,webStation,onIsland]);
  const key=/^\/portfolio\/(film|audio|photography)\/?$/.test(pathname)?'gallery':pathname==='/production'?'system':pathname==='/portfolio/marketing'?'marketing':'default';
  const touch=matchMedia('(pointer:coarse)').matches;
  const trickHint={
    en:touch?'Double-tap me for a backflip!':'Double-click me for a backflip!',
    de:touch?'Tipp mich zweimal an für einen Salto!':'Doppelklick auf mich für einen Salto!',
    es:touch?'¡Tócame dos veces para ver una voltereta!':'¡Haz doble clic en mí para ver una voltereta!',
    ru:touch?'Коснись меня дважды — сделаю сальто!':'Дважды кликни по мне — сделаю сальто!',
  }[language];
  const hint=pathname==='/contact' ? (!still && !discovered ? trickHint : "Tell me about your vision. I’ll help you bring it to life.") : (pathname==='/websites'  ? webHints[webStation] ?? webHints.Visual : hints[key])[0];
  const message=surprise || (visible ? hint : undefined);
  return <aside ref={companion} data-section={key} className="louis-companion" onKeyDown={e=>{if(e.key==='Escape'){setVisible(false);setSurprise('');}}}>
    {energy && <Link className="energy-link" to={action.to}
      aria-label={action.label} data-hint-active={message ? true : undefined} data-station={webStation}
      onClick={e=>{
        const pilot=e.currentTarget.parentElement?.querySelector<HTMLElement & {hitButton?:(x:number,y:number)=>boolean}>('louis-float');
        if(!pilot?.hasAttribute('data-button-ready')){
          if(pilot?.dataset.state!=='fallback' && !pilot?.hasAttribute('data-still') && !matchMedia('(prefers-reduced-motion: reduce)').matches)e.preventDefault();
          return;
        }
        e.preventDefault();
        if(!e.detail || pilot.hitButton?.(e.clientX,e.clientY))window.dispatchEvent(new CustomEvent('lucid:build-website'));
      }}>{action.label} ↗</Link>}
    {action.show && onIsland && !message && <Link key={pathname} className="pilot-contact lucid-action"
      data-island={onIsland || undefined} to={action.to}>{action.label} ↗</Link>}
    <Guide className="companion-pilot" hint={message}>{open => <LucidPilot hint={!!message && !open} key={pathname} arriving={Boolean(state?.planetTeleport && !still)} cursorLocked={open} still={still}/>}</Guide>

  </aside>;
}
