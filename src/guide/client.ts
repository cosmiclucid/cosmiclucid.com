import {worlds} from '../components/planetWorlds';
import { Lucid } from './backend/lucid.js';

const configured = (import.meta.env.VITE_LUCID_API_BASE || '').trim().replace(/\/+$/, '');
const base = import.meta.env.PROD
  ? ((/^https:\/\/api[\w-]*\.louislucid\.com$/i.test(configured)) ? configured : 'https://api.louislucid.com')
  : configured;
export const lucid = base ? new Lucid({base}) : undefined;
export const demo = !lucid;
export const origin = 'https://louislucid.com';
export const fitnessOrigin = 'https://fitness.louislucid.com';
export const inFitness = location.pathname === '/fitness-guide.html';
export type Action = {label:string; path:string};
export function safeActions(items: unknown): Action[] {
  if (!Array.isArray(items)) return [];
  return items.flatMap(item => {
    if (item?.type !== 'navigate' || typeof item.label !== 'string' || typeof item.url !== 'string') return [];
    try {
      const url = new URL(item.url);
      if (url.origin !== origin || url.username || url.password || url.pathname.startsWith('//')) return [];
      return [{label:worlds.find(w=>w.path===url.pathname)?.title ?? englishNames(item.label), path:url.pathname + url.search + url.hash}];
    } catch { return []; }
  });
}


export function englishNames(text:string) {
  return text.replace(/\baudio[ -]?visuelle[nrs]?\s+produktion\b/gi,'Audiovisual Production')
    .replace(/\bfotografie\b/gi,'Photography')
    .replace(/\bwebdesign\b/gi,'Web Design')
    .replace(/Über Louis/gi,'About Louis')
    .replace(/\bKontakt\b/g,'Contact')
    .replace(/\bStartseite\b/g,'Home');
}

// Prefer an explicit page recommendation over a conflicting single suggestion.
export function replyLinks(answer:string, actions:Action[]):Action[] {
  if(actions.length!==1)return actions;
  const pages=worlds.filter(w=>new RegExp('\\b'+w.title+'\\s+(page|section|planet)\\b','i').test(answer));
  if(pages.length!==1 || actions[0].path.split(/[?#]/)[0]===pages[0].path)return actions;
  return [{label:pages[0].title,path:pages[0].path}];
}

export function pageContext() {
  if(inFitness) return {currentPage:fitnessOrigin+'/', section:'Lucid Fitness'};
  const page=location.pathname.replace(/\/$/,'') || '/';
  const section=worlds.find(w=>w.path===page)?.title ??
    (page==='/'?'LUCIDVERSE':englishNames(document.querySelector('main h1')?.textContent?.trim() || ''));
  const active = document.querySelector('.web-stop[data-active]')?.getAttribute('data-station')
    || document.querySelector('main dialog[open] h2, main [role="dialog"] h2')?.textContent?.trim();
  return {currentPage:origin + location.pathname, section:active ? section+' / '+active : section};
}

export async function demoAnswer(signal: AbortSignal, append:(s:string)=>void) {
  for (const word of 'Explore my work by choosing a planet in the LUCIDVERSE. This is a local demo.'.split(' ')) {
    await new Promise(resolve=>setTimeout(resolve,55));
    signal.throwIfAborted(); append(word+' ');
  }
}
