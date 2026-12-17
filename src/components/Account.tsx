import {lazy, Suspense, useEffect, useState, useRef} from 'react';
import {createPortal} from 'react-dom';
import {Link} from 'react-router-dom';
import {ArrowRight, ArrowUpRight, AtSign, Camera, Check, ChevronRight, Eye, EyeOff, LayoutDashboard, LockKeyhole, LogOut, Mail, SlidersHorizontal, UserRound, Video, X} from 'lucide-react';
import {useLanguage,type Language} from '../i18n/LanguageProvider';
import {setSoundPreferences,useSoundPreferences} from './experienceSound';
import {avatarPhoto} from './avatarPhoto';
import {accountLabels} from './accountLabels';
import './Account.css';

const ControlCenter=lazy(()=>import('../control/ControlCenter'));
type Prefs={language:Language;fx:'on'|'off';intensity:number;enabled:boolean;volume:number;sfxVolume:number};
type Result={needsTag?:boolean;name:string;token?:string;prefs?:Prefs;avatar?:string};
type Props={
  fx:Prefs['fx'];intensity:number;apply:(prefs:Prefs)=>void;
  open:boolean;onOpenChange:(value:boolean)=>void;
};
const sessionKey='account-session';
const rejected=new Error('account request rejected');

function request(type:string,data={}) {
  return new Promise<Result>((resolve,reject)=>{
    const url=new URL('/live-room/socket',location.href);
    url.protocol=location.protocol==='https:'?'wss:':'ws:';
    const token=sessionStorage.getItem(sessionKey);
    const socket=new WebSocket(url);
    const timeout=setTimeout(()=>{socket.close();reject()},10000);
    socket.onopen=()=>socket.send(JSON.stringify({type,token,...data}));
    socket.onmessage=event=>{
      try {
        const result=JSON.parse(event.data);
        if(result.error) reject(rejected); else resolve(result);
      } catch { reject(); }
      socket.close();
    };
    socket.onclose=()=>{clearTimeout(timeout);reject()};
  });
}

const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
type GoogleId = {
  initialize(options:{client_id:string;auto_select:boolean;callback:(response:{credential:string})=>void}):void;
  renderButton(element:HTMLElement,options:Record<string,string>):void;
};
// Load Google Identity Services only after the visitor chooses this method.
function GoogleButton({onToken,failed}:{onToken:(value:string)=>void;failed:()=>void}){
  const element=useRef<HTMLDivElement>(null);
  const latest=useRef({onToken,failed});
  latest.current={onToken,failed};
  const {language}=useLanguage();
  useEffect(()=>{
    const target=element.current!;
    const api=()=> (window as Window & {google?:{accounts:{id:GoogleId}}}).google?.accounts.id;
    function render(){
      const id=api();
      if(!id)return latest.current.failed();
      id.initialize({client_id:clientId,auto_select:false,callback:r=>{
        if(target.isConnected)latest.current.onToken(r.credential);
      }});
      id.renderButton(target,{theme:'filled_black',shape:'pill',text:'continue_with',locale:language,width:String(Math.min(target.clientWidth,400))});
    }
    if(api()){render();return}
    const script=document.createElement('script');
    script.src='https://accounts.google.com/gsi/client';
    script.async=true;
    script.onload=render;
    script.onerror=()=>latest.current.failed();
    document.head.appendChild(script);
    return ()=>{script.onload=null;script.onerror=null;script.remove()};
  },[language]);
  return <div ref={element} className="account-google" data-loading={accountLabels[language].loading}/>;
}

function Portrait({avatar,name}:{avatar?:string;name:string}){
  return <span className="account-portrait" aria-hidden="true">
    {avatar?<img alt="" src={avatar}/>:name?name.charAt(0).toUpperCase():<UserRound/>}
  </span>;
}

