import {useEffect,useState} from 'react';
import {RefreshCw,Copy,ArrowUpRight} from 'lucide-react';
import './parser.css';

type Row = string[];
type Data = {
  leads:{name:string,company:string,phone:string,stage:string,notes:string}[],
  ads:Row[],scripts:string[],angles:Row[],fitness:(string|number)[][],date:string,
  reports:{date:string,competitors:Row[],counts:Record<string,number>,errors:string[],fitness:(string|number)[][]}[]
};
const tabs=['Leads','Wettbewerb','Kommentare','Skripte'];
function Source({id}:{id:string}){
  return /^\d{10,22}$/.test(id)?<a href={'https://www.facebook.com/ads/library/?id='+id} target="_blank" rel="noreferrer">Anzeige <ArrowUpRight size={14}/></a>:null
}
export default function Parser({api}:{api:(path:string)=>Promise<Data>}){
 const [data,set]=useState<Data>(),[error,fail]=useState(''),[page,go]=useState(0),[q,search]=useState(''),[rev,refresh]=useState(0),[status,message]=useState('');
 useEffect(()=>{
   let active=true;
   const load=()=>{set(undefined);fail('');api('parser').then(x=>{if(active)set(x)}).catch(()=>{if(active)fail('Kein Zugriff. Bitte als @louislucid neu anmelden oder erneut laden.')})};
   const hide=()=>{if(document.hidden)set(undefined);else load()};
   load();document.addEventListener('visibilitychange',hide);
   return ()=>{active=false;document.removeEventListener('visibilitychange',hide)}
 },[api,rev]);
 const reload=<button onClick={()=>refresh(rev+1)} aria-label="Neu laden"><RefreshCw size={16}/> Aktualisieren</button>;
 if(!data)return <section>{error||'Private Daten werden geladen …'}{error&&reload}</section>;
 const reports=[...data.reports].reverse(),latest=reports[0];
 const ads=new Map<string,Row>(),posts=new Map<string,(string|number)[]>();
 for(const run of [...reports,{date:data.date,competitors:data.ads,fitness:data.fitness}]){
   for(const a of run.competitors)if(!ads.has(a[0]))ads.set(a[0],[...a,run.date]);
   for(const p of run.fitness)if(!posts.has(String(p[2])))posts.set(String(p[2]),[...p,run.date]);
 }
 const match=(s:string)=>s.toLowerCase().includes(q.trim().toLowerCase());
 const cards=[
 data.leads.filter(x=>match(Object.values(x).join(' '))).map((x,i)=><article key={i}><small>{x.stage} · {x.notes.includes('[Lucid Parser meta:')?'Meta':'Parser.im'}</small><h3>{x.company||x.name}</h3><b>{x.phone}</b><p>{x.notes.replace(/^\[Lucid Parser [^\]]+\] /,'')}</p><Source id={x.notes.match(/meta:(\d+)/)?.[1]||''}/></article>),
 [...ads.values()].filter(a=>match(a.join(' '))).map(([id,name,theme,audience,hook,idea,date])=><article key={id}><small>{theme} · {date}</small><h3>{name}</h3><b>{audience}</b><p>{hook}</p><p><strong>BMS-Idee</strong>　{idea}</p><Source id={id}/></article>),
 [...posts.values()].filter(p=>match(p.join(' '))).map(([user,kind,id,n,questions,interest,date])=><article key={id}><small>{date} · {kind}</small><h3>@{user}</h3><p>{n} sichtbare Kommentare · {questions} Fragen · {interest} mögliche Coaching-Anfragen</p><a target="_blank" rel="noreferrer" href={'https://www.instagram.com/'+[user,kind,id].map(String).map(encodeURIComponent).join('/')+'/'}>Beitrag ↗</a></article>),
 data.scripts.map((s,i)=>{const [title,...lines]=s.split('\n'),body=lines.join('\n').trim();return match(s)?<article key={i}><h3>{title}</h3><p>{body}</p><small>{data.angles[i]?.[1]}</small><div className="lp-row"><button onClick={async()=>{try{await navigator.clipboard.writeText(body);message(title+' kopiert')}catch{message('Bitte Text manuell markieren.')}}}><Copy size={15}/> Kopieren</button><Source id={data.angles[i]?.[0]}/></div></article>:null}).filter(Boolean)
 ][page];
 return <section className="lp" key={page}>
 <div className="lp-row"><div><small>PRIVAT　 /　 VPS</small><h2>Lucid Parser</h2></div>{reload}</div>
 <p>{latest?'Letzter Lauf · '+latest.date+'　'+Object.entries(latest.counts).map(([k,v])=>k+' '+v).join(' · ')+' Anzeigen':'Noch kein Serverbericht'}</p>
 <div className="lp-row">{tabs.map((t,i)=><button key={t} aria-pressed={i===page} onClick={()=>{go(i);search('');message('')}}>{t} · {[data.leads.length,ads.size,posts.size,data.scripts.length][i]}</button>)}<input type="search" aria-label="Parser durchsuchen" placeholder="Suchen …" value={q} onChange={e=>search(e.target.value)}/></div>
 <p role="status">{status||['CRM-Kontakte aus dem Parser. Änderungen im CRM vornehmen.','Beobachtete Anzeigen und Themen. Keine Klick- oder Verkaufsdaten.','Öffentliche Stichproben je Beitrag. '+(latest?.errors.join(' · ')||''),'Englische BMS-Skripte mit Drehideen.'][page]}</p>
 <div className="lp-grid">{cards.length?cards:'Keine passenden Einträge.'}</div></section>
}
