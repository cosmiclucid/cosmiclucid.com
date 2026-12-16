import {lazy,Suspense,useEffect,useState,useRef} from 'react';
import {Link} from 'react-router-dom';
import {useLanguage,type Language} from '../i18n/LanguageProvider';
import {setSoundPreferences,useSoundPreferences} from './experienceSound';

const ControlCenter=lazy(()=>import('../control/ControlCenter'));
const labels={
 en:['Account','Sign in','Create account','Username','Password','Email','Sign out','Open my room','Check your details or try again later.','12 characters minimum','Preferences saved','Save preferences'],
 de:['Konto','Anmelden','Konto erstellen','Nutzername','Passwort','E-Mail','Abmelden','Meinen Raum betreten','Prüfe deine Angaben oder versuche es später erneut.','Mindestens 12 Zeichen','Einstellungen gespeichert','Einstellungen speichern'],
 es:['Cuenta','Iniciar sesión','Crear cuenta','Usuario','Contraseña','Correo','Cerrar sesión','Abrir mi sala','Revisa tus datos o inténtalo más tarde.','Mínimo 12 caracteres','Preferencias guardadas','Guardar preferencias'],
 ru:['Аккаунт','Войти','Регистрация','Имя пользователя','Пароль','Почта','Выйти','Открыть комнату','Проверь данные или попробуй позже.','Минимум 12 символов','Настройки сохранены','Сохранить настройки']
};
type Prefs={language:Language;fx:'on'|'off';intensity:number;enabled:boolean;volume:number;sfxVolume:number};
type Result={needsTag?:boolean;name:string;token?:string;prefs?:Prefs};
function request(type:string,data={}) {
  return new Promise<Result>((resolve,reject)=>{
    const url=new URL('/live-room/socket',location.href);
    url.protocol=location.protocol==='https:'?'wss:':'ws:';
    const socket=new WebSocket(url);
    const timeout=setTimeout(()=>{socket.close();reject()},10000);
    socket.onopen=()=>socket.send(JSON.stringify({type,token:sessionStorage.getItem('account-session'),...data}));
    socket.onmessage=event=>{
      const result=JSON.parse(event.data);
      if(result.error) reject(); else resolve(result);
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
function GoogleButton({onToken,failed}:{onToken:(value:string)=>void;failed:()=>void}){
  const element=useRef<HTMLDivElement>(null);
  const latest=useRef({onToken,failed});
  latest.current={onToken,failed};
  useEffect(()=>{
    const target=element.current!;
    const api=()=> (window as Window & {google?:{accounts:{id:GoogleId}}}).google?.accounts.id;
    function render(){
      const id=api();
      if(!id)return latest.current.failed();
      id.initialize({client_id:clientId,auto_select:false,callback:r=>{
        if(target.isConnected)latest.current.onToken(r.credential);
      }});
      id.renderButton(target,{theme:'filled_black',shape:'pill',text:'continue_with'});
    }
    if(api()){render();return}
    const script=document.createElement('script');
    script.src='https://accounts.google.com/gsi/client';
    script.async=true;
    script.onload=render;
    script.onerror=()=>latest.current.failed();
    document.head.appendChild(script);
    return ()=>{script.onload=null;script.onerror=null;script.remove()};
  },[]);
  return <div ref={element}/>;
}
export function Account({fx,intensity,apply}:{fx:'on'|'off';intensity:number;apply:(prefs:Prefs)=>void}){
  const {language,setLanguage}=useLanguage();
  const t=labels[language];
  const sound=useSoundPreferences();
  const [center,showCenter]=useState(false);
  const [name,setName]=useState('');
  const [register,setRegister]=useState(false);
  const [google,setGoogle]=useState(false);
  const [credential,setCredential]=useState('');
  const [busy,setBusy]=useState(false);
  const [status,setStatus]=useState(0);
  useEffect(()=>{
    let current=true;
    if(sessionStorage.getItem('account-session')) request('profile').then(result=>{
      if(current)setName(result.name);
    }).catch(()=>{if(current)setStatus(8)});
    return ()=>{current=false};
  },[]);
  async function submit(type:string,data={}){
    setBusy(true);setStatus(0);
    try {
      const result=await request(type,data);
      if(result.needsTag){
        setCredential((data as {credential:string}).credential);
        return;
      }
      setCredential('');setGoogle(false);setRegister(false);
      if(type==='logout'){
        sessionStorage.removeItem('account-session');
        setName('');
      } else if(type==='save') setStatus(10);
      else {
        sessionStorage.setItem('account-session',result.token!);
        setName(result.name);
        if(result.prefs){
          const {language,enabled,volume,sfxVolume}=result.prefs;
          setLanguage(language);setSoundPreferences({enabled,volume,sfxVolume});apply(result.prefs);
        } else await request('save',{prefs:{language,fx,intensity,...sound}});
      }
      window.dispatchEvent(new Event('account-changed'));
    } catch {setStatus(8)} finally {setBusy(false)}
  }
  return <details className="lucid-account">
    <summary>{name ? `@${name}` : t[0]}</summary>
    {name ? <>
      {name==='louislucid' && <>
        <button onClick={()=>showCenter(true)}>✦ Control Center</button>
        {center && <Suspense fallback={<span>…</span>}><ControlCenter close={()=>showCenter(false)}/></Suspense>}
      </>}
      {name==='louislucid' && <Link to="/about/live#host">{t[7]} ↗</Link>}
      <button disabled={busy} onClick={()=>submit('save',{prefs:{language,fx,intensity,...sound}})}>{t[11]}</button>
      <button disabled={busy} onClick={()=>submit('logout')}>{t[6]}</button>
    </> : <form onSubmit={event=>{
      event.preventDefault();
      if(busy)return;
      const fields=Object.fromEntries(new FormData(event.currentTarget));
      if(credential)submit('google',{credential,username:fields.username});
      else submit(register?'register':'signin',fields);
    }}>
      <label>{register || credential ? '@Tag' : '@Tag / '+t[5]}
        <input name="username" required autoCapitalize="none" spellCheck={false} autoComplete="username"
          placeholder={register || credential ? 'alex.studio' : '@alex.studio'}
          pattern={register || credential ? '@?[a-zA-Z0-9_.\\-]{3,32}' : undefined} />
      </label>
      {credential ? <>
        <button disabled={busy}>{t[2]}</button>
        <button type="button" disabled={busy} onClick={()=>{setCredential('');setStatus(0)}}>← {t[1]}</button>
      </> : <>
      {register && <label>{t[5]}<input required type="email" name="email" autoComplete="email"/></label>}
      <label>{t[4]}<input required name="password" type="password" minLength={register?12:1} maxLength={256} placeholder={register?t[9]:''} autoComplete={register?'new-password':'current-password'}/></label>
      <button disabled={busy}>{t[register?2:1]}</button>
      <button disabled={busy} type="button" onClick={()=>{setRegister(!register);setStatus(0)}}>{t[register?1:2]}</button>
      {clientId && (google ? <GoogleButton failed={()=>{setGoogle(false);setStatus(8)}}
        onToken={credential=>{if(!busy)submit('google',{credential})}}/> :
        <button type="button" disabled={busy} onClick={()=>setGoogle(true)}>Google · {t[1]}</button>)}
      </>}
    </form>}
    {status>0 && <p role="status">{t[status]}</p>}
  </details>
}
