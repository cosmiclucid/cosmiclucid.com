import {christmas} from '../character/season.mjs';
import { LANGUAGES, type Language, useLanguage, translate } from '../i18n/LanguageProvider';
import {useEffect,useLayoutEffect,useRef,useState, type ReactNode} from 'react';
import {createPortal} from 'react-dom';
import {Link,useLocation} from 'react-router-dom';
import {useVoiceInput} from './useVoiceInput';
import {Mic, Send, Square, Volume2, VolumeX, X} from 'lucide-react';
import {lucid,demo,demoAnswer,replyLinks,pageContext,safeActions,inFitness,type Action} from './client';
import {useWelcome} from './welcome';
import './guide.css';

// Only interpret a complete request from the user, never generated text.
function requestedAction(message:string) {
  const text=message.toLowerCase().replace(/[,.!?¡¿]/g,' ').trim().replace(/\s+/g,' ');
  const command=/^(?:(?:hey )?(?:lucid|louis) )?(?:(?:bitte )?(?:mach(?:e)?|zeig mir|kannst du|würdest du) (?:bitte )?(?:mal )?(?:einen? )?(?:back ?flip|rückwärtssalto|salto)(?: machen| zeigen)?|(?:(?:can|could|would) you )?(?:please )?(?:do|perform|show me) (?:a )?back ?flip|haz (?:un )?(?:backflip|salto mortal hacia atrás)|сделай сальто назад)(?: bitte| please)?$/;
  return command.test(text)?'backflip':null;
}

const asleep = 'LUCID is asleep. Try again later.';
// The voice client also reports German and browser-specific errors. Keep
// transport details out of the UI and translate the message when rendering.
function guideError(detail:unknown) {
  const message=String(detail);
  if(message.startsWith('Sprachausgabe:'))return 'Voice playback failed. You can still chat.';
  if(message==='Audio per Klick aktivieren')return 'Tap to enable sound.';
  if(message==='Antwortgenerierung wurde abgebrochen')return 'Reply interrupted.';
  if(/failed to fetch|load failed|networkerror|Sitzung/i.test(message))return asleep;
  return 'LUCID is currently unavailable.';
}

