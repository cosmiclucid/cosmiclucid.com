import Contact from './Contact';
import { Footer } from '../components/Footer';
import { CosmicBackground } from '../components/CosmicBackground';
import { OutfitReveal } from '../components/OutfitReveal';
import {PartnerGlobe, type GlobeView} from './PartnerGlobe';
import { StoryPanel } from './StoryPanel';
import './MeetLouis.css';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useReducedMotion } from 'motion/react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUpRight, Monitor, Smartphone, PanelsTopLeft, CodeXml, Layers3, Rocket, Plus } from 'lucide-react';
import { WebSystemFlight } from '../components/WebSystemFlight';
import { useLanguage, translate } from '../i18n/LanguageProvider';
import { serviceContent } from './serviceContent';
import '../styles/web-tour.css';

const serviceIcons = [PanelsTopLeft, CodeXml, Layers3, Rocket];
const stations = ['Orbit','Visual','Performance','Why','Services','Works','Partners'] as const;
// Preserve existing section links and LUCID's station keys.
const stationLabels: Record<typeof stations[number], string> = {
  Orbit:'Orbit', Visual:'Design', Performance:'Performance', Why:'Creator',
  Services:'Services', Works:'Portfolio', Partners:'Partners',
};
const compactLabels = {
  en:['Orbit','Design','Speed','Creator','Services','Work','Partners'],
  de:['Orbit','Design','Tempo','Creator','Service','Werke','Partner'],
  es:['Orbit','Diseño','Rapidez','Autor','Servicios','Obras','Socios'],
  ru:['Орбита','Дизайн','Скорость','Автор','Услуги','Работы','Партнёры'],
};
const clientSites = [
  { title:'Hey Regensburg', type:'Media agency', path:'https://www.heyregensburg.de/',logo:'hey.avif',img:'/lucidverse/web-studio/work0.jpg' },
  { title:'Rossmanith',type:'Heating & plumbing',path:'https://rossmanith-steinheim.de/',logo:'ross.png',img:'/lucidverse/web-studio/work1.jpg' },
  { title:'Mannheims Lange Nacht der Clubs & Bars',type:'Event guide',path:'https://mannheimslangenachtderclubs.de/',logo:'clubs.png',img:'/lucidverse/web-studio/work2.jpg' },
];
const partners = [
  clientSites[0],
  {title:'Hiryze',logo:'hiryze.png'},
  clientSites[2],
  {title:'ML Bauunternehmung',logo:'ml-bau.png',path:'https://www.ml-bauunternehmung.de/'},
  {title:'7Event',logo:'seven.png',path:'https://7event-gmbh.de/'},
  {title:'Hypercat',logo:'hypercat.jpeg'},
  clientSites[1],
  {title:'Fahrschule Deuber',logo:'deuber.png',path:'https://www.fahrschule-deuber.de/'},
  {title:'ON MPU',logo:'on-mpu.png',path:'https://www.on-mpu.de/'},
  {title:'BEVOR',logo:'BEVOR-Logo.svg'},
  {title:'SOMOVEA',logo:'SOMOVEA-Logo.svg'},
];
const work = [
  {title:'Lucid Fitness',type:'Fitness & coaching',path:'https://fitness.louislucid.com/',img:'/lucidverse/web-studio/work3.jpg'},
  ...clientSites,
  {title:'Louis Lucid Weddings',type:'Wedding films & photography',path:'https://weddings.louislucid.com/',img:'/lucidverse/web-studio/work4.jpg'},
  {title:'Amnesia',type:'Interactive anime',path:'/amnesia',img:'/amnesia-art/amnesia.webp'},
];
const website = serviceContent.websites;

// Do not mount and animate a second fullscreen canvas during the final
// approach to Partners. The footer has a 14svh fade at its leading edge.
function FooterStars({intensity}:{intensity:number}){
  const host=useRef<HTMLDivElement>(null);
  const [visible,setVisible]=useState(false);
  useEffect(()=>{
    const observer=new IntersectionObserver(([entry])=>setVisible(entry.isIntersecting),{rootMargin:'0px 0px -2px'});
    observer.observe(host.current!);
    return ()=>observer.disconnect();
  },[]);
  return <div ref={host} className="web-finale-stars" aria-hidden="true">
    {visible && <CosmicBackground pointerLight={intensity}/>}
  </div>;
}

