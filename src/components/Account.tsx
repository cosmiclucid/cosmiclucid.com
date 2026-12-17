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
type Result={needsLink?:boolean;email?:string;googleLinked?:boolean;ok?:boolean;unavailable?:boolean;googleOnly?:boolean;needsTag?:boolean;name:string;token?:string;prefs?:Prefs;avatar?:string};
type Props={
  fx:Prefs['fx'];intensity:number;apply:(prefs:Prefs)=>void;
  open:boolean;onOpenChange:(value:boolean)=>void;
};
const sessionKey='account-session';
function tagHint(value:string){
  if(/\s/.test(value))return 'noSpaces';
  if(/[^a-zA-Z0-9_.-]/.test(value)||value.length>32)return 'tagInvalid';
  if(['louislucid','louis','admin','louiskuschnir'].includes(value.toLowerCase()))return 'tagReserved';
}
const validNewPassword=(value:FormDataEntryValue|null)=>typeof value==='string' &&
  value.length<=256 && Array.from(value).length>=12 && /[\p{P}\p{S}]/u.test(value);
const issueCodes=['tagInvalid','tagReserved','tagTaken','emailTaken','passwordInvalid','emailInvalid','googleError','linkFailed','badLogin','rateLimit'] as const;
type Issue=typeof issueCodes[number];
class AccountError extends Error {
  code?:Issue;
  constructor(code?:string){
    super('Account request rejected');
    this.code=issueCodes.find(value=>value===code);
  }
}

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
        if(result.error) reject(new AccountError(result.code)); else resolve(result);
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
// Initialize GIS once, on opening the sign-in form. The iframe is the only Google button.
let googleReady:Promise<GoogleId>|undefined;
let receiveGoogleToken:((credential:string)=>void)|undefined;
function loadGoogle(){
  if(googleReady)return googleReady;
  googleReady=new Promise<GoogleId>((resolve,reject)=>{
    const api=()=> (window as Window & {google?:{accounts:{id?:GoogleId}}}).google?.accounts?.id;
    const script=document.createElement('script');
    const timeout=setTimeout(failed,12000);
    function failed(){
      clearTimeout(timeout);
      script.remove();
      script.onload=script.onerror=null;
      reject(new Error('Google unavailable'));
    }
    function initialize(){
      const id=api();
      if(!id)return failed();
      clearTimeout(timeout);
      try {
        id.initialize({client_id:clientId,auto_select:false,callback:r=>receiveGoogleToken?.(r.credential)});
        resolve(id);
      } catch {failed()}
    }
    if(api())return initialize();
    script.src='https://accounts.google.com/gsi/client';
    script.async=true;
    script.onload=initialize;
    script.onerror=failed;
    document.head.appendChild(script);
  }).catch(error=>{googleReady=undefined;throw error});
  return googleReady;
}

