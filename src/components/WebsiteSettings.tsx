import { useEffect, useRef, useState } from 'react';
import { Settings2, Globe2, Sparkles, Check, ChevronDown } from 'lucide-react';
import { LANGUAGES, useLanguage, translate } from '../i18n/LanguageProvider';
import type { FxPreference } from '../hooks/useFxPreference';
import './WebsiteSettings.css';
type Props={fxPreference:FxPreference;onFxPreferenceChange:(value:FxPreference)=>void;intensity:number;onIntensityChange:(value:number)=>void};
export function WebsiteSettings({fxPreference,onFxPreferenceChange,intensity,onIntensityChange}:Props){
  const {language,setLanguage}=useLanguage();const t=(source:string)=>translate(source,language);
  const menu=useRef<HTMLDetailsElement>(null),trigger=useRef<HTMLElement>(null);const [burst,setBurst]=useState(0);
  useEffect(()=>{
    const close=(e:PointerEvent)=>{if(menu.current&&!menu.current.contains(e.target as Node))menu.current.open=false;};
    const escape=(e:KeyboardEvent)=>{if(e.key==='Escape'&&menu.current?.open){menu.current.open=false;trigger.current?.focus();}};
    document.addEventListener('pointerdown',close);document.addEventListener('keydown',escape);
    return()=>{document.removeEventListener('pointerdown',close);document.removeEventListener('keydown',escape);};
  },[]);
  const enabled=fxPreference==='on';
  return <details className="site-settings" ref={menu}>
    <summary ref={trigger} className="site-settings__trigger" aria-label={t('Website settings')} title={t('Language & effects')}>
      <Settings2 size={18} aria-hidden="true"/><span>{language.toUpperCase()}</span><ChevronDown size={11} aria-hidden="true"/>
    </summary>
    <section className="site-settings__panel" aria-label={t('Language & effects')}>
      <div className="site-settings__heading"><span>{t('Make it yours')}</span><small>LOUIS LUCID</small></div>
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
      <label className="site-settings__slider-label" htmlFor="fx-intensity"><span>{t('Intensity')}</span><output htmlFor="fx-intensity">{enabled?intensity:0}%</output></label>
      <input id="fx-intensity" className="site-settings__slider" type="range" min="0" max="100" step="5" value={enabled?intensity:0} aria-valuetext={`${enabled?intensity:0}%`} onChange={event=>{const value=Number(event.target.value);onIntensityChange(value);onFxPreferenceChange(value===0?'off':'on');setBurst(v=>v+1);}}/>
      <div className="site-settings__slider-ends"><span>{t('Subtle')}</span><span>{t('Cosmic')}</span></div>
      <p className="site-settings__saved">{t('Your preferences are saved on this device.')}</p>
    </section>
  </details>;
}