export function Guide({children,className,hint:tip}:{hint?:string;children:(open:boolean)=>ReactNode;className:string}) {
  const anchor = useRef<HTMLButtonElement>(null), panel = useRef<HTMLDivElement>(null), bubble = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null), serial = useRef(0);
  const [open,show] = useState(false), [question,write] = useState('');
  const [answer,setAnswer] = useState(''), [error,fail] = useState(''), [busy,setBusy] = useState(false);
  const [state,status] = useState('Ready'), [actions,links] = useState<Action[]>([]), [muted,mute] = useState(false);
  const {language} = useLanguage();
  const t = (value:string)=>translate(value,language);
  const [connection,setConnection] = useState('Connecting');
  const path = useLocation().pathname;
  const drag = useRef<{id:number; x:number; y:number; offsetX:number; offsetY:number; moved:boolean} | null>(null);
  const suppressClick = useRef(false);
  const tap=useRef<{timer:number;x:number;y:number}>(undefined);
  function clearTap(){clearTimeout(tap.current?.timer);tap.current=undefined;}
  useEffect(()=>()=>clearTap(),[path]);
  const mockRequest=useRef<AbortController>(undefined);
  const attempts=useRef<number[]>([]);
  const [spokenLanguage,setSpokenLanguage]=useState<Language|undefined>(() => {
    try {return LANGUAGES.find(item=>item.id===localStorage.getItem('lucid-dictation-language'))?.id;} catch {return undefined;}
  });
  const voice = useVoiceInput(open,path,spokenLanguage ?? language,(text,submit)=>{
    const draft=[question.trim(),text.trim()].filter(Boolean).join(' ');
    write(draft);
    if(submit && draft.length<=4000) void send(draft);
    else if(draft.length>4000) fail('Please shorten your question.');
    else input.current?.focus({preventScroll:true});
  },fail);
  useLayoutEffect(()=>{
    const field=input.current;
    if(!field)return;
    const fit=()=>{field.style.height='auto';field.style.height=field.scrollHeight+'px';};
    fit();
    window.addEventListener('resize',fit);
    return ()=>window.removeEventListener('resize',fit);
  },[open,question]);
  function character() { return anchor.current?.querySelector<HTMLElement & {beginDrag():boolean;dragBy(x:number,y:number):void;endDrag():void;backflip():void;stopSpeech():void;setVoiceLevel(rms:number):void}>('louis-float'); }
  const welcome = useWelcome(path, rms=>{
    character()?.setVoiceLevel?.(rms);
    if(rms) anchor.current?.style.setProperty('--voice-energy',rms.toFixed(2));
    else anchor.current?.style.removeProperty('--voice-energy');
  });
  useLayoutEffect(()=>{
    if (className !== 'lv-pilot-trigger') return;
    function greet() {
      if (!document.hidden && !open) welcome.start(muted);
    }
    function interrupt(e:KeyboardEvent) {
      if (!open && e.key === 'Escape') welcome.stop();
    }
    window.addEventListener('lucid-pilot-spawn',greet);
    window.addEventListener('keydown',interrupt);
    return ()=>{
      window.removeEventListener('lucid-pilot-spawn',greet);
      window.removeEventListener('keydown',interrupt);
    };
  },[className,open,muted,welcome.start,welcome.stop]);
  const [hovered,setHovered] = useState(false);
  const caption = t(welcome.caption);
  const hint = caption || (hovered ? t('Ask LUCID') : tip && t(tip));
  function cancel() {
    welcome.stop();
    voice.stop();
    character()?.stopSpeech?.();
    serial.current++; mockRequest.current?.abort(); void lucid?.stop();
    setBusy(false); status('Ready'); anchor.current?.style.removeProperty('--voice-energy');
  }
  function close() { cancel(); show(false); }
  function unlock() {
    void lucid?.unlockAudio().catch(()=>fail('Audio could not start. You can still chat.'));
  }
  useEffect(()=>{
    show(false); setBusy(false); status('Ready'); write(''); setAnswer(''); fail(''); links([]);
  },[path]);
  useEffect(()=>{
    if (!open) return;
    const client=lucid;
    const probe=new AbortController();
    if(client) {
      setConnection('Connecting');
      const version=serial.current;
      const active=()=>!probe.signal.aborted && version===serial.current;
      async function connect(){
        if(!client)return;
        if(!client.session)await client.init();
        else {
          for(let attempt=0;attempt<2;attempt++){
            const timeout=new AbortController();
            const cancel=()=>timeout.abort();
            probe.signal.addEventListener('abort',cancel);
            const timer=window.setTimeout(cancel,8000);
            try {
              const r=await fetch(client.base+'/health',{signal:timeout.signal,cache:'no-store'});
              if(r.ok && (await r.json())?.ok===true)break;
              throw Error('Health check failed');
            }catch(error){
              if(attempt || !active())throw error;
            }finally{
              clearTimeout(timer);
              probe.signal.removeEventListener('abort',cancel);
            }
          }
        }
      }
      void connect().then(()=>{
        if(!active())return;
        setConnection('Online');
        fail(previous=>previous===asleep?'':previous);
      }).catch(()=>{if(active()){setConnection('Offline');fail(asleep);}});
    }
    const handlers:Record<string,(e:CustomEvent)=>void>={
      text:e=>{setConnection('Online');if(typeof e.detail==='string')setAnswer(previous=>previous+e.detail);},
      language:e=>{
        if(panel.current){
          panel.current.dataset.replyLanguage=e.detail.language;
          panel.current.dataset.speechSupported=String(e.detail.speechSupported);
        }
      },
      actions:e=>links(safeActions(e.detail)),
      state:e=>{setBusy(e.detail!=='ready');status(e.detail==='speaking'?'Speaking':e.detail==='thinking'?'Thinking':'Ready');},
      error:e=>{const message=guideError(e.detail);if(message===asleep){voice.stop();setConnection('Offline');}fail(message);},
      playback:e=>{
        const {type,rms}=e.detail;
        character()?.setVoiceLevel?.(type==='frame' && Number.isFinite(rms) ? rms : 0);
        if(type==='frame' && Number.isFinite(rms))anchor.current?.style.setProperty('--voice-energy',rms.toFixed(2));
        else anchor.current?.style.removeProperty('--voice-energy');
      }
    };
    mute(client?.muted ?? false);
    for(const [name,fn] of Object.entries(handlers))client?.addEventListener(name,fn);
    return ()=>{
      probe.abort();
      for(const [name,fn] of Object.entries(handlers))client?.removeEventListener(name,fn);
      serial.current++;mockRequest.current?.abort();
      if(client && (client.generating || client.draining || client.playing || client.session==null))void client.stop();
      anchor.current?.style.removeProperty('--voice-energy');
    };
  },[open,path]);
  useLayoutEffect(() => {
    if (!open && !hint) return;
    let frame = 0;
    function place() {
      if (!anchor.current) return;
      const r=anchor.current.getBoundingClientRect(), view=window.visualViewport;
      const x=view?.offsetLeft || 0, y=view?.offsetTop || 0, w=view?.width || innerWidth, h=view?.height || innerHeight;
      const actor=anchor.current.querySelector<HTMLElement & {getCrownPoint?:()=>{x:number;y:number}|null}>('louis-float');
      const bounds=actor?.getBoundingClientRect() ?? r;
      const crown=actor?.getCrownPoint?.();
      const headX=bounds.left+bounds.width*(crown?.x ?? .5);
      const headY=bounds.top+bounds.height*((crown?.y ?? .2) - (actor && christmas ? .047 : 0));
      // Read both boxes before moving either one. Only the transform changes
      // while the character floats, so the browser can reuse the layout.
      const panelHeight=panel.current?.offsetHeight ?? 0;
      const panelWidth=panel.current?.offsetWidth ?? 0;
      const bubbleHeight=bubble.current?.offsetHeight ?? 0;
      const bubbleWidth=bubble.current?.offsetWidth ?? 0;
      const clampX=(left:number,width:number)=>Math.max(x+8,Math.min(x+w-width-8,left));
      const clampY=(top:number,height:number)=>Math.max(y+8,Math.min(y+h-height-8,top));
      const panelTop=panel.current ? clampY(r.bottom+3,panelHeight) : Infinity;
      if(panel.current){
        const left=clampX(r.left+(r.width-panelWidth)/2,panelWidth);
        panel.current.style.translate=left+'px '+panelTop+'px';
      }
      const node=bubble.current;
      if(node){
        const compactAudio = /^\/portfolio\/audio\/?$/.test(path) && w <= 640 && h <= 760;
        const side=!open && (compactAudio || headY-y<82+bubbleHeight) ? (headX>x+w/2?'left':'right') : '';
        if(node.dataset.side!==side)node.dataset.side=side;
        node.style.visibility=!open && (headY<y || headY>y+h) ? 'hidden':'';
        const left=clampX(side==='left' ? headX-bubbleWidth-23 : side==='right' ? headX+23 : headX-bubbleWidth/2,bubbleWidth);
        const top=side ? Math.max(y+78,headY-12) : Math.min(headY-5,panelTop-6)-bubbleHeight;
        if(!side)node.style.setProperty('--tail-x',Math.max(14,Math.min(bubbleWidth-14,headX-left)).toFixed(1)+'px');
        node.style.translate=left+'px '+clampY(top,bubbleHeight)+'px';
      }
      frame=requestAnimationFrame(place);
    }
    place(); return ()=>cancelAnimationFrame(frame);
  },[open,hint,path]);
  useEffect(() => {
    if (!open) return;
    input.current?.focus({preventScroll:true});
    function outside(e: PointerEvent) {
      const node=e.target as Node;
      if (![anchor.current,panel.current,bubble.current].some(el=>el?.contains(node))) close();
    }
    function escape(e: KeyboardEvent) { if(e.key==='Escape') dismiss(); }
    document.addEventListener('keydown',escape);
    document.addEventListener('pointerdown',outside);
    return ()=>{ document.removeEventListener('pointerdown',outside); document.removeEventListener('keydown',escape); };
  },[open]);
  function dismiss() { anchor.current?.focus(); close(); }
  async function send(message:string) {
    welcome.stop();
    if (!message.trim()) return;
    if(message.length>4000){fail('Please shorten your question.');return;}
    character()?.stopSpeech?.();
    const msg=message.trim(), context=pageContext(), now=Date.now();
    attempts.current=attempts.current.filter(t=>now-t<60000);
    if(attempts.current.length>=12){fail('Please wait a moment before asking again.');return;}
    if(new TextEncoder().encode(JSON.stringify({...context,message:msg,sessionId:lucid?.session?.sessionId || ''})).length>16384){fail('Please shorten your question.');return;}
    attempts.current.push(now);
    if(requestedAction(msg)==='backflip'){
      cancel();
      write('');fail('');links([]);setAnswer('🤸');
      character()?.backflip?.();
      return;
    }
    const id=++serial.current;
    setBusy(true); status('Thinking'); setAnswer(''); fail(''); links([]);write('');
    try {
      if(lucid){await lucid.ask(msg,context);return;}
      if(import.meta.env.PROD){
        fail('LUCID is offline. You can still explore the planets or send Louis a message.');
        links([{label:'Contact Louis',path:'/contact'},{label:'Explore the planets',path:'/#services'}]);
        return;
      }
      mockRequest.current?.abort();
      const request=new AbortController();mockRequest.current=request;
      await demoAnswer(request.signal,text=>setAnswer(previous=>previous+text));
      links([{label:'Film',path:'/portfolio/film'}]);
    } catch(e) {if(id===serial.current)fail('LUCID is currently unavailable.');}
    finally {if(id===serial.current && !lucid){setBusy(false);status('Ready');}}
  }
  const reply=answer;
  return <><button type="button" ref={anchor} className={className+' guide-anchor'} aria-label={t("Ask LUCID")} aria-expanded={open}
    aria-controls={open?'lucid-guide-form':undefined}
    onPointerEnter={e=>setHovered(e.pointerType==='mouse')} onPointerLeave={()=>setHovered(false)}
    onPointerDown={e=>{
      if (!e.isPrimary || e.button!==0) return;
      const host=e.currentTarget.parentElement!;
      suppressClick.current=false;
      const [offsetX,offsetY]=host.style.translate.split(' ').map(value=>parseFloat(value)||0);
      drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,offsetX,offsetY:offsetY||0,moved:false};
      e.currentTarget.setPointerCapture(e.pointerId);
    }}
    onPointerMove={e=>{
      const gesture=drag.current;
      if (!gesture || gesture.id!==e.pointerId) return;
      const dx=e.clientX-gesture.x, dy=e.clientY-gesture.y;
      if (!gesture.moved && Math.hypot(dx,dy)<6) return;
      if(!gesture.moved){
        clearTap();
        if(!character()?.beginDrag?.()){suppressClick.current=true;return;}
      }
      gesture.moved=true;
      const moveX=Math.min(innerWidth-12,Math.max(12,e.clientX))-gesture.x;
      const moveY=Math.min(innerHeight-12,Math.max(12,e.clientY))-gesture.y;
      character()?.dragBy?.(moveX,moveY);
      suppressClick.current=true;
      const host=e.currentTarget.parentElement!;
      host.dataset.placed='true';
      host.style.translate=(gesture.offsetX+moveX)+'px '+(gesture.offsetY+moveY)+'px';
    }}
    onLostPointerCapture={()=>{character()?.endDrag?.();drag.current=null;}}
    onClick={e=>{if(e.detail && suppressClick.current){suppressClick.current=false;return;}unlock();
      const last=tap.current;
      clearTap();
      if(last && e.detail && Math.hypot(last.x-e.clientX,last.y-e.clientY)<32){
        character()?.backflip?.();return;
      }
      const openChat=()=>{tap.current=undefined;if(!open && className!=='lv-pilot-trigger')welcome.start(muted);show(true);input.current?.focus();};
      if(!e.detail)openChat();
      else tap.current={timer:window.setTimeout(openChat,330),x:e.clientX,y:e.clientY};
    }}>{children(open)}</button>
    {!open && hint && createPortal(<div ref={bubble} lang={language} translate="no" className="lucid-guide-answer lucid-glass-hint"><div className="lucid-guide-answer-scroll">{hint}</div></div>,document.body)}
    {open && createPortal(<>
      <div ref={panel} className="lucid-guide-panel" id="lucid-guide-form">
        <div className="lucid-guide-tools"><small>LUCID – {t(demo?'Offline':connection)}{busy?' · '+t(state):''}</small>
          <button type="button" aria-label={t(muted?"Unmute voice":"Mute voice")} aria-pressed={muted} onClick={()=>{welcome.stop();if(!muted)character()?.stopSpeech?.();lucid?.setMuted(!muted);mute(!muted);if(muted)unlock();}}>{muted?<VolumeX/>:<Volume2/>}</button>
          <button type="button" aria-label={t("Close chat")} onClick={dismiss}><X/></button></div>
        <form onSubmit={e=>{
          e.preventDefault();unlock();
          if(voice.mode==='recording' || voice.mode==='processing')voice.finish(true);
          else if(voice.mode==='off')void send(question);
        }}>
          <textarea ref={input} rows={1} aria-label={t("Question for LUCID")} placeholder={t('Ask LUCID')+' …'} maxLength={4000}
            readOnly={voice.mode!=='off'} value={question} onChange={e=>{welcome.stop();write(e.target.value);}}
            onKeyDown={e=>{if(e.key==='Enter' && !e.shiftKey && !e.nativeEvent.isComposing){e.preventDefault();e.currentTarget.form?.requestSubmit();}}}/>
          <div className="lucid-compose-actions">
          <select aria-label={t('Dictation language')} title={t('Dictation language')} disabled={voice.mode!=='off'} value={spokenLanguage ?? language}
            onChange={e=>{const next=e.target.value as Language;setSpokenLanguage(next);try{localStorage.setItem('lucid-dictation-language',next);}catch{}}}>
            {LANGUAGES.map(item=><option key={item.id} lang={item.id} value={item.id}>{item.name}</option>)}
          </select>
          <button type="button" title={t(voice.mode==='recording'?'Finish recording':'Dictate question')} aria-label={t(voice.mode==='recording'?'Finish recording':'Dictate question')}
            aria-pressed={voice.mode==='recording'} disabled={busy || lucid?.playing || voice.mode==='permission' || voice.mode==='processing'}
            onClick={()=>{if(voice.mode==='recording'){voice.finish();return;}welcome.stop();fail('');unlock();void voice.start();}}>
            {voice.mode==='recording'?<Square/>:<Mic/>}</button>
          {welcome.state==='playing' && <button type="button" aria-label={t("Stop greeting")} onClick={welcome.stop}><Square/></button>}
          {busy && <button type="button" aria-label={t("Stop reply")} onClick={cancel}><Square/></button>}
          <button type="submit" disabled={voice.queued || voice.mode==='permission' || (voice.mode==='off' && (!question.trim() || question.length>4000))} title={t("Send question")} aria-label={t("Send question")}><Send/></button></div>
        </form>
        {voice.mode!=='off' && <div className="lucid-mic-status">
          <small role="status">{t(({permission:'Allow microphone access …',recording:'Recording · stop to review or send now',processing:voice.queued?'Transcribing and sending …':'Transcribing …'})[voice.mode])}</small>
          {voice.mode==='recording' && <meter ref={voice.meter} min="0" max="1" aria-label={t('Microphone level')}/>}
        </div>}
      </div>
      {(welcome.caption||answer||busy||error||actions.length>0) && <div ref={bubble} lang={language} translate="no" className="lucid-guide-answer"><div className="lucid-guide-answer-scroll">
        {caption}
        <p aria-live="polite" aria-busy={busy}>{reply || (busy?t('LUCID is thinking …'):'')}</p>
        {error && <p role="alert">{t(error)}</p>}
        {replyLinks(reply,actions).map(a=><Link key={a.path+a.label} to={a.path} target={inFitness?'_top':undefined} onClick={close}>{t(a.label)} ↗</Link>)}
      </div></div>}
    </>,document.body)}</>;
}