function GoogleButton({onToken}:{onToken:(value:string)=>void}){
  const element=useRef<HTMLDivElement>(null);
  const latest=useRef(onToken);
  latest.current=onToken;
  const {language}=useLanguage();
  const t=accountLabels[language];
  const [unavailable,fail]=useState(false);
  useEffect(()=>{
    if(unavailable)return;
    const target=element.current!;
    const receive=(credential:string)=>latest.current(credential);
    let active=true;
    let observer:ResizeObserver|undefined;
    loadGoogle().then(id=>{
      if(!active)return;
      receiveGoogleToken=receive;
      // The parent dialog can still be closed when the cached SDK resolves.
      let width=0;
      observer=new ResizeObserver(()=>{
        const next=Math.min(target.clientWidth,400);
        if(!active||!next||next===width)return;
        width=next;
        target.replaceChildren();
        try {
          id.renderButton(target,{theme:'filled_black',shape:'pill',text:'continue_with',locale:language,width:String(width)});
        } catch {fail(true)}
      });
      observer.observe(target);
    }).catch(()=>{if(active)fail(true)});
    return ()=>{
      active=false;
      observer?.disconnect();
      if(receiveGoogleToken===receive)receiveGoogleToken=undefined;
      target.replaceChildren();
    };
  },[language,unavailable]);
  if(unavailable)return <div className="account-switch account-google-error" role="status">{t.googleError}
    <button type="button" onClick={()=>fail(false)}>{t.retry}</button>
  </div>;
  return <div ref={element} className="account-google" data-loading={t.loading} aria-label={t.google}/>;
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
  const [registrationEmail,setRegistrationEmail]=useState('');
  const [register,setRegister]=useState(false);
  const [reveal,setReveal]=useState(false);
  const [link,setLink]=useState<{name:string;email:string}>();
  const [tag,setTag]=useState('');
  const [credential,setCredential]=useState('');
  const [busy,setBusy]=useState(false);
  const [status,setStatus]=useState<keyof typeof t>();
  const name=profile?.name??'';
  const isOwner=name==='louislucid';
  const tagClass=isOwner?'account-tag owner-tag':'account-tag';
  const creating=!link&&(register||!!credential);
  const tagIssue=creating&&(status==='tagInvalid'||status==='tagTaken'||status==='tagReserved'||status==='noSpaces') ? status:undefined;
  const [mode,setMode]=useState<'change'|'forgot'|'code'>();
  const [email,setEmail]=useState('');
  const [resend,setResend]=useState(0);
  useEffect(()=>{
    if(!resend)return;
    const timer=setTimeout(()=>setResend(resend-1),1000);
    return ()=>clearTimeout(timer);
  },[resend]);
  const title=mode==='change'?t.changePass:mode?t.resetPass:name?t.account:link?t.linkTitle:(credential||registrationEmail)?t.choose:register?t.create:t.signIn;

  async function passwordSubmit(form:HTMLFormElement){
    if(busy)return;
    const data=new FormData(form);
    const password=data.get('password'),next=data.get('next');
    if(mode!=='forgot'&&!validNewPassword(next))return setStatus('passwordInvalid');
    if(next && next!==data.get('confirm'))return setStatus('mismatch');
    if(next && next===password)return setStatus('different');
    setBusy(true);setStatus(undefined);
    try {
      if(mode==='forgot'){
        const address=String(data.get('email')).trim();
        const result=await request('forgot-password',{email:address});
        if(!result.ok)return setStatus('unavailable');
        setEmail(address);setResend(60);setMode('code');
      }else{
        const result=mode==='change' ? await request('profile-password',{password,next})
          : await request('reset-password',{email,code:data.get('code'),next});
        if(!result.ok)throw new AccountError();
        sessionStorage.removeItem(sessionKey);
        setProfile(undefined);reset();setStatus('changed');
        window.dispatchEvent(new Event('account-changed'));
      }
    }catch(error){
      setStatus(error instanceof AccountError ? error.code??(mode==='change'?'wrong':'invalid') : 'offline');
    }finally{setBusy(false)}
  }
  function reset(){
    setRegistrationEmail('');setMode(undefined);setEmail('');setResend(0);
    setCredential('');setLink(undefined);setTag('');setRegister(false);setReveal(false);preview(undefined);setStatus(undefined);
  }
  function close(){
    if(busy)return;
    reset();showCenter(false);onOpenChange(false);
  }
  function expire(){
    sessionStorage.removeItem(sessionKey);
    setProfile(undefined);reset();setStatus('expired');
    window.dispatchEvent(new Event('account-changed'));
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
      if(error instanceof AccountError)expire();
      else if(open)setStatus('error');
    }).finally(()=>{if(current)setBusy(false)});
    return ()=>{current=false};
  },[open]);

  async function submit(type:string,data:{avatar?:string;credential?:string;[key:string]:unknown}={}){
    setBusy(true);setStatus(undefined);
    try {
      const result=await request(type,data);
      if(result.needsTag||result.needsLink){
        setLink(result.needsLink?{name:result.name,email:result.email??''}:undefined);
        setRegister(false);
        setTag('');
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
      if(result.token && window.location.pathname==='/about/live' &&
         (new URLSearchParams(window.location.hash.slice(1)).has('invite') ||
          (window.location.hash==='#host' && result.name==='louislucid'))){
        onOpenChange(false);
      }
    } catch (error) {
      if(!(error instanceof AccountError))return setStatus('offline');
      if(name)return expire();
      const issue=error.code??(type==='signin'?'badLogin':type==='google'?'googleError':'error');
      if(issue==='googleError' || (issue==='emailTaken'&&credential))reset();
      setStatus(issue);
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
      <Portrait avatar={profile?.avatar} name={name}/><span className={name?tagClass:undefined}>{name?'@'+name:t.account}</span>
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
        {mode?<form autoComplete="off" key={mode} onSubmit={event=>{event.preventDefault();passwordSubmit(event.currentTarget)}}>
          {mode==='forgot'?<label>{t.email}<span><Mail size={17}/><input autoFocus required type="email" defaultValue={email} name="email" autoComplete="off" maxLength={254}/></span></label>:<>
            {mode==='code'?<>
              <p className="account-status" role="status">{t.sent}</p>
              <label>{t.code}<span><Mail size={17}/><input autoFocus required name="code" inputMode="numeric" pattern="[0-9]{10}" maxLength={10} autoComplete="one-time-code"/></span></label>
            </>:<label>{t.current}<span><LockKeyhole size={17}/><input autoFocus required name="password" type="password" autoComplete="off" maxLength={256}/></span></label>}
            <label>{t.next}<span><LockKeyhole size={17}/><input required name="next" aria-describedby="new-password-help" type={reveal?'text':'password'} autoComplete="new-password" minLength={12} maxLength={256}/>
              <button type="button" aria-label={reveal?t.hide:t.reveal} onClick={()=>setReveal(!reveal)}>{reveal?<EyeOff size={17}/>:<Eye size={17}/>}</button>
            </span></label>
            <p className="account-help" id="new-password-help">{t.passwordInvalid}</p>
            <label>{t.confirm}<span><LockKeyhole size={17}/><input required name="confirm" type={reveal?'text':'password'} autoComplete="new-password" minLength={12} maxLength={256}/></span></label>
          </>}
          <button className="account-action account-primary" disabled={busy}>{busy?t.loading:mode==='forgot'?t.sendCode:title}<ArrowRight size={17}/></button>
          <div className="account-switch">
            <button type="button" disabled={busy} onClick={reset}>{t.cancel}</button>
            {mode!=='forgot'&&<button type="button" disabled={busy||resend>0} onClick={()=>{setStatus(undefined);setReveal(false);setMode('forgot')}}>{mode==='code'?t.sendCode:t.forgot}{resend>0?' ('+resend+' s)':''}</button>}
          </div>
        </form>:name?<div className="account-profile">
          <div className="account-identity">
            <Portrait avatar={photo??profile?.avatar} name={name}/>
            <div>
              <strong className={tagClass}>{'@'+name}</strong>
              {profile?.googleLinked&&<span className="account-linked"><Check size={14}/>{t.linked}</span>}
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
          {isOwner&&<>
            <button type="button" className="account-action account-primary" disabled={busy} onClick={()=>showCenter(true)}>
              <LayoutDashboard size={18}/> Control Center <ChevronRight size={18}/>
            </button>
            {center&&<Suspense fallback={<span>{t.loading}</span>}><ControlCenter close={()=>showCenter(false)}/></Suspense>}
            <Link className="account-action" onClick={e=>{if(busy)e.preventDefault();else {
              close();
              window.dispatchEvent(new Event('lucid-host-request'));
            }}} to="/about/live#host"><Video size={18}/>{t.room}<ArrowUpRight size={18}/></Link>
          </>}
          <button type="button" className="account-action" disabled={busy} onClick={()=>submit('save',{prefs:{language,fx,intensity,...sound}})}><SlidersHorizontal size={17}/>{t.save}</button>
          {profile?.googleOnly?<p className="account-status">{t.googleOnly}</p>:
            <button type="button" className="account-action" disabled={busy} onClick={()=>{reset();setMode('change')}}><LockKeyhole size={17}/>{t.changePass}</button>}
          <button type="button" className="account-logout" disabled={busy} onClick={()=>submit('logout')}><LogOut size={15}/>{t.logout}</button>
        </div>:<>
          {registrationEmail?<div className="account-switch">
            <span>{registrationEmail}</span>
            <button type="button" disabled={busy} onClick={()=>{setRegistrationEmail('');setStatus(undefined);setReveal(false)}}>{t.editEmail}</button>
          </div>:credential?<div className="account-switch">
            <button type="button" disabled={busy} onClick={reset}>{t.back}</button>
          </div>:<>
            <div className="account-switch">
              {register?t.member:t.newHere}
              <button type="button" disabled={busy} onClick={()=>{reset();setRegister(!register)}}>{register?t.signIn:t.create}</button>
            </div>
            {clientId&&<>
              <GoogleButton onToken={credential=>{if(!busy)submit('google',{credential})}}/>
              <div className="account-divider">{t.alternate}</div>
            </>}
          </>}
          {register&&!registrationEmail?<form autoComplete="off" key="registration-email" onSubmit={event=>{
            event.preventDefault();
            const address=String(new FormData(event.currentTarget).get('email')).trim();
            if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)){setStatus('emailInvalid');return}
            setEmail(address);setRegistrationEmail(address);setStatus(undefined);
          }}>
            <label>{t.email}<span><Mail size={17}/><input autoFocus required type="email" name="email" defaultValue={email} autoComplete="off" maxLength={254}/></span></label>
            <button className="account-action account-primary" disabled={busy}>{t.continueLabel}<ArrowRight size={17}/></button>
          </form>:<form autoComplete="off" key={link?'link':credential?'tag':register?'register':'login'} onSubmit={event=>{
            event.preventDefault();
            if(busy)return;
            const fields=new FormData(event.currentTarget);
            const password=fields.get('password');
            if(link){submit('google',{credential,password});return}
            const username=String(fields.get('username')).trim();
            if(creating&&(tagHint(tag)||tag.length<3)){
              setStatus(tagHint(tag)??'tagInvalid');
              event.currentTarget.querySelector<HTMLInputElement>('[name="username"]')?.focus();
              return;
            }
            if(credential){submit('google',{credential,username});return}
            if(register&&!validNewPassword(password))return setStatus('passwordInvalid');
            if(register&&password!==fields.get('confirm')){setStatus('mismatch');return}
            submit(register?'register':'signin',{username,password,email:fields.get('email')});
          }}>
            {link?<div className="account-link-info">
              <strong>@{link.name}</strong>
              <span>{link.email}</span>
              <p>{t.linkInfo}</p>
              <input name="username" type="hidden" autoComplete="off" value={link.email}/>
            </div>:creating?<div>
              <label>{t.tag}
                <span><AtSign size={17}/><input name="username" required autoFocus={!!credential||!!registrationEmail} autoCapitalize="none" spellCheck={false}
                  autoComplete="off" value={tag} maxLength={33} aria-describedby="account-tag-help"
                  aria-invalid={!!tagIssue} onChange={event=>{
                    const value=event.currentTarget.value.replace(/^@/,'');
                    setTag(value);
                    setStatus(tagHint(value));
                  }}/></span>
              </label>
              <p id="account-tag-help" className="account-help" data-invalid={!!tagIssue} aria-live="polite">
                {tagIssue?t[tagIssue]:t.tagInvalid}
              </p>
            </div>:<label>{t.identity}
              <span><AtSign size={17}/><input type="text" name="username" required autoCapitalize="none" spellCheck={false} autoComplete="off"
                maxLength={254}/></span>
            </label>}
            {(!credential||link)&&<>
              {register&&<input type="hidden" name="email" value={registrationEmail}/>}
              <label>{link?t.current:t.password}
                <span><LockKeyhole size={17}/>
                  <input required name="password" aria-describedby={register?"new-password-help":undefined} autoFocus={!!link} type={reveal?'text':'password'} minLength={register?12:1} maxLength={256}
                    autoComplete={register?'new-password':'off'}/>
                  <button type="button" aria-label={reveal?t.hide:t.reveal} onClick={()=>setReveal(!reveal)}>{reveal?<EyeOff size={17}/>:<Eye size={17}/>}</button>
                </span>
              </label>
              {register&&<p className="account-help" id="new-password-help">{t.passwordInvalid}</p>}
              {register&&<label>{t.confirm}<span><LockKeyhole size={17}/><input required name="confirm" type={reveal?'text':'password'} minLength={12} maxLength={256} autoComplete="new-password"/></span></label>}
            </>}
            {(!creating||status==='emailTaken')&&<div className="account-switch account-forgot">
              <button type="button" disabled={busy} onClick={event=>{
                const data=new FormData(event.currentTarget.form!);
                const address=link?.email??String(data.get('email')??data.get('username')??'').trim();
                reset();setEmail(address.includes('@')&&!address.startsWith('@')?address:'');setMode('forgot');
              }}>{t.forgot}</button>
            </div>}
            <button className="account-action account-primary" disabled={busy}>{busy?t.loading:link?t.linkSubmit:creating?t.create:t.signIn}<ArrowRight size={17}/></button>
          </form>}
        </>}
        {status&&!tagIssue&&<div className="account-status" data-success={['changed','saved','photoSaved'].includes(status)} role="status">{t[status]}</div>}
      </div>
    </dialog>,document.body)}
  </>;
}
