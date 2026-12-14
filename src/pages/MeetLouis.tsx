import {OutfitReveal} from '../components/OutfitReveal';
import {useEffect,useRef,useState} from 'react';
import {flushSync} from 'react-dom';
import Contact from './Contact';
import Faq from './Faq';
import {Link,useNavigate} from 'react-router-dom';
import {attachPlanet} from '../components/planetRenderer';
import {attachMeetRingDust} from '../components/meetRingDust';
import {watchPresence} from '../hooks/watchPresence';
import './MeetLouis.css';

import {StoryPanel} from './StoryPanel';
import {useLanguage} from '../i18n/LanguageProvider';
import {meetCopy} from './meetCopy';
import {CircleHelp, ArrowUpRight, Layers, CalendarDays, Orbit, Video, X} from 'lucide-react';

const symbols=[Orbit,CircleHelp,Layers,Video];
const callActions={en:['Join Call','Request a Meeting'],de:['Gespräch beitreten','Termin anfragen'],es:['Entrar en la sala de espera','Solicitar una reunión'],ru:['Войти в зал ожидания','Запросить встречу']};
const teasers={
  en:['How I found my way from film and music to interactive worlds.','What to expect from a project, from the first idea to launch.',null,'Join me for a one-on-one video call.'],
  de:['Mein Weg von Film und Musik zu interaktiven Welten.','Antworten zu Kosten, Zeitplanung und Zusammenarbeit.',null,'Hier geht’s zum Warteraum für unser persönliches Videogespräch.'],
  es:['Mi camino del cine y la música a los mundos interactivos.','Respuestas sobre presupuestos, plazos y colaboración.',null,'Entra en mi sala de espera para una videollamada individual.'],
  ru:['Мой путь от кино и музыки к интерактивным мирам.','Ответы о бюджете, сроках и совместной работе.',null,'Заходи в зал ожидания для личного видеозвонка.']
};
const step=Math.PI/2;
export default function MeetLouis({intensity=1,livePage=false}:{intensity?:number;livePage?:boolean}){
  const navigate=useNavigate();
  const contact=useRef<HTMLDialogElement>(null);
  const [panelMode,setPanelMode]=useState<'form'|'call'|'live'|'faq'|null>(livePage?(location.hash==='#booking'?'call':'live'):null);
  useEffect(()=>{
    if(livePage && !contact.current?.open){
      setPanelMode(location.hash==='#booking'?'call':'live');
      contact.current?.showModal();
    }
  },[livePage]);
  const {language}=useLanguage();
  const stations=meetCopy[language];
  const story=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    if(!livePage && location.hash==='#portrait' && !story.current?.open)story.current?.showModal();
  },[livePage]);
  const scene=useRef<HTMLElement>(null), canvas=useRef<HTMLCanvasElement>(null);
  const [online,setOnline]=useState<boolean|null>(null);
  useEffect(()=>watchPresence(setOnline),[]);
  const target=useRef(livePage || location.hash==='#live'?-step:location.hash==='#work'?2*step:location.hash==='#faq'?step:0);
  const [active,setActive]=useState(0);

  useEffect(()=>{
    const node=scene.current!, surface=attachPlanet(canvas.current!,'about');
    const markers=Array.from(node.querySelectorAll<HTMLElement>('.meet-marker'));
    let angle=target.current,frame=0,last=0,drag:number|null=null,previous=0;
    const ring=node.querySelector<HTMLElement>('.meet-ring')!;
    const inclination=Math.PI/20;
    const dust=attachMeetRingDust(node.querySelector<HTMLCanvasElement>('.meet-dust')!,ring,canvas.current!,inclination);
    const reduce=matchMedia('(prefers-reduced-motion: reduce)');
    function draw(now:number){
      frame=0;
      const dt=Math.max(0,Math.min(80,now-last));last=now;
      angle+= (target.current-angle)*(reduce.matches?1:1-Math.exp(-dt/95));
      dust?.setYaw(angle);
      // setView samples the inverse rotation of the Three.js island.
      surface?.setView(angle,inclination);
      const globe=canvas.current! as HTMLCanvasElement & {meetView?:{angle:number;pitch:number}};
      globe.meetView={angle,pitch:inclination};
      globe.dispatchEvent(new Event('meet-view'));
      const radius=ring.offsetWidth*.35;
      markers.forEach((marker,i)=>{
        const theta=i*step-angle, depth=Math.cos(theta);
        const x=Math.sin(theta)*radius, y=depth*radius*Math.sin(inclination)-10;
        marker.style.transform='translate(-50%,-100%) translate('+x+'px,'+y+'px) perspective(900px) rotateX(3deg) rotateY('+(-Math.sin(theta)*52)+'deg) scale('+(.74+.26*depth)+')';
        marker.style.zIndex=depth>=0?'5':'1';
        marker.style.opacity=String(.72+.28*depth);
      });
      setActive(((Math.round(angle/step)%4)+4)%4);
      if(Math.abs(target.current-angle)>.0005)frame=requestAnimationFrame(draw);
    }
    function wake(){if(!frame){last=performance.now()-16;frame=requestAnimationFrame(draw);}}
    function wheel(e:WheelEvent){if(story.current?.open)return;if((e.target as Element).closest('.meet-details'))return;e.preventDefault();target.current+=(e.deltaX||e.deltaY)*(e.deltaMode===1?16:1)*.004;wake();}
    const contactCard=markers[2];
    let startX=0,startY=0,moved=false;
    function down(e:PointerEvent){
      if(story.current?.open || !e.isPrimary || e.button!==0)return;
      const hit=e.target as Element;
      if(hit.closest('button,a,.meet-details,.meet-contact-shot'))return;
      drag=e.pointerId;
      previous=startX=e.clientX;
      startY=e.clientY;
      moved=false;
      (contactCard.contains(hit)?contactCard:node).setPointerCapture(drag);
    }
    function openContact(e:MouseEvent){
      if(moved || (e.target as Element).closest('button,a'))return;
      contactCard.querySelector<HTMLButtonElement>('h2 button')!.click();
    }
    function move(e:PointerEvent){if(e.pointerId===drag){moved ||= Math.hypot(e.clientX-startX,e.clientY-startY)>7;target.current+=(previous-e.clientX)*.009;previous=e.clientX;wake();}}
    function up(){drag=null;}
    function key(e:KeyboardEvent){if(story.current?.open)return;if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();target.current=(Math.round(target.current/step)+(e.key==='ArrowRight'?1:-1))*step;wake();}}
    const abort=new AbortController(), options={signal:abort.signal};
    contactCard.addEventListener('click',openContact,options);
    node.addEventListener('wheel',wheel,{...options,passive:false});
    node.addEventListener('pointerdown',down,options);node.addEventListener('pointermove',move,options);node.addEventListener('lostpointercapture',up,options);
    node.addEventListener('keydown',key,options);
    markers.forEach((marker,i)=>marker.querySelectorAll<HTMLButtonElement>('h2 button,[data-contact-mode]').forEach(button=>button.addEventListener('click',()=>{
        if(i===3){navigate('/about/live');return;}
        const panel=i===0?story.current!:contact.current!;
        if(i!==0)flushSync(()=>setPanelMode(i===1?'faq':button.dataset.contactMode==='call'?'call':'form'));
        const origin=marker.getBoundingClientRect();
        panel.showModal();
        panel.scrollTop=0;
        const bounds=panel.getBoundingClientRect();
        if(intensity>0 && !reduce.matches) panel.animate([
          {transform:`translate(${origin.left+origin.width/2-innerWidth/2}px,${origin.top+origin.height/2-innerHeight/2}px) scale(${origin.width/bounds.width},${origin.height/bounds.height})`,opacity:.45},
          {transform:'none',opacity:1}
        ],{duration:570,easing:'cubic-bezier(.18,.8,.24,1)'});
    },options)));
    const resize=new ResizeObserver(wake);resize.observe(node);wake();
    return ()=>{abort.abort();resize.disconnect();cancelAnimationFrame(frame);dust?.dispose();surface?.dispose();};
  },[intensity]);

  return <><section className="meet-planet" ref={scene} tabIndex={0} aria-label="Meet Louis">
    <StoryPanel panel={story}/>
    <h1>Meet Louis</h1><div className="meet-ring"/><canvas ref={canvas} className="meet-sphere"/><div className="meet-ring meet-front"/><canvas className="meet-dust" aria-hidden="true"/>
    {stations.map(([title],i)=>{
      const SymbolIcon=symbols[i];

      return <article key={i} className="meet-marker" data-active={active===i} data-expanded="false">
        <h2><button aria-haspopup="dialog" aria-controls={i===0?undefined:'meet-contact'}>
          <span>
          <span className="meet-caption">{title}<ArrowUpRight size={19}/></span>
          {teasers[language][i] &&  <span className="meet-teaser"><span>{teasers[language][i]}</span></span>}
          </span>
          {i!==2 && <span className="meet-preview" aria-hidden="true">
            {i===0?<OutfitReveal preview/>:<SymbolIcon className="meet-symbol" strokeWidth={1.35}/>}
          </span>}
          {i===3 && <span className="meet-status" aria-live="polite" data-online={online}>1:1 · {online===null?'…':online?'● Online':'○ Offline'}</span>}
        </button></h2>
        {i===2 && <div className="meet-preview meet-contact-choices">
          <span className="meet-contact-shot"><OutfitReveal fullBody preview/></span>
          <div>
            <button type="button" className="lucid-action" data-contact-mode="form" aria-haspopup="dialog" aria-controls="meet-contact">Work with Louis</button>
            <button type="button" className="lucid-action" data-contact-mode="call" aria-haspopup="dialog" aria-controls="meet-contact">Book a Call</button>
          </div>
        </div>}
      </article>
    })}
  </section>
  <dialog id="meet-contact" className="story-window meet-contact-window" ref={contact}
    data-mode={panelMode} aria-labelledby={panelMode==="live"?"live-title":panelMode==="faq"?"faq-title":"contact-title"} onClose={()=>{setPanelMode(null);if(livePage)navigate('/about#live',{replace:true})}}
    onClick={e=>{if(e.target===e.currentTarget)contact.current?.close()}}>
    <button className="meet-contact-close" aria-label={language==='de'?'Schließen':'Close'} onClick={()=>contact.current?.close()}><X size={20}/></button>
    {panelMode==="live"?<section className="live-choice">
      <Video size={42} strokeWidth={1.4}/>
      <h2 id="live-title">{stations[3][0]}</h2>
      <small>{online===null?'…':online?'● Online':'○ Offline'}</small>
      <p>{stations[3][1]}</p>
      <Link className="lucid-action" to="/about/live#waitingroom"><Video size={18}/>{callActions[language][0]}</Link>
      <button className="lucid-action" type="button" onClick={()=>{setPanelMode('call');contact.current?.scrollTo(0,0);contact.current?.querySelector('button')?.focus()}}><CalendarDays size={18}/>{callActions[language][1]}</button>
    </section>:panelMode==="faq"?<Faq embedded/>:panelMode && <Contact embedded initialBook={panelMode==='call'}/>}
  </dialog></>;
}
