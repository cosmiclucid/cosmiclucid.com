import { useEffect, useRef, useState, type RefObject } from 'react';
import { Play, Square, VolumeX } from 'lucide-react';
import { focusAudioPreview, setSoundPreferences, useSoundPreferences } from './experienceSound';
import type { PhotoRegion } from './photoOrbitWorks';

const clips: Partial<Record<PhotoRegion, [string, string]>> = {
  music: ['GOKU', 'goku'],
  'sound-design': ['ÜBERREST', 'ueberrest'],
  'cosmic-concerts': ['Spanish Afro Deep House Mix', 'afro-house'],
  secret: ['Inner Stillness', 'meditation'],
};

export function AudioOrbitPreview({ region, viewing, stage }: {
  region?: PhotoRegion; viewing: boolean; stage: RefObject<HTMLDivElement | null>;
}) {
  const { enabled } = useSoundPreferences();
  const [visible, setVisible] = useState(false);
  const [playing, setPlaying] = useState(false);
  const clip = region && clips[region];

  useEffect(() => {
    let inView = false;
    const update = () => setVisible(inView && !document.hidden);
    const observer = new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; update(); });
    if (stage.current) observer.observe(stage.current);
    document.addEventListener('visibilitychange', update);
    return () => { observer.disconnect(); document.removeEventListener('visibilitychange', update); };
  }, [stage]);

  const viewedRegion = useRef<PhotoRegion>(undefined);
  useEffect(() => {
    setPlaying(false);
    if (viewing) { viewedRegion.current = region; return; }
    if (region && viewedRegion.current === region) return;
    viewedRegion.current = undefined;
    if (!enabled || !visible) return;
    if (!clip) return;
    let stop: (() => void) | undefined;
    const timer = window.setTimeout(() => {
      setPlaying(true);
      stop = focusAudioPreview('preview-' + clip[1] + '.m4a', () => {
        stop?.(); stop = undefined; setPlaying(false);
      });
    }, 140);
    return () => { clearTimeout(timer); stop?.(); };
  }, [enabled, visible, viewing, clip, region]);

  if (!clip || viewing || !visible || (enabled && !playing)) return null;
  return <div key={clip[1]} className="orbit-preview">
    {enabled ? <i className="orbit-preview__fader" aria-hidden="true" /> :
      <button type="button" aria-label="Enable sound" onClick={() => setSoundPreferences({enabled:true})}><VolumeX size={17} /></button>}
    {clip[0]}
  </div>;
}


const bars = [4,8,14,9,22,32,14,7,18,42,54,30,15,24,36,19,10,16,8,4];

export function SecretWave() {
  const {enabled,volume} = useSoundPreferences();
  const [status,setStatus] = useState<'idle'|'loading'|'playing'|'error'>('idle');
  const [remaining,setRemaining] = useState(14);
  const wave = useRef<HTMLSpanElement>(null);
  const release = useRef<()=>void>(undefined);
  const frame = useRef(0);

  function stop(failed=false) {
    cancelAnimationFrame(frame.current);
    release.current?.();
    release.current = undefined;
    wave.current?.querySelectorAll('i').forEach(bar=>bar.style.removeProperty('transform'));
    setRemaining(14);
    setStatus(failed ? 'error' : 'idle');
  }

  useEffect(()=>{
    const hide = ()=>{ if(document.hidden) stop(); };
    document.addEventListener('visibilitychange',hide);
    return ()=>{
      document.removeEventListener('visibilitychange',hide);
      cancelAnimationFrame(frame.current);
      release.current?.();
    };
  },[]);
  useEffect(()=>{ if(!enabled || !volume) stop(); },[enabled,volume]);

  function toggle() {
    if(release.current) return stop();
    if(!window.AudioContext) return stop(true);
    if(!enabled || !volume) setSoundPreferences({enabled:true,volume:volume || 50});
    setStatus('loading');
    release.current = focusAudioPreview('preview-'+clips.secret![1]+'.m4a',stop,(meter,endsAt)=>{
      setStatus('playing');
      const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
      let lastSecond = 14;
      const bins = new Uint8Array(meter.frequencyBinCount);
      const elements = Array.from(wave.current!.querySelectorAll('i'));
      // Spread the low and mid frequencies across the display on a log scale.
      const edges = Array.from({length:elements.length+1},(_,i)=>
        Math.round(2*Math.pow(125,i/elements.length)));
      function draw(){
        const seconds = Math.max(0,Math.ceil(endsAt-meter.context.currentTime));
        if(seconds!==lastSecond){
          lastSecond=seconds;
          setRemaining(seconds);
        }
        frame.current=requestAnimationFrame(draw);
        if(reduced) return;
        meter.getByteFrequencyData(bins);
        elements.forEach((bar,i)=>{
          let peak=0;
          for(let k=edges[i];k<Math.max(edges[i]+1,edges[i+1]);k++) peak=Math.max(peak,bins[k]);
          bar.style.transform='scaleY('+(.08+.92*peak/255)+')';
        });
      }
      draw();
    });
  }

  const active=status==='playing'||status==='loading';
  const label=status==='loading'?'Cancel loading':active?'Stop preview':status==='error'?'Retry preview':
    !enabled || !volume?'Enable sound & play':'Play preview';
  return <button type="button" className="secret-player" onClick={toggle} aria-label={label}>
    <span ref={wave} className="secret-wave" aria-hidden="true">
      {bars.map((h,i)=><i key={i} style={{height:status==='playing'?72:h*4/3}}/>)}
    </span>
    <span aria-live="polite">{active?<Square size={11} fill="currentColor"/>:<Play size={12} fill="currentColor"/>}{label} · <time aria-hidden="true">0:{String(remaining).padStart(2,'0')}</time></span>
  </button>;
}
