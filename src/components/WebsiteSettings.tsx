import { liveRoomEnabled } from '../hooks/watchPresence';
import {Account} from './Account';
import {accountLabels} from './accountLabels';
import { playAccent } from './experienceSound';
import { LucidDial } from './LucidDial';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Globe2, Sparkles, Check, Volume2, UserRound, ChevronRight } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { useSoundPreferences, setSoundPreferences } from './experienceSound';
import { LANGUAGES, useLanguage, translate } from '../i18n/LanguageProvider';
import type { FxPreference } from '../hooks/useFxPreference';
import { getFxQuality, subscribeFxQuality } from '../hooks/fxQuality';
import './WebsiteSettings.css';
type Props = {
  fxPreference: FxPreference;
  onFxPreferenceChange: (value: FxPreference) => void;
  intensity: number;
  onIntensityChange: (value: number) => void;
};
const qualityLabels = {high:'High', balanced:'Balanced', low:'Light'};
export function WebsiteSettings({fxPreference,onFxPreferenceChange,intensity,onIntensityChange}:Props){
  const quality = useSyncExternalStore(subscribeFxQuality, getFxQuality);
  const {language,setLanguage}=useLanguage();const t=(source:string)=>translate(source,language);
  const menu=useRef<HTMLDetailsElement>(null),trigger=useRef<HTMLElement>(null);const [burst,setBurst]=useState(0);
  const sound = useSoundPreferences();
  const [accountOpen,setAccountOpen] = useState(false);
  useEffect(()=>{
    const signIn=()=>setAccountOpen(true);
    window.addEventListener('lucid-room-login',signIn);
    return ()=>window.removeEventListener('lucid-room-login',signIn);
  },[]);
  const { key } = useLocation();
  useEffect(() => { if (menu.current) menu.current.open = false; }, [key]);
  useEffect(()=>{
    const close=(e:PointerEvent)=>{if(menu.current&&!menu.current.contains(e.target as Node))menu.current.open=false;};
    const escape=(e:KeyboardEvent)=>{if(e.key==='Escape'&&menu.current?.open){menu.current.open=false;trigger.current?.focus();}};
    document.addEventListener('pointerdown',close);document.addEventListener('keydown',escape);
    return()=>{document.removeEventListener('pointerdown',close);document.removeEventListener('keydown',escape);};
  },[]);
  const enabled=fxPreference==='on';
  return <>
    {liveRoomEnabled && <Account fx={fxPreference} intensity={intensity} open={accountOpen} onOpenChange={setAccountOpen}
      apply={prefs=>{onFxPreferenceChange(prefs.fx);onIntensityChange(prefs.intensity)}}/>}
    <details onToggle={event => { if (event.currentTarget.open) playAccent('panel'); }} className="site-settings" ref={menu}>
    <summary ref={trigger} className="site-settings__trigger" aria-label={t('Website settings')} title={t('Guide & settings')}>
      <LucidDial />
    </summary>
    <section className="site-settings__panel" aria-label={t('Guide & settings')}>
      <div className="site-settings__heading"><span>{t('Guide & settings')}</span></div>
      {liveRoomEnabled && <button className="site-settings__account" aria-haspopup="dialog" type="button" onClick={()=>{
        if(menu.current)menu.current.open=false;
        setAccountOpen(true);
      }}>
        <UserRound size={17}/>{accountLabels[language].account}<ChevronRight size={16}/>
      </button>}
      <p className="site-settings__hint">{t('Scroll or swipe through the planets. Select one to travel there.')}</p>
      <div className="site-settings__section-label"><Globe2 size={15} aria-hidden="true"/>{t('Language')}</div>
      <div className="site-settings__languages" role="group" aria-label={t('Choose your language')}>
        {LANGUAGES.map(item=><button key={item.id} type="button" lang={item.id} aria-pressed={language===item.id} onClick={()=>setLanguage(item.id)}>
          <span className="site-settings__language-code">{item.tag}</span><span>{item.name}</span>{language===item.id&&<Check size={14} aria-hidden="true"/>}
        </button>)}
      </div>
      <div className="site-settings__divider"/>
      <div className="site-settings__effects-row"><span className="site-settings__section-label"><Sparkles size={15} aria-hidden="true"/>{t('Visual effects')}</span>
        <button type="button" className="site-settings__switch" role="switch" aria-checked={enabled} aria-label={t('Visual effects')} onClick={()=>{if(!enabled&&intensity===0)onIntensityChange(100);onFxPreferenceChange(enabled?'off':'on');}}><span/></button>
      </div>
      <div className="site-settings__preview" data-enabled={enabled} style={{'--preview-power':enabled?intensity/100:0} as React.CSSProperties} aria-hidden="true">
        <div className="site-settings__nebula"/><div className="site-settings__orbit"/><Sparkles size={22}/><div className="site-settings__burst" key={burst}/>
        <span>{enabled?t('Your universe, your energy'):t('A little more calm')}</span>
      </div>
      <label className="site-settings__slider-label" htmlFor="fx-intensity"><span>{t('Intensity')}</span><output htmlFor="fx-intensity">{enabled && t(qualityLabels[quality])} {enabled?intensity:0}%</output></label>
      <input id="fx-intensity" className="site-settings__slider" type="range" min="0" max="100" step="5" value={enabled?intensity:0} aria-valuetext={`${enabled?intensity:0}%`} onChange={event=>{const value=Number(event.target.value);onIntensityChange(value);onFxPreferenceChange(value===0?'off':'on');setBurst(v=>v+1);}}/>
      <div className="site-settings__slider-ends"><span>{t('Subtle')}</span><span>{t('Cosmic')}</span></div>
      <div className="site-settings__divider"/>
      <div className="site-settings__effects-row">
        <span className="site-settings__section-label"><Volume2 size={15} aria-hidden="true"/>{t('Sound')}</span>
        <button type="button" className="site-settings__switch" role="switch" aria-checked={sound.enabled}
          aria-label={t('Sound')} onClick={() => setSoundPreferences({ enabled: !sound.enabled })}><span/></button>
      </div>
      <label className="site-settings__slider-label site-settings__volume" htmlFor="sound-volume">
        <span>{t('Music')}</span><output htmlFor="sound-volume">{sound.volume}%</output>
      </label>
      <input id="sound-volume" className="site-settings__slider" type="range" min="0" max="100" step="1"
        value={sound.volume} aria-valuetext={sound.volume+'%'}
        onChange={event => setSoundPreferences({ volume: Number(event.target.value) })}/>
      <label className="site-settings__slider-label site-settings__volume" htmlFor="sfx-volume">
        <span>{'SFX'}</span><output htmlFor="sfx-volume">{sound.sfxVolume}%</output>
      </label>
      <input id="sfx-volume" className="site-settings__slider" type="range" min="0" max="100" step="1"
        value={sound.sfxVolume} aria-valuetext={sound.sfxVolume+'%'}
        onChange={event => setSoundPreferences({ sfxVolume: Number(event.target.value) })}/>
      <nav className="site-settings__links" aria-label={t('More pages')}>
        <Link to="/#services">{t('Back to overview')}</Link><Link to="/production">{t('Portfolio')}</Link><Link to="/contact">{t('Contact')}</Link>
        <Link to="/imprint">{t('Imprint')}</Link>
        <Link to="/privacy-policy">{t('Privacy policy')}</Link>
        <button type="button" onClick={()=>window.dispatchEvent(new Event('open-cookie-settings'))}>{t('Cookie settings')}</button>
      </nav>
      <p className="site-settings__saved">{t('Your preferences are saved on this device.')}</p>
    </section>
  </details></>;
}