export default function Websites({intensity = 1}:{intensity?:number}) {
  const rotation=useRef<GlobeView>({yaw:0,pitch:0,shownYaw:0,shownPitch:0,map:null});
  const contact=useRef<HTMLDivElement>(null);
  const page = useRef<HTMLDivElement>(null);
  const story = useRef<HTMLDialogElement>(null);
  const lens = useRef<SVGFEDisplacementMapElement>(null);
  const {language} = useLanguage();
  const de = language==='de';
  const reduced = useReducedMotion();
  const fx = reduced ? 0 : intensity;
  // Only chapter changes need React. The canvas and progress bar follow scroll directly.
  const progress=useRef(0);
  const progressBar=useRef<HTMLSpanElement>(null);
  const orbitTargets=useRef<HTMLDivElement>(null);
  const [active,setActive]=useState(0);
  const [service,setService] = useState<number|null>(null);
  const [hoverService,setHoverService] = useState<number|null>(null);
  const [project,setProject] = useState(0);
  const [narrow,setNarrow] = useState(false);
  const featured = work[project];
  const text = (en:string,german:string)=>de ? german : translate(en,language);

  useEffect(()=>{
    const node=page.current!;
    const chapters=Array.from(node.querySelectorAll<HTMLElement>('.web-stop'));
    const cards=Array.from(node.querySelectorAll<HTMLElement>('.web-copy,.partner-copy'));
    let offsets:number[]=[], finaleAt=0;
    let bounds:{top:number,bottom:number,left:number,right:number}[]=[];
    let pilot:DOMRect|undefined;
    // Measure document coordinates when the layout changes. The scroll event
    // only publishes the next camera target, before WebGL draws this frame.
    const paint=()=>{
      const scroll=window.scrollY;
      let index=0;
      while(index<chapters.length-1 && scroll>=offsets[index+1])index++;
      const span=offsets[index+1]-offsets[index];
      const part=span>0?Math.max(0,(scroll-offsets[index])/span):0;
      const overlapsPilot=(box:DOMRect|undefined)=>box && bounds.some(card=>
        card.right+32>box.left && card.left-32<box.right &&
        card.top < scroll+box.bottom+24 && card.bottom > scroll+box.top-90);
      node.toggleAttribute('data-finale',scroll>finaleAt);
      node.toggleAttribute('data-clear-pilot',!!overlapsPilot(pilot));
      const next=index+part;
      if(next===progress.current && progressBar.current!.style.transform)return;
      if(Math.round(next)!==Math.round(progress.current))setActive(Math.round(next));
      progress.current=next;
      progressBar.current!.style.transform='scaleX('+next/(stations.length-1)+')';
      if(orbitTargets.current!.hidden!==(next>.16))orbitTargets.current!.hidden=next>.16;
    };
    const measure=()=>{
      const y=window.scrollY;
      offsets=chapters.map(el=>el.getBoundingClientRect().top+y);
      finaleAt=contact.current!.getBoundingClientRect().top+y-innerHeight*.72;
      pilot=document.querySelector('.louis-companion')?.getBoundingClientRect();
      bounds=cards.map(card=>{
        const box=card.getBoundingClientRect();
        return {top:box.top+y,bottom:box.bottom+y,left:box.left,right:box.right};
      });
      paint();
    };
    // Finish the flight once scrolling settles. A new gesture starting at
    // Partners must be free to leave in either direction, even in small steps.
    const hasScrollEnd = 'onscrollend' in document;
    let settleTimer=0;
    let startY=window.scrollY;
    const settle=()=>{
      const y=window.scrollY;
      const target=offsets[offsets.length-1];
      const distance=target-y;
      const approach=target-startY;
      startY=y;
      if(Math.abs(distance)<2 || Math.abs(approach)<2 || node.querySelector('.partner-orbit[data-dragging]'))return;
      const range=approach>0 ? (target-offsets[offsets.length-2])*.48 : innerHeight*.32;
      const toward=distance*approach>0 && Math.abs(distance)<Math.abs(approach) && Math.abs(distance)<=range;
      if(!toward)return;
      startY=target;
      window.scrollTo({top:target,behavior:fx?'smooth':'instant'});
    };
    const scroll=()=>{
      paint();
      if (!hasScrollEnd) {
        clearTimeout(settleTimer);
        settleTimer=window.setTimeout(settle,120);
      }
    };
    measure();
    const observer=new ResizeObserver(measure);
    [...chapters,...cards,...document.querySelectorAll('.louis-companion')].forEach(el=>observer.observe(el));
    if (hasScrollEnd) document.addEventListener('scrollend',settle);
    window.addEventListener('scroll',scroll,{passive:true});
    window.addEventListener('resize',measure);
    return ()=>{document.removeEventListener('scrollend',settle);clearTimeout(settleTimer);observer.disconnect();window.removeEventListener('scroll',scroll);window.removeEventListener('resize',measure);};
  },[fx]);

  useEffect(()=>{
    const root=page.current!;
    if(fx<=.5)return;
    let frame=0, energy=0, lastX=0,lastY=0,lastTime=0, previous=0;
    let title:HTMLElement|null=null;
    function stop(){
      if(frame)cancelAnimationFrame(frame);
      frame=energy=lastTime=0;
      title?.removeAttribute('data-lens');
      title?.style.removeProperty('--web-fringe');
      title=null;
    }
    function draw(now:number){
      const dt=Math.min(100,now-previous);previous=now;
      energy*=Math.exp(-dt/145);
      if(energy<.015 || !title){stop();return;}
      title.style.setProperty('--web-fringe',(energy*3.2).toFixed(2)+'px');
      lens.current?.setAttribute('scale',(energy*11).toFixed(2));
      frame=requestAnimationFrame(draw);
    }
    function move(e:PointerEvent){
      if(e.pointerType!=='mouse'||(!e.movementX&&!e.movementY))return;
      const dt=e.timeStamp-lastTime;
      if(lastTime && dt>0 && dt<130)energy=Math.max(energy,Math.min(1,Math.hypot(e.clientX-lastX,e.clientY-lastY)/(dt*2.7))*fx);
      lastX=e.clientX;lastY=e.clientY;lastTime=e.timeStamp;
      if(!frame && energy){
        title=root.querySelector<HTMLElement>('.web-stop[data-active] .web-title');
        title?.setAttribute('data-lens','');
        previous=performance.now();frame=requestAnimationFrame(draw);
      }
    }
    root.addEventListener('pointermove',move,{passive:true});
    window.addEventListener('scroll',stop,{passive:true});
    return ()=>{root.removeEventListener('pointermove',move);window.removeEventListener('scroll',stop);stop();};
  },[fx]);

  useEffect(()=>{
    document.body.dataset.webStation=stations[active];
    window.dispatchEvent(new Event('lucid-web-station'));
    return ()=>{delete document.body.dataset.webStation;};
  },[active]);
  const stationAttrs=(i:number)=>({id:'web-'+stations[i].toLowerCase(),className:'web-stop', 'data-active':active===i?'':undefined,'data-station':stations[i]});
  const travel=(event:React.MouseEvent<HTMLAnchorElement>,i:number)=>{
    if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
    event.preventDefault();
    document.getElementById('web-'+stations[i].toLowerCase())?.scrollIntoView({behavior:fx?'smooth':'instant'});
  };
  function openContact(){
    const target=contact.current!;
    target.querySelector<HTMLButtonElement>('.contact-modes button')?.click();
    target.focus({preventScroll:true});
    target.scrollIntoView({behavior:fx?'smooth':'instant'});
  }
  function openStory(){
    const panel=story.current!;
    panel.showModal();
    panel.scrollTop=0;
    if(fx)panel.animate([{opacity:.3,transform:'translateY(22px) scale(.92)'},{opacity:1,transform:'none'}],
      {duration:420,easing:'cubic-bezier(.18,.8,.24,1)'});
  }
  return <><StoryPanel panel={story}/><div className="web-tour" ref={page} data-quiet={!fx||undefined}>
    <svg className="web-optics" aria-hidden="true"><defs><filter id="web-type-lens" x="-6%" y="-15%" width="112%" height="130%">
      <feTurbulence type="fractalNoise" baseFrequency=".009 .042" numOctaves="1" seed="12" result="noise"/>
      <feDisplacementMap ref={lens} in="SourceGraphic" in2="noise" scale="0" xChannelSelector="R" yChannelSelector="G"/>
    </filter></defs></svg>
    <div className="web-space"><WebSystemFlight progress={progress} intensity={fx} rotation={rotation}/>
      <PartnerGlobe onContact={openContact} caption={text('Your logo|could be here','Hier könnte|dein Logo sein')} partners={partners} rotation={rotation} label={text('Rotate partners by dragging or using the arrow keys','Partner durch Ziehen oder mit den Pfeiltasten drehen')}/>
      <div ref={orbitTargets} className="web-orbit-targets">
        {stations.slice(1).map((name,i)=><a key={name} className="web-orbit-target" href={'#web-'+name.toLowerCase()} onClick={e=>travel(e,i+1)} aria-label={stationLabels[name]}><span>{stationLabels[name]}</span></a>)}
      </div>
    </div>
    <div className="web-nav-shell"><nav className="web-nav" aria-label={text('Websites & Apps stations','Websites & Apps – Stationen')}>
      {stations.map((name,i)=><a key={name} href={'#web-'+name.toLowerCase()} onClick={e=>travel(e,i)}
        aria-label={stationLabels[name]} aria-current={active===i?'step':undefined}>
        <span>{stationLabels[name]}</span><span className="web-nav-short" aria-hidden="true">{compactLabels[language][i]}</span>
      </a>)}
      <span ref={progressBar} className="web-progress" aria-hidden="true"/>
    </nav></div>

    <section {...stationAttrs(0)}>
      <h1 className="web-title">Websites <span className="web-apps">&amp; <em className="web-accent">Apps</em></span></h1>
      <a className="web-explore" href="#web-visual" onClick={e=>travel(e,1)}><span><ArrowDown size={17}/></span>{text('Scroll to explore','Scrollen zum Erkunden')}</a>
    </section>

    <section {...stationAttrs(1)}><div className="web-copy">
      <p className="web-kicker"><i/>{stationLabels.Visual}</p>
      <h2 className="web-title">{text('Your brand','Deine Marke')}<br/><em className="web-accent">{text('in motion.','in Bewegung.')}</em></h2>
      <p className="web-lead">{text('I build audiovisual websites with film, sound design and interactive 3D animation. A swipe can send you through a galaxy. A single note can set a whole scene in motion. What do you imagine for your brand?','Ich verbinde Film, Sounddesign und interaktive 3D-Animation auf audiovisuellen Websites. Ein Wisch schickt dich durch eine Galaxie. Ein einziger Ton setzt eine ganze Szene in Bewegung. Was stellst du dir für deine Marke vor?')}</p>
      <a className="web-text-link lucid-action" href="#web-works" onClick={e=>travel(e,5)}>{text('Explore selected work','Projekte entdecken')} <ArrowUpRight/></a>
    </div></section>

    <section {...stationAttrs(2)}><div className="web-copy">
      <p className="web-kicker"><i/>{stationLabels.Performance}</p><h2 className="web-title">{text('Fast on','Schnell auf')}<br/><em className="web-accent">{text('every screen.','jedem Gerät.')}</em></h2>
      <p className="web-lead">{text('I build interactive visual effects that respond to every swipe and cursor movement. I tune them to keep your site fast and fluid on desktop and mobile.','Ich entwickle visuelle Effekte, die auf jede Mausbewegung und jede Wischgeste reagieren. Dabei optimiere ich deine Website für kurze Ladezeiten und flüssige Animationen auf Desktop und Smartphone.')}</p>
      <div className="web-device-controls" role="group" aria-label={text('Preview size','Vorschaugröße')}>
        <button aria-pressed={!narrow} onClick={()=>setNarrow(false)}><Monitor/>Desktop</button><button aria-pressed={narrow} onClick={()=>setNarrow(true)}><Smartphone/>Mobile</button>
      </div>
      <div className="web-device" data-narrow={narrow||undefined} aria-label="Louis Kuschnir">
        <div className="web-portrait"><OutfitReveal fullBody frontal/></div>
        <button type="button" onClick={openStory} aria-haspopup="dialog" aria-label={text('About Louis','Über Louis')}><ArrowUpRight/></button>
      </div>
    </div></section>

    <section {...stationAttrs(3)}><div className="web-copy">
      <p className="web-kicker"><i/>{stationLabels.Why}</p>
      <div className="web-partner-heading">
        <h2 className="web-title">{text('One creative','Ein kreativer')}<br/><em className="web-accent">{text('partner.','Partner.')}</em></h2>
        <OutfitReveal fullBody/>
      </div>
      <p className="web-lead">{text(website.whyText,'Ich entwickle Webdesign, Fotografie und Film zusammen. So führt dieselbe Bildsprache von der ersten Szene bis zur Kontaktaufnahme.')}</p>
      <button type="button" aria-haspopup="dialog" onClick={openStory} className="web-text-link lucid-action">{text('About Louis','Über Louis')} <ArrowUpRight/></button>
    </div></section>

    <section {...stationAttrs(4)}><div className="web-copy">
      <p className="web-kicker"><i/>{stationLabels.Services}</p><h2 className="web-title">{text('Design to','Vom Design')}<br/><em className="web-accent">{text('launch.','zum Launch.')}</em></h2>
      <div className="web-service-list">{[
        [text('Interface design','Interface-Design'),text(website.cards[0].description,'Wir entwickeln Seitenstruktur, Layout und visuelle Identität passend zu deiner Marke.')],
        [text('Websites & apps','Websites & Apps'),text('Responsive websites, interactive portfolios and web apps, built around what your visitors come to do.','Responsive Websites, interaktive Portfolios und Web-Apps für das, was deine Besucher erledigen möchten.')],
        [text('Content management','Inhalte verwalten'),text('I set up editable project pages so you can publish new work, change images and update copy yourself.','Ich richte editierbare Projektseiten ein, damit du Arbeiten selbst veröffentlichen, Bilder wechseln und Texte anpassen kannst.')],
        [text('SEO & launch','SEO & Launch'),text(website.cards[2].description,'Vor dem Launch prüfen wir Ladeverhalten, Seitentitel, URLs und die Bedienung auf verschiedenen Geräten.')]
      ].map(([label,body],i)=>{
        const Icon=serviceIcons[i];
        const open=(hoverService ?? service)===i;
        return <button key={i} type="button" className="lucid-card web-service"
          aria-expanded={open} aria-label={label} aria-controls={'web-service-'+i}
          onPointerMove={e=>{if(e.pointerType==='mouse' && (e.movementX||e.movementY) && hoverService!==i)setHoverService(i)}}
          onPointerLeave={()=>setHoverService(null)}
          onClick={()=>{setHoverService(null);setService(service===i?null:i)}}
          onKeyDown={e=>{if(e.key==='Escape'){setService(null);setHoverService(null)}}}>
          <span className="service-heading"><Icon aria-hidden="true"/>{label}<Plus aria-hidden="true"/></span>
          <span className="service-detail" aria-hidden={!open} id={'web-service-'+i}><span>{body}</span></span>
        </button>
      })}</div>
      <Link className="web-contact lucid-action" to="/contact?service=websites">{text('Start a project','Projekt starten')} <ArrowUpRight size={16}/></Link>
    </div></section>

    <section {...stationAttrs(5)}><div className="web-copy">
      <p className="web-kicker"><i/>{stationLabels.Works}</p><h2 className="web-title">{text('Selected','Digitale')} <em className="web-accent">{text('works.','Arbeiten.')}</em></h2>
      <div className="project-carousel">
        <div className="web-project">
          <a className="web-project-cover" href={featured.path} aria-label={featured.title}><img loading="lazy" src={featured.img} alt=""/><span><ArrowUpRight/></span></a>
          <div className="web-project-foot"><div aria-live="polite"><small>{featured.type}</small><a href={featured.path}>{featured.title}</a></div></div>
        </div>
        <div className="web-switch"><button aria-label={text('Previous project','Vorheriges Projekt')} onClick={()=>setProject((project+work.length-1)%work.length)}><ArrowLeft/></button><button aria-label={text('Next project','Nächstes Projekt')} onClick={()=>setProject((project+1)%work.length)}><ArrowRight/></button></div>
      </div>
      <a className="web-contact lucid-action" href={featured.path}>{text('View project','Projekt ansehen')} <ArrowUpRight size={16}/></a>
    </div></section>

    <section {...stationAttrs(6)}><div className="partner-copy">
      <p className="web-kicker"><i/>{stationLabels.Partners}</p><h2 className="web-title">{text('Built','Gemeinsam')} <em className="web-accent">{text('together.','entwickelt.')}</em></h2>
      <p className="partner-hint"><ArrowLeft size={15}/>{text('Drag to rotate','Zum Drehen ziehen')}<ArrowRight size={15}/></p>
      <div className="partner-cta"><button className="web-contact lucid-action" onClick={openContact}>{text('Discuss your project','Dein Projekt besprechen')} <ArrowUpRight size={17}/></button></div>
    </div></section>
  </div>
  <div ref={contact} tabIndex={-1} id="web-contact" className="web-finale inline-contact">
    <FooterStars intensity={fx}/>
    <div className="meet-contact-window"><Contact embedded intensity={intensity}/></div>
    <Footer/>
  </div></>;
}
