import { useEffect, useRef, useState } from 'react';
import { Volume2, Square } from 'lucide-react';
import { subscribeSound, soundEnabled, setNarrating } from './experienceSound';

const controls = { en:['Listen','Stop','Voice unavailable'], de:['Anhören','Stopp','Stimme nicht verfügbar'], es:['Escuchar','Detener','Voz no disponible'], ru:['Слушать','Стоп','Голос недоступен'] };

export function NarratedRows({title, description, language}: {title:string;description:string;language:keyof typeof controls}) {
  const box = useRef<HTMLDivElement>(null);
  const session = useRef(0);
  const active = useRef(false);
  const [line,setLine] = useState(-1);
  const [failed,setFailed] = useState(false);
  const rows = description.match(/[^.!?。！？]+[.!?。！？]*/g)?.map(s=>s.trim()) ?? [description];
  const labels = controls[language];
  function stop() {
    if (!active.current) return;
    active.current = false;
    session.current++;
    window.speechSynthesis.cancel();
    setNarrating(false);
    setLine(-1);
  }
  useEffect(() => {
    setFailed(false);
    const observer = new IntersectionObserver(([entry])=>{if (!entry.isIntersecting) stop();});
    if (box.current) observer.observe(box.current);
    const hidden = () => {if (document.hidden) stop();};
    document.addEventListener('visibilitychange',hidden);
    window.addEventListener('lucid-narrator-start',stop);
    const unsubscribe = subscribeSound(()=>{if (!soundEnabled()) stop();});
    return () => {observer.disconnect();unsubscribe();document.removeEventListener('visibilitychange',hidden);window.removeEventListener('lucid-narrator-start',stop);stop();};
  },[language]);
  function listen() {
    if (active.current) {stop();return;}
    window.dispatchEvent(new Event('lucid-narrator-start'));
    const token = ++session.current;
    active.current = true;
    setFailed(false);
    setNarrating(true);
    function speak(i:number) {
      if (token !== session.current) return;
      if (i===rows.length) {active.current=false;setNarrating(false);setLine(-1);return;}
      const speech = new SpeechSynthesisUtterance((i===0 ? title+'. ' : '')+rows[i]);
      speech.lang = language;
      speech.rate = .94;
      speech.onstart = ()=>{if(token===session.current)setLine(i);};
      speech.onend = ()=>speak(i+1);
      speech.onerror = ()=>{if(token===session.current){stop();setFailed(true);}};
      window.speechSynthesis.speak(speech);
    }
    setLine(0);
    speak(0);
  }
  return <div ref={box} className="narrated-rows" data-speaking={line>=0}>
    <p>{rows.map((row,i)=><span key={i} data-current={line===i}>{row} </span>)}</p>
    {'speechSynthesis' in window && <button className="narration-control" type="button" onClick={listen} aria-pressed={line>=0}>
      {line>=0?<Square size={13}/>:<Volume2 size={15}/>} {labels[line>=0?1:0]}
    </button>}
    {failed && <small role="status">{labels[2]}</small>}
  </div>;
}
