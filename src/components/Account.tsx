import {useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import {useLanguage,type Language} from '../i18n/LanguageProvider';
import {setSoundPreferences,useSoundPreferences} from './experienceSound';

const labels={
 en:['Account','Sign in','Create account','Username','Password','Email','Sign out','Open my room','Check your details or try again later.','12 characters minimum','Preferences saved','Save preferences'],
 de:['Konto','Anmelden','Konto erstellen','Nutzername','Passwort','E-Mail','Abmelden','Meinen Raum betreten','Prüfe deine Angaben oder versuche es später erneut.','Mindestens 12 Zeichen','Einstellungen gespeichert','Einstellungen speichern'],
 es:['Cuenta','Iniciar sesión','Crear cuenta','Usuario','Contraseña','Correo','Cerrar sesión','Abrir mi sala','Revisa tus datos o inténtalo más tarde.','Mínimo 12 caracteres','Preferencias guardadas','Guardar preferencias'],
 ru:['Аккаунт','Войти','Регистрация','Имя пользователя','Пароль','Почта','Выйти','Открыть комнату','Проверь данные или попробуй позже.','Минимум 12 символов','Настройки сохранены','Сохранить настройки']
};
type Prefs={language:Language;fx:'on'|'off';intensity:number;enabled:boolean;volume:number;sfxVolume:number};
type Result={name:string;token?:string;prefs?:Prefs};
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
export function Account({fx,intensity,apply}:{fx:'on'|'off';intensity:number;apply:(prefs:Prefs)=>void}){
  const {language,setLanguage}=useLanguage();
  const t=labels[language];
  const sound=useSoundPreferences();
  const [name,setName]=useState('');
  const [register,setRegister]=useState(false);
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
    <summary>{name || t[0]}</summary>
    {name ? <>
      {name==='louislucid' && <Link to="/about/live#host">{t[7]} ↗</Link>}
      <button disabled={busy} onClick={()=>submit('save',{prefs:{language,fx,intensity,...sound}})}>{t[11]}</button>
      <button disabled={busy} onClick={()=>submit('logout')}>{t[6]}</button>
    </> : <form onSubmit={event=>{
      event.preventDefault();
      submit(register?'register':'signin',Object.fromEntries(new FormData(event.currentTarget)));
    }}>
      <label>{t[3]}<input name="username" required autoComplete="username" pattern="[a-zA-Z0-9_.\-]{3,32}" /></label>
      {register && <label>{t[5]}<input required type="email" name="email" autoComplete="email"/></label>}
      <label>{t[4]}<input required name="password" type="password" minLength={register?12:1} maxLength={256} placeholder={register?t[9]:''} autoComplete={register?'new-password':'current-password'}/></label>
      <button disabled={busy}>{t[register?2:1]}</button>
      <button disabled={busy} type="button" onClick={()=>{setRegister(!register);setStatus(0)}}>{t[register?1:2]}</button>
    </form>}
    {status>0 && <p role="status">{t[status]}</p>}
  </details>
}
