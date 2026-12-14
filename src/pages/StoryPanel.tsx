import {OutfitReveal} from '../components/OutfitReveal';
import {useEffect,useRef,type RefObject} from 'react';
import {X,ArrowUpRight} from 'lucide-react';
import {useLanguage,translate} from '../i18n/LanguageProvider';
import {meetCopy} from './meetCopy';
import {louisStory} from './louisStory';

export function StoryPanel({panel}:{panel:RefObject<HTMLDialogElement|null>}) {
  const {language}=useLanguage();
  const timeline=useRef<HTMLOListElement>(null);
  useEffect(()=>{
    const root=panel.current!;
    const rail=timeline.current!;
    const steps=Array.from(rail.querySelectorAll('li'));
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    let frame=0, position=0, target=0, last=0;
    let stops:number[]=[];
    function draw(now:number){
      const dt=last ? Math.min(64,now-last) : 16;
      last=now;
      position+= (target-position)*(1-Math.exp(-dt/85));
      if(reduced.matches || Math.abs(target-position)<.2) position=target;
      rail.style.setProperty('--travel',position+'px');
      steps.forEach((step,i)=>{
        const visited=position>=stops[i]-.5;
        step.dataset.visited=String(visited);
        step.dataset.current=String(visited && (i===steps.length-1 || position<stops[i+1]-.5));
      });
      frame=position===target ? 0 : requestAnimationFrame(draw);
    }
    function sync(){
      if(!root.open || !stops.length)return;
      const end=stops[stops.length-1];
      const start=Math.max(0,rail.offsetTop+11-root.clientHeight*.43);
      const distance=Math.max(1,root.scrollHeight-root.clientHeight-start);
      target=end*Math.max(0,Math.min(1,(root.scrollTop-start)/distance));
      if(!frame)frame=requestAnimationFrame(draw);
    }
    function measure(){
      if(!root.open)return;
      stops=steps.map(step=>step.offsetTop);
      rail.style.setProperty('--length',stops[stops.length-1]+'px');
      sync();
    }
    const observer=new ResizeObserver(measure);
    observer.observe(root);
    steps.forEach(step=>observer.observe(step));
    root.addEventListener('scroll',sync,{passive:true});
    root.addEventListener('close',reset);
    function reset(){
      cancelAnimationFrame(frame);
      position=target=frame=last=0;
      rail.style.setProperty('--travel','0px');
    }
    return ()=>{
      reset();
      observer.disconnect();
      root.removeEventListener('scroll',sync);
      root.removeEventListener('close',reset);
    };
  },[panel,language]);
  return <dialog ref={panel} className="story-window" aria-labelledby="story-name"
    onClick={event=>{if(event.target===event.currentTarget)panel.current?.close()}}>
    <div className="story-bar">
      <span>{meetCopy[language][0][0]}</span>
      <button onClick={()=>panel.current?.close()} aria-label={translate('Close',language)}><X/></button>
    </div>
    <div className="story-layout">
      <div className="story-portrait">
        <OutfitReveal/>
      </div>
      <div className="story-text">
        <h2 id="story-name">Louis Kuschnir</h2>
        <p>{meetCopy[language][0][1]}</p>
        <ol ref={timeline}>{louisStory.map(item=><li key={item.id}>
          <small>{translate(item.year,language)}</small>
          <h3>{translate(item.title,language)}</h3>
          <p>{translate(item.description,language)}</p>
        </li>)}</ol>
      </div>
      <a className="story-enter lucid-action" href="/about#work" onClick={event=>{const work=document.querySelectorAll<HTMLButtonElement>(".meet-marker h2 button")[2];if(work){event.preventDefault();panel.current?.close();work.click()}}}>{meetCopy[language][2][0]} <ArrowUpRight size={18}/></a>
    </div>
  </dialog>
}
