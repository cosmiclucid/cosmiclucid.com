import {useEffect,useRef,useState} from 'react';
import {useLocation,useNavigate} from 'react-router-dom';
import {useReducedMotion} from 'motion/react';
import {ArrowUpRight,CalendarDays,Mail,MessageCircle,X} from 'lucide-react';
import ContactForm from '../components/ui/ContactForm';
import CalendlyInline from '../components/ui/CalendlyInline';
import {OutfitReveal} from '../components/OutfitReveal';
import {useLanguage} from '../i18n/LanguageProvider';
import { FitnessGlobe, OverviewGlobe, useFitnessGalaxy } from '../components/OverviewGlobe';
import { worlds } from '../components/planetWorlds';
import './Contact.css';

function ContactUniverse({intensity}: {intensity: number}) {
  useFitnessGalaxy(!intensity);
  return <div className="contact-universe" aria-hidden="true" inert data-still={!intensity || undefined}>
    <div className="lv-scene">
      {['audio','film','photography'].map(id => <span key={id} className="lv-orbit-track" data-orbiter={id}/>)}
      {worlds.map(world => <span className="lv-destination" key={world.id} data-world={world.id}>
        <OverviewGlobe world={world} intensity={intensity}/>
      </span>)}
      <span className="lv-destination" data-world="fitness"><FitnessGlobe still={!intensity}/></span>
    </div>
  </div>;
}

const calendar='https://calendly.com/louiskuschnir/30min?background_color=ffffff&text_color=161625&primary_color=6546ed';

export default function Contact({intensity=1,embedded=false,initialBook=false}:{initialBook?:boolean;intensity?:number;embedded?:boolean}){
  const de=useLanguage().language==='de';
  const navigate=useNavigate();
  const {hash,state,key}=useLocation();
  const [book,setBook]=useState(initialBook);
  const fields=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    if(embedded)return;
    const form=fields.current!;
    const update=()=>{
      const rect=form.getBoundingClientRect();
      form.toggleAttribute('data-clear-hud',rect.top<innerHeight && rect.bottom>innerHeight-100);
    };
    const resize=new ResizeObserver(update);
    resize.observe(form);
    window.addEventListener('scroll',update,{passive:true});
    window.addEventListener('resize',update);
    return ()=>{
      resize.disconnect();
      window.removeEventListener('scroll',update);
      window.removeEventListener('resize',update);
    };
  },[embedded]);
  const reduced=useReducedMotion();
  const animate=!reduced && intensity>0;
  useEffect(()=>{
    if(hash!=='#subject')return;
    setBook(false);
    const frame=requestAnimationFrame(()=>document.getElementById('subject')?.focus());
    return ()=>cancelAnimationFrame(frame);
  },[hash,key]);
  return <section className="contact-space" data-standalone={!embedded || undefined} data-arrival={animate && state?.fromPortal || undefined}>
    {!embedded && <ContactUniverse intensity={animate ? intensity : 0}/>}
    <div className="contact-window">
      <section className="contact-sheet" aria-labelledby="contact-title">
        {!embedded && <button className="contact-close" type="button" aria-label={de?'Kontakt schließen':'Close contact'}
          onClick={()=>window.history.state?.idx>0 ? navigate(-1) : navigate('/#services',{replace:true})}><X/></button>}
        <div className="contact-heading">
          <h1 id="contact-title">CONTACT ME</h1>
          <p className="contact-intro">{de?'Ein Projekt, eine Zusammenarbeit oder einfach ein Hallo? Schreib mir oder wähle einen Gesprächstermin.':'Have a project in mind, want to collaborate or just say hello? Send me a message or pick a time to talk.'}</p>
        </div>
        <figure className="contact-portrait"><OutfitReveal fullBody contact/></figure>
        <div className="contact-fields" ref={fields}>
          <div className="contact-modes">
            <button className="lucid-action" type="button" aria-pressed={!book} onClick={()=>setBook(false)}><Mail/>Work with Louis</button>
            <button className="lucid-action" type="button" aria-pressed={book} onClick={()=>setBook(true)}><CalendarDays/>Book a Call</button>
          </div>
          <div hidden={book}><ContactForm/></div>
          {book && <div className="contact-calendar">
            <a className="lucid-action" href={calendar} target="_blank" rel="noopener noreferrer">Open Calendly in a new tab <ArrowUpRight size={16}/></a>
            <CalendlyInline url={calendar} height={680}/>
          </div>}
          <div className="contact-direct">
            <a href="mailto:louiskuschnir@gmail.com"><Mail/>louiskuschnir@gmail.com</a>
            <a href="https://wa.me/4915257256800" target="_blank" rel="noopener noreferrer"><MessageCircle/>WhatsApp <ArrowUpRight/></a>
          </div>
        </div>
      </section>
    </div>
  </section>;
}