export function Account({fx,intensity,apply,open,onOpenChange}:Props){
  const {language,setLanguage}=useLanguage();
  const t=accountLabels[language];
  const sound=useSoundPreferences();
  const dialog=useRef<HTMLDialogElement>(null);
  const button=useRef<HTMLButtonElement>(null);
  const [center,showCenter]=useState(false);
  const [profile,setProfile]=useState<Result>();
  const [photo,preview]=useState<string>();
  const [register,setRegister]=useState(false);
  const [reveal,setReveal]=useState(false);
  const [google,setGoogle]=useState(false);
  const [credential,setCredential]=useState('');
  const [busy,setBusy]=useState(false);
  const [status,setStatus]=useState<keyof typeof t>();
  const name=profile?.name??'';
  const creating=register||!!credential;
  const title=name?t.account:credential?t.choose:register?t.create:t.signIn;

  function reset(){
    setCredential('');setGoogle(false);setRegister(false);setReveal(false);preview(undefined);setStatus(undefined);
  }
  function close(){
    if(busy)return;
    reset();showCenter(false);onOpenChange(false);
  }
  function expire(){
    sessionStorage.removeItem(sessionKey);
    setProfile(undefined);reset();setStatus('expired');
  }
  useEffect(()=>{
    if(!open)return;
    const node=dialog.current!;
    node.showModal();
    return ()=>{node.close();button.current?.focus({preventScroll:true})};
  },[open]);

  useEffect(()=>{
    let current=true;
    if((!open&&profile)||!sessionStorage.getItem(sessionKey))return;
    if(open)setBusy(true);
    request('profile').then(result=>{
      if(current)setProfile(result);
    }).catch(error=>{
      if(!current)return;
      if(error===rejected)expire();
      else if(open)setStatus('error');
    }).finally(()=>{if(current)setBusy(false)});
    return ()=>{current=false};
  },[open]);

  async function submit(type:string,data:{avatar?:string;credential?:string;[key:string]:unknown}={}){
    setBusy(true);setStatus(undefined);
    try {
      const result=await request(type,data);
      if(result.needsTag){
        setCredential(data.credential!);
        setReveal(false);
        return;
      }
      reset();
      if(type==='logout'){
        sessionStorage.removeItem(sessionKey);
        setProfile(undefined);
      } else if(type==='save')setStatus('saved');
      else if(type==='avatar'){
        setProfile(result);setStatus('photoSaved');
      } else {
        sessionStorage.setItem(sessionKey,result.token!);
        setProfile(result);
        if(result.prefs){
          const {language,enabled,volume,sfxVolume}=result.prefs;
          setLanguage(language);setSoundPreferences({enabled,volume,sfxVolume});apply(result.prefs);
        } else await request('save',{prefs:{language,fx,intensity,...sound}});
      }
      window.dispatchEvent(new Event('account-changed'));
    } catch (error) {
      if(error===rejected&&name)expire();
      else setStatus('error');
    } finally {setBusy(false)}
  }
  async function prepare(file:File){
    setStatus(undefined);setBusy(true);
    try {preview(await avatarPhoto(file))}
    catch {setStatus('photoError')}
    finally {setBusy(false)}
  }

  return <>
    <button className="header-account" type="button" ref={button} aria-label={name?'@'+name:t.account}
      aria-haspopup="dialog" aria-expanded={open} title={name?'@'+name:t.signIn+' · '+t.create} onClick={()=>onOpenChange(true)}>
      <Portrait avatar={profile?.avatar} name={name}/><span>{name?'@'+name:t.account}</span>
    </button>
    {open&&createPortal(<dialog className="account-dialog" ref={dialog} aria-labelledby="account-title"
      onKeyDown={e=>e.stopPropagation()} onWheel={e=>e.stopPropagation()} onPointerDown={e=>e.stopPropagation()}
      onCancel={e=>{if(e.target===e.currentTarget){e.preventDefault();close()}}} onClick={e=>{if(e.target===e.currentTarget)close()}}>
      <div className="account-body">
        <div className="account-heading">
          <div className="account-wordmark"><span aria-hidden="true"><UserRound size={17}/></span>LUCIDVERSE</div>
          <button type="button" className="account-close" aria-label={t.close} onClick={close} disabled={busy}><X size={19}/></button>
        </div>
        <h2 id="account-title">{title}</h2>
        {name?<div className="account-profile">
          <div className="account-identity">
            <Portrait avatar={photo??profile?.avatar} name={name}/>
            <div>
              <strong>{'@'+name}</strong>
              {photo!==undefined?<div className="account-photo-actions">
                <button disabled={busy} onClick={()=>submit('avatar',{avatar:photo})}><Check size={15}/>{photo?t.savePhoto:t.remove}</button>
                <button disabled={busy} onClick={()=>preview(undefined)}>{t.cancel}</button>
              </div>:<div className="account-photo-actions">
                <label><Camera size={15}/>{profile?.avatar?t.change:t.add}
                  <input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={event=>{
                    const file=event.target.files?.[0];
                    event.target.value='';
                    if(file)prepare(file);
                  }}/>
                </label>
                {profile?.avatar&&<button disabled={busy} onClick={()=>{preview('');setStatus(undefined)}}>{t.remove}</button>}
              </div>}
            </div>
          </div>
          {name==='louislucid'&&<>
            <button type="button" className="account-action account-primary" disabled={busy} onClick={()=>showCenter(true)}>
              <LayoutDashboard size={18}/> Control Center <ChevronRight size={18}/>
            </button>
            {center&&<Suspense fallback={<span>{t.loading}</span>}><ControlCenter close={()=>showCenter(false)}/></Suspense>}
            <Link className="account-action" onClick={e=>{if(busy)e.preventDefault();else close()}} to="/about/live#host"><Video size={18}/>{t.room}<ArrowUpRight size={18}/></Link>
          </>}
          <button type="button" className="account-action" disabled={busy} onClick={()=>submit('save',{prefs:{language,fx,intensity,...sound}})}><SlidersHorizontal size={17}/>{t.save}</button>
          <button type="button" className="account-logout" disabled={busy} onClick={()=>submit('logout')}><LogOut size={15}/>{t.logout}</button>
        </div>:<>
          <div className="account-switch">
            {!credential&&(register?t.member:t.newHere)}
            <button type="button" disabled={busy} onClick={()=>{reset();setRegister(!creating)}}>{creating?t.signIn:t.create}</button>
          </div>
          {clientId&&!credential&&<>
            {google?<GoogleButton failed={()=>{setGoogle(false);setStatus('googleError')}}
              onToken={credential=>{if(!busy)submit('google',{credential})}}/>:
              <button type="button" className="account-action account-provider" disabled={busy} onClick={()=>{setStatus(undefined);setGoogle(true)}}>
                {t.google}<ChevronRight size={17}/>
              </button>}
            <div className="account-divider">{t.alternate}</div>
          </>}
          <form key={credential?'tag':register?'register':'login'} onSubmit={event=>{
            event.preventDefault();
            if(busy)return;
            const fields=new FormData(event.currentTarget);
            const username=String(fields.get('username')).trim();
            if(credential){submit('google',{credential,username});return}
            const password=fields.get('password');
            if(register&&password!==fields.get('confirm')){setStatus('mismatch');return}
            submit(register?'register':'signin',{username,password,email:fields.get('email')});
          }}>
            <label>{creating?t.tag:t.identity}
              <span><AtSign size={17}/><input name="username" required autoCapitalize="none" spellCheck={false} autoComplete="username"
                placeholder={creating?'alex.studio':'alex@example.com'} maxLength={creating?33:254}
                pattern={creating?'@?[a-zA-Z0-9_.\\-]{3,32}':undefined} title={creating?t.tagHint:undefined}/></span>
            </label>
            {!credential&&<>
              {register&&<label>{t.email}<span><Mail size={17}/><input required type="email" name="email" autoComplete="email" maxLength={254} placeholder="alex@example.com"/></span></label>}
              <label>{t.password}
                <span><LockKeyhole size={17}/>
                  <input required name="password" type={reveal?'text':'password'} minLength={register?12:1} maxLength={256}
                    placeholder={register?t.min:'••••••••••••'} autoComplete={register?'new-password':'current-password'}/>
                  <button type="button" aria-label={reveal?t.hide:t.reveal} onClick={()=>setReveal(!reveal)}>{reveal?<EyeOff size={17}/>:<Eye size={17}/>}</button>
                </span>
              </label>
              {register&&<label>{t.confirm}<span><LockKeyhole size={17}/><input required name="confirm" type={reveal?'text':'password'} minLength={12} maxLength={256} placeholder="••••••••••••" autoComplete="new-password"/></span></label>}
            </>}
            <button className="account-action account-primary" disabled={busy}>{busy?t.loading:creating?t.create:t.signIn}<ArrowRight size={17}/></button>
          </form>
        </>}
        {status&&<div className="account-status" role="status">{t[status]}</div>}
      </div>
    </dialog>,document.body)}
  </>;
}
