import {OutfitReveal} from './OutfitReveal';
import { marketingFlight } from './marketingFlight';
import { watchPresence } from '../hooks/watchPresence';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { StoryPanel } from '../pages/StoryPanel';
import { meetCopy } from '../pages/meetCopy';
import { marketingCopy } from './marketingCopy';
import '../pages/MeetLouis.css';
import Contact from '../pages/Contact';
import Faq from '../pages/Faq';
import { Footer } from './Footer';
import { ArrowDown, ArrowUpRight, X } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageProvider';
import { useClientEnv } from '../hooks/useClientEnv';
import { attachPlanet } from './planetRenderer';
import '../styles/solar-journey.css';

export function SolarJourney({ intensity }: { intensity: number }) {
  const root = useRef<HTMLElement>(null);
  const globe = useRef<HTMLCanvasElement>(null);
  const { language } = useLanguage();
  const { prefersReducedMotion } = useClientEnv();
  const still = prefersReducedMotion || intensity <= 0;
  const effects = useRef(intensity);
  const planet = useRef<ReturnType<typeof attachPlanet> | null>(null);
  const text = marketingCopy[language];
  const faq=useRef<HTMLDialogElement>(null);
  const [faqOpen,setFaqOpen]=useState(false);
  const story=useRef<HTMLDialogElement>(null);
  const [online,setOnline]=useState<boolean|null>(null);
  useEffect(()=>watchPresence(setOnline),[]);
  const links=meetCopy[language];
  const scrollLabel={en:'Scroll to explore',de:'Zum Erkunden scrollen',es:'Desplázate para explorar',ru:'Прокрутите вниз'}[language];

  // Slider changes should not rebuild the lagoon, its shaders and the dive video.
  useEffect(()=>{
    effects.current=intensity;
    planet.current?.update({intensity});
  },[intensity]);
  useEffect(() => {
    const host = root.current!;
    const surface = !still && globe.current ? attachPlanet(globe.current, 'marketing') : null;
    planet.current=surface;
    surface?.update({ intensity:effects.current });
    const dispose=marketingFlight(host,globe.current!,still,()=>effects.current,surface?.setGoldTouch);
    return ()=>{dispose();surface?.dispose();planet.current=null;};
  }, [still, language]);

  return <section ref={root} className="solar-journey glass-journey">
    <div className="solar-stage" aria-hidden="true">
      <canvas ref={globe} className="solar-texture"/>
      <canvas className="solar-water"/><canvas className="solar-art"/>
    </div>
    <header className="glass-intro">
      <div className="solar-heading"><h1>Social Media Marketing</h1><p>{text.sky.map(step => step[0]).join(' · ')}</p></div>
      <a className="solar-intro-hint" href="#sky">{scrollLabel}<ArrowDown size={16}/></a>
    </header>
    {text.sky.map(([name,headline,description],i)=><section className="sky-pass" id={i===0?'sky':undefined} key={name}>
      <div><small>0{i+1} / {name}</small><h2>{headline}</h2><p>{description}</p></div>
    </section>)}
    <div className="dive-invite"><button className="dive-button lucid-action" type="button">{text.dive}<ArrowDown size={20}/></button></div>
    {text.phases.map(([title, body, result], i) => <section key={title} id={['services','brand-foundation','social-content','creation','management','social-performance'][i]} className="glass-stop">
      <article className="marketing-bubble"><small>0{i+1} / 06</small><h2>{title}</h2><p>{body}</p><p className="bubble-result">{result}</p></article>
    </section>)}
    <section className="bubble-finish">
      <h2>{text.end}</h2><p>{text.invite}</p>
      <nav><a className="lucid-action" href="#marketing-contact">{links[2][0]}<ArrowDown size={18}/></a>
      <Link className="lucid-action" to="/about/live">{links[3][0]}{online!==null && <small style={{color:online?'#84ffd9':'#ccc'}}>{online?'● Online':'○ Offline'}</small>}<ArrowUpRight size={18}/></Link></nav>
      <div id="marketing-contact" className="inline-contact" tabIndex={-1}>
        <div className="meet-contact-window"><Contact embedded intensity={intensity}/></div>
      </div>
      <button className="solar-story" aria-haspopup="dialog" onClick={()=>{story.current?.showModal();story.current?.scrollTo(0,0)}}>
        <OutfitReveal preview/>
        <span><strong>{links[0][0]}</strong>{links[0][1]}<b>{links[0][2]} ↗</b></span>
      </button>
      <button className="solar-faq" aria-haspopup="dialog" onClick={()=>{
        setFaqOpen(true);
        faq.current?.showModal();
        faq.current?.scrollTo(0,0);
      }}>
        <strong>{links[1][0]}</strong><span>{language==='de'?'Häufige Fragen':links[1][1]}</span><ArrowUpRight size={20}/>
      </button>
    </section>
    <Footer/>
    <dialog ref={faq} className="story-window meet-contact-window" aria-labelledby="faq-title"
      onClose={()=>setFaqOpen(false)} onClick={e=>{if(e.target===e.currentTarget)faq.current?.close()}}>
      <button className="meet-contact-close" aria-label={language==='de'?'Schließen':'Close'} onClick={()=>faq.current?.close()}><X size={20}/></button>
      {faqOpen && <Faq embedded/>}
    </dialog>
    <StoryPanel panel={story}/>
  </section>;
}
