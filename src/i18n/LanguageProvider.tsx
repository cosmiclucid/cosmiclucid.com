import { createContext, useContext, useEffect, useMemo, useState, cloneElement, isValidElement, type ReactNode, type ReactElement } from 'react';
export type Language = 'en' | 'de' | 'es' | 'ru';
export const LANGUAGES: {id: Language; name: string; tag: string}[] = [
  {id:'en',name:'English',tag:'EN'},{id:'es',name:'Español',tag:'ES'},
  {id:'de',name:'Deutsch',tag:'DE'},{id:'ru',name:'Русский',tag:'RU'},
];
const normalize=(value:string)=>value.replace(/&amp;/g,'&').replace(/[‘’]/g,"'").replace(/\s+/g,' ').trim().toLowerCase();
// English copy is already in the components. Load the catalogue on the
// first translated visit and normalize only the selected dictionary.
const dictionaries:Partial<Record<Language,Record<string,string>>>={};
async function loadLanguage(language:Exclude<Language,'en'>){
  const {default:catalog}=await import('./translations.json');
  dictionaries[language]=Object.fromEntries(Object.entries(catalog[language]).map(([key,value])=>[normalize(key),value]));
}
export function translate(source:string,language:Language):string {
  if(language==='en')return source;
  const key=normalize(source);let result=dictionaries[language]?.[key];
  if(!result){
    const decorated=source.match(/^([⭐\d\s—–-]+)(.+)$/u);
    if(decorated){const text=dictionaries[language]?.[normalize(decorated[2])];if(text)result=decorated[1]+text;}
  }
  if(!result)return source;
  const letters=source.replace(/[^\p{L}]/gu,'');
  if(letters&&letters===letters.toLocaleUpperCase()&&letters!==letters.toLocaleLowerCase())result=result.toLocaleUpperCase(language);
  return (source.match(/^\s*/)?.[0]??'')+result+(source.match(/\s*$/)?.[0]??'');
}
const LanguageContext=createContext<{language:Language;setLanguage:(language:Language)=>void}>({language:'en',setLanguage:()=>{}});
export function LanguageProvider({children}:{children:ReactNode}){
  const [requested,setLanguage]=useState<Language>(()=>{try{const stored=localStorage.getItem('louislucid-language');return LANGUAGES.some(l=>l.id===stored)?stored as Language:'en';}catch{return 'en';}});
  const [language,setActive]=useState<Language>(requested==='en'||dictionaries[requested]?requested:'en');
  const [ready,setReady]=useState(requested===language);
  useEffect(()=>{
    if(ready && requested===language)return;
    let cancelled=false;
    function activate(){
      if(cancelled)return;
      setActive(requested);
      setReady(true);
      try{localStorage.setItem('louislucid-language',requested);}catch{}
    }
    if(requested==='en'||dictionaries[requested])activate();
    else loadLanguage(requested).then(activate,()=>{
      if(!cancelled){setLanguage(language);setReady(true);}
    });
    return ()=>{cancelled=true;};
  },[requested,language,ready]);
  useEffect(()=>{document.documentElement.lang=language;},[language]);
  const value=useMemo(()=>({language,setLanguage}),[language]);
  return <LanguageContext.Provider value={value}>{ready && children}</LanguageContext.Provider>;
}
export function useLanguage(){return useContext(LanguageContext);}
export function LocalizedText({source}:{source:string}){const {language}=useLanguage();return <>{translate(source,language)}</>;}
function translateValue(value:ReactNode,language:Language):ReactNode{return typeof value==='string'?translate(value,language):Array.isArray(value)?value.map((part)=>translateValue(part,language)):value;}
export function LocalizedValue({value}:{value:ReactNode}){const {language}=useLanguage();return <>{translateValue(value,language)}</>;}
export function LocalizedAttributes({children}:{children:ReactElement}){
  const {language}=useLanguage();if(!isValidElement(children))return children;
  const props=children.props as Record<string,unknown>, translated:Record<string,string>={};
  for(const name of ['aria-label','title','alt','placeholder'])if(typeof props[name]==='string')translated[name]=translate(props[name] as string,language);
  return cloneElement(children,translated);
}
