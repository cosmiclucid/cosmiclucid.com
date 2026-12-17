import {useEffect,useState} from 'react';
import {Check,Copy,RefreshCw} from 'lucide-react';
import './parser.css';

type Candidate={id:string,name:string,date:string,country:string,score:number,reason:string,pitch:string,
  phone:string,phoneSource?:string,website:string,source:string,contactId?:string,reviewed:boolean};
type Props={api:(route:string,body?:string)=>Promise<unknown>,refresh:()=>Promise<void>};
function source(url:string|undefined,label:string){
  return url&&/^https:\/\//.test(url)?<a href={url} target="_blank" rel="noreferrer">{label} ↗</a>:null;
}
export default function CRMReview({api,refresh}:Props){
  const [rows,set]=useState<Candidate[]>(),[version,reload]=useState(0),[filter,choose]=useState('Alle');
  const [query,search]=useState(''),[busy,lock]=useState(false),[note,say]=useState('');
  useEffect(()=>{
    let active=true,n=0;
    async function read(){
      const seq=++n;
      if(document.hidden){set(undefined);return}
      try{
        const list=await api('parser/list');
        if(active&&seq===n)set(list as Candidate[]);
      }catch{if(active&&seq===n){set(undefined);say('Prüfliste nicht erreichbar. Bitte Anmeldung prüfen.')}}
    }
    read();
    const timer=setInterval(read,30000);
    document.addEventListener('visibilitychange',read);
    return ()=>{active=false;clearInterval(timer);document.removeEventListener('visibilitychange',read)};
  },[api,version]);
  async function change(x:Candidate,save=false){
    lock(true);say('');
    try{
      await api(save?'parser/save':'parser/review',JSON.stringify({kind:'web',id:x.id,runId:'review',reviewed:!x.reviewed}));
      if(save)await refresh();
      reload(v=>v+1);
    }catch{say('Änderung nicht bestätigt. Bitte aktualisieren.')}
    finally{lock(false)}
  }
  const list=(rows||[]).filter(x=>(filter==='Alle'||(filter==='Offen'?!x.reviewed:filter==='Geprüft'?x.reviewed:filter==='Kontakte'?x.contactId:!x.contactId))&&
    [x.name,x.country,x.reason,x.phone,x.pitch].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  return <div className="lp">
    <div className="lp-row lp-head"><h2>Prüfliste · {list.length}</h2><button aria-label="Prüfliste aktualisieren" onClick={()=>{say('');reload(v=>v+1)}}><RefreshCw/></button></div>
    <p className="lp-hint">Website-Kandidaten ab 70 Punkten · Höchste Priorität zuerst · Kontaktzulässigkeit gesondert prüfen</p>
    <div className="lp-row lp-tools">
      <input style={{flex:'1 1 190px'}} type="search" aria-label="Prüfliste durchsuchen" placeholder="Firma, Ort oder Gewerk" value={query} onChange={e=>search(e.target.value)}/>
      <select aria-label="Prüfstatus" value={filter} onChange={e=>choose(e.target.value)}>
        {['Alle','Offen','Geprüft','Noch kein Kontakt','Kontakte'].map(v=><option key={v}>{v}</option>)}
      </select>
    </div>
    <p role="status">{note||(!rows?'Lädt …':!list.length?'Keine passenden Einträge.':'')}</p>
    <div className="lp-grid">{list.map(x=><article key={x.id}>
      <div className="lp-row"><small>{x.country} · {x.date} {x.reviewed?'· Geprüft':''}</small><span className="lp-score">{x.score}/100</span></div>
      <h3>{x.name}</h3>
      {x.phone?<button onClick={async()=>{try{await navigator.clipboard.writeText(x.phone);say('Nummer kopiert.')}catch{say('Bitte Nummer manuell kopieren.')}}}>{x.phone}<Copy/></button>:<b>Geschäftsnummer noch offen</b>}
      <p>{x.reason}</p><strong>Gesprächsansatz</strong><p>{x.pitch}</p>
      <div className="lp-row">{source(x.website,'Website')}{source(x.phoneSource||x.website,'Telefonquelle')}{source(x.source,'Quelle')}</div>
      <div className="lp-row lp-actions">{x.contactId?<span className="lp-ok"><Check/>Im CRM</span>:<button disabled={busy||!x.phone} onClick={()=>change(x,true)}>Als Kontakt übernehmen</button>}
      <button disabled={busy} onClick={()=>change(x)}>{x.reviewed?'Wieder öffnen':'Als geprüft markieren'}</button></div>
    </article>)}</div>
  </div>;
}
