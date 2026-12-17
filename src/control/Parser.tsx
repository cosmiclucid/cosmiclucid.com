import {useEffect,useState,type ReactNode} from 'react';
import {ArrowUpRight,Check,Copy,Download,LoaderCircle,Play,Plus,RefreshCw,Search} from 'lucide-react';
import './parser.css';

const modes={all:'Beide Bereiche',web:'Websites',fitness:'Fitness'};
const states={queued:'Wartet',running:'Läuft',done:'Abgeschlossen',partial:'Teilergebnis',error:'Fehler'};
type Mode=keyof typeof modes;
type Row=string[];
type Post=(string|number)[];
type Profile={name:string,handle:string,id:string,theme:string,source:string};
type Firm={name:string,source:string,website:string,phone:string,phoneSource?:string,country:string,reason:string,score:number,id:string,goal:string};
type Report={date:string,competitors?:Row[],fitness?:Post[],counts?:Record<string,number>,errors?:string[]};
type Run=Report & {
  trigger?:'manual'|'timer'|'import',
  id:string,mode:Mode,term:string,country:string,status:keyof typeof states,started:string,finished?:string,
  phase:string,created?:number,createdIds?:string[],duplicates?:number,checked?:number,prospects?:Firm[],accounts?:Profile[]
};
type Data={
  leads:{id:string,name:string,company:string,phone:string,stage:string,notes:string,score:number|null}[],
  ads:Row[],scripts:string[],angles:Row[],fitness:Post[],date:string,reports:Report[],runs:Run[],current:Run|null,saved:string[],reviewed?:string[]
};
type Card={key:string,title:string,tag:string,score?:number|null,kind?:'web'|'fitness',body:ReactNode,record:unknown};
const tabs=['CRM-Leads','Betriebe','Fitness-Profile','Wettbewerb','Kommentare','Skripte','Verlauf'];
const hints=[
  'Im CRM hinterlegte Kontakte. Der Score zeigt die Passung. Kontaktzulässigkeit separat prüfen.',
  'Betriebe aus Anzeigen und Profilimporten. Nur mit Geschäftsnummer zur CRM-Prüfung übernehmen.',
  'Coaching-Anbieter für mögliche Kooperationen. Keine Daten über einzelne Interessenten.',
  'Anzeigenthemen und BMS-Ideen. Klicks und Verkäufe sind nicht sichtbar.',
  'Öffentliche Stichproben je Beitrag. Interesse ist eine Schätzung.',
  'Englische BMS-Skripte mit Drehideen.',
  'Neue Leads zählen nur erstmals automatisch im CRM angelegte Betriebe. Eine Suche lässt sich erneut vorbereiten.'
];
function stamp(s?:string){
  if(!s||isNaN(Date.parse(s)))return s||'–';
  return new Date(s).toLocaleString('de-DE',{dateStyle:'short',timeStyle:s.includes('T')?'short':undefined,timeZone:'Europe/Berlin'});
}
function link(url?:string,label='Quelle'){
  if(!url||!/^https?:\/\/[^\s]+$/i.test(url))return null;
  return <a target="_blank" rel="noreferrer" href={url}>{label}<ArrowUpRight/></a>;
}
function ad(id?:string,url?:string){
  if(String(id).startsWith('profile_'))return link(url,'Quelle');
  return link(/^\d{10,22}$/.test(id||'')?'https://www.facebook.com/ads/library/?id='+id:url,'Anzeige');
}
function validateProfiles(text:string,kind:'web'|'fitness'){
  const rows=text.split(/\r?\n/).filter(s=>s.trim());
  if(!rows.length)return 'Bitte mindestens ein Profil eingeben.';
  if(rows.length>12)return 'Je Import sind bis zu zwölf Profile möglich.';
  for(const [i,row] of rows.entries()){
    const [company,account='',url,...rest]=row.split(';').map(v=>v.trim());
    const handle=account.toLowerCase().replace(/^@/,'');
    const prefix='Zeile '+(i+1)+' · ';
    if(company.length<2||company.length>120||/[<>\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(company)||rest.length)
      return prefix+'Firmennamen und Trennzeichen prüfen.';
    if(!handle&&(kind==='fitness'||!url))return prefix+(kind==='fitness'?'Fitness erfordert ein @Profil.':'Profil oder Website ergänzen.');
    if(account&&!/^(?!.*\.\.)(?!accounts$|explore$|direct$|stories$|reels?$|about$|developer$|legal$|privacy$|share$|tv$|tags$|www$)[a-z0-9_][a-z0-9._]{1,28}[a-z0-9_]$/.test(handle))
      return prefix+'Profilnamen prüfen (3–30 Zeichen).';
    if(url){
      const error=prefix+'Firmenwebsite mit https:// und .de, .at, .ch oder .com angeben.';
      try{
        const u=new URL(url);
        if(!/^https:\/\//i.test(url)||u.username||u.password||u.port||!(/\.(de|at|ch|com)$/.test(u.hostname))
          ||/(^|\.)(facebook|fb|instagram|meta|whatsapp|messenger|youtube|linkedin|tiktok|threads|fbcdn|google|twitter|xing|pinterest|t\.me|wa\.me|bitly|indeed)\./.test(u.hostname)
          ||(u.origin+u.pathname).length>500)return error;
      }catch{return error}
    }
  }
  return '';
}
function warnings(run?:Report){
  return run?.errors?.length?<details className="lp-warn"><summary>{run.errors.length} Hinweise zum Lauf</summary>
    {run.errors.map((e,i)=><p key={i}>{e}</p>)}</details>:null;
}
function criteria(r:Run){return [modes[r.mode],r.country,r.term].filter(Boolean).join(' · ')}
function results(r:Run){
  const count=(n:number|undefined,label:string)=> (n||0)+' '+label+(n===1?'':label==='Fitness-Anzeige'?'n':'e');
  return [
    r.mode!=='fitness'&&count(r.prospects?.length,'Betrieb'),
    r.mode!=='web'&&count(r.accounts?.length,'Fitness-Profil'),
    r.mode!=='web'&&count(r.competitors?.length,'Fitness-Anzeige')
  ].filter(Boolean).join(' · ');
}
function download(list:Card[],tab:string){
  const href=URL.createObjectURL(new Blob([JSON.stringify(list.map(c=>c.record),null,2)],{type:'application/json'}));
  const a=document.createElement('a');
  a.href=href;
  a.download='lucid-'+tab+'-'+new Date().toISOString().slice(0,10)+'.json';
  a.click();
  setTimeout(()=>URL.revokeObjectURL(href),30000);
}
export default function Parser({api}:{api:(path:string,body?:string)=>Promise<any>}){
  const [data,set]=useState<Data>(),[rev,refresh]=useState(0),[error,fail]=useState(''),[note,notify]=useState('');
  const [mode,setMode]=useState<Mode>('all'),[country,setCountry]=useState('DACH'),[term,setTerm]=useState('');
  const [page,go]=useState(0),[query,search]=useState(''),[sort,order]=useState('score'),[filter,limit]=useState('');
  const [busy,lock]=useState(''),[pending,wait]=useState(''),[size,resize]=useState(18);
  const [scope,focusRun]=useState('');
  const [profiles,editProfiles]=useState(''),[kind,category]=useState<'web'|'fitness'>('web');
  const reload=()=>refresh(n=>n+1);
  useEffect(()=>{
    if(!pending)return;
    const timer=window.setTimeout(()=>{
      wait('');notify('Auftrag noch nicht im Verlauf sichtbar. Bitte vor einem neuen Start den Status prüfen.');
    },30000);
    return ()=>clearTimeout(timer);
  },[pending]);
  function open(i:number){
    go(i);focusRun('');search('');limit('');resize(18);order(i<2?'score':'default');notify('');
  }
  useEffect(()=>{
    let active=true,timer:number,seq=0;
    async function load(){
      clearTimeout(timer);
      const n=++seq;
      if(document.hidden){set(undefined);return}
      let delay=30000;
      try{
        const result:Data=await api('parser');
        if(!active||seq!==n)return;
        set(result);fail('');
        if(result.current)delay=2500;
        if(pending){
          if(result.current?.id===pending||result.runs?.some(r=>r.id===pending))wait('');
          else delay=2500;
        }
      }catch(e){
        if(!active||seq!==n)return;
        set(undefined);fail(e instanceof Error?e.message:'Keine Verbindung zum VPS.');delay=10000;
      }
      if(active&&seq===n)timer=window.setTimeout(load,delay);
    }
    load();
    document.addEventListener('visibilitychange',load);
    return ()=>{active=false;clearTimeout(timer);document.removeEventListener('visibilitychange',load)};
  },[api,rev,pending]);
  async function submit(action:'start'|'import'|'save'|'review',body:object){
    if(busy)return;
    const start=action==='start'||action==='import';
    lock(action);notify('');
    try{
      const response=await api('parser/'+action,JSON.stringify(body));
      if(start){
        wait(response.id);
        if(action==='import'){editProfiles('');open(kind==='web'?1:2)}
      }else if(action==='save')notify(response.created?'Eintrag im CRM gespeichert.':'Eintrag war bereits im CRM.');
    }catch(e){
      notify(e instanceof Error&&!/Projekte|Version liegt/.test(e.message)?e.message:
        start?'Start nicht bestätigt. Bitte Laufstatus und Eingaben prüfen.':'Änderung fehlgeschlagen. Bitte Eintrag prüfen.');
    }finally{lock('');reload()}
  }
  async function copy(text:string){
    try{await navigator.clipboard.writeText(text);notify('In die Zwischenablage kopiert.')}
    catch{notify('Bitte den Text manuell markieren und kopieren.')}
  }
  const renew=<button type="button" onClick={reload} aria-label="Aktualisieren" title="Aktualisieren"><RefreshCw/></button>;
  if(!data)return <section className="lp"><div className="lp-row" role="status">{error||'Private Daten werden geladen …'}{renew}</div></section>;
  const runs=data.runs||[],live=data.current,latest=runs.find(r=>!['running','queued'].includes(r.status));
  const starting=!!(live||pending||busy==='start'||busy==='import');
  const validation=validateProfiles(profiles,kind);
  const reports=[...(data.reports||[])].reverse();
  const saved=new Set(data.saved||[]);
  const reviewed=new Set(data.reviewed||[]);
  const groups:Card[][]=tabs.map(()=>[]);
  const ads=new Map<string,Row>(),posts=new Map<string,Post>();
  for(const r of [...reports,{date:data.date,competitors:data.ads,fitness:data.fitness}]){
    for(const a of r.competitors||[])if(!ads.has(a[0]))ads.set(a[0],[...a,r.date]);
    for(const p of r.fitness||[])if(!posts.has(String(p[2])))posts.set(String(p[2]),[...p,r.date]);
  }
  for(const x of data.leads||[]){
    const notes=x.notes||'',marker=notes.match(/^\[Lucid Parser (fitness|web|meta|parser):([^\]]+)\]/);
    const kind=marker?.[1]==='fitness'?'fitness':'web',id=marker?.[1]==='parser'?undefined:marker?.[2];
    const sources=[...new Set(notes.match(/https?:\/\/[^\s]+/g)||[])].filter(url=>!url.includes('facebook.com/ads/library')).slice(0,3);
    if(id)saved.add(kind+':'+id);
    groups[0].push({key:x.id||String(groups[0].length),kind,title:x.company||x.name,
      tag:[modes[kind],x.stage,marker?.[1]==='parser'?'Parser.im':id&&/^\d+$/.test(id)?'Meta':'Profil'].filter(Boolean).join(' · '),
      score:x.score,record:x,body:<>
        {x.phone&&<button className="lp-copy" onClick={()=>copy(x.phone)} title="Telefonnummer kopieren">{x.phone}<Copy/></button>}
        <p>{notes.replace(/^\[Lucid Parser [^\]]+\]\s*/,'')}</p>
        <div className="lp-row">{ad(id)}{sources.map(url=>{
          try{const site=new URL(url);return site.username||site.password?null:<span key={url}>{link(url,site.hostname.replace(/^www\./,''))}</span>}
          catch{return null}
        })}</div>
      </>});
  }
  const selected=runs.find(r=>r.id===scope);
  function showResults(run:Run,tab:number){
    open(tab);
    focusRun(run.id);
  }
  function runButtons(r:Run){
    return <div className="lp-row lp-links">
      {!!r.createdIds?.length&&<button onClick={()=>showResults(r,0)}>Neue Leads ansehen</button>}
      {!!r.prospects?.length&&<button onClick={()=>showResults(r,1)}>Betriebe prüfen</button>}
      {!!r.accounts?.length&&<button onClick={()=>showResults(r,2)}>Profile prüfen</button>}
      {!!r.competitors?.length&&<button onClick={()=>showResults(r,3)}>Anzeigen ansehen</button>}
    </div>;
  }
  const seen=new Set<string>();
  for(const r of runs){
    function actions(kind:'web'|'fitness',id:string,allow=true){
      const key=kind+':'+id;
      return <div className="lp-row lp-actions">
        {saved.has(key)?<span className="lp-ok"><Check/> Im CRM</span>:allow&&
          <button disabled={!!busy} onClick={()=>submit('save',{runId:r.id,id,kind})}><Plus/>Zur CRM-Prüfung</button>}
        <button disabled={!!busy} aria-pressed={reviewed.has(key)} onClick={()=>submit('review',{id,kind,reviewed:!reviewed.has(key)})}>
          {reviewed.has(key)?'Prüfung aufheben':'Als geprüft markieren'}</button>
      </div>;
    }
    for(const x of (selected&&r.id!==scope?[]:r.prospects||[])){
      const key='web:'+x.id;
      if(seen.has(key))continue;
      seen.add(key);
      groups[1].push({key,title:x.name,tag:[x.country,stamp(r.started)].filter(Boolean).join(' · '),score:x.score,record:{...x,runId:r.id},
        body:<>{x.phone?<button className="lp-copy" onClick={()=>copy(x.phone)} title="Telefonnummer kopieren">{x.phone}<Copy/></button>:<b>Keine bestätigte Geschäftsnummer</b>}<p>{x.reason||'Website-Status offen'}</p>
          {x.goal&&<p>{x.goal==='Profilimport'?x.goal:'Anzeigenziel · '+x.goal}</p>}
          <div className="lp-row">{ad(x.id,x.source)}{x.website!==x.source&&link(x.website,'Website')}{x.phoneSource&&x.phoneSource!==x.website&&link(x.phoneSource,'Telefonquelle')}</div>
          {actions('web',x.id,!!x.phone)}</>});
    }
    for(const x of (selected&&r.id!==scope?[]:r.accounts||[])){
      const key='fitness:'+x.id;
      if(seen.has(key))continue;
      seen.add(key);
      const handle=(x.handle||'').replace(/^@/,'');
      groups[2].push({key,title:x.name,tag:stamp(r.started)+' · Fitness',record:{...x,runId:r.id},
        body:<><p>{x.theme}</p><div className="lp-row">
          {/^[\w.]{1,30}$/.test(handle)&&link('https://www.instagram.com/'+handle+'/','@'+handle)}
          {(!handle||!String(x.id).startsWith('profile_')||!x.source?.includes('instagram.com'))&&ad(x.id,x.source)}</div>
          {actions('fitness',x.id)}</>});
    }
    const trigger=r.trigger==='import'?'Import':r.trigger==='timer'?'Zeitplan':'Manuell';
    groups[6].push({key:r.id,title:criteria(r),tag:[trigger,stamp(r.started),states[r.status]||r.status].join(' · '),record:r,body:<>
      <b>{r.status==='error'||r.status==='queued'||r.status==='running'?r.phase:(r.created??'–')+' neu im CRM'}</b>
      <p>{r.checked??'–'} geprüft · {r.duplicates??'–'} bereits erfasst · {results(r)}</p>
      {Object.keys(r.counts||{}).length>0&&<p>{r.trigger==='import'?'Quelle':'Anzeigen'} · {Object.entries(r.counts||{}).map(([k,v])=>k+' '+v).join(' · ')}</p>}
      {warnings(r)}{runButtons(r)}
      {r.trigger!=='import'&&r.term!=='Profilimport'&&<button onClick={e=>{
        setMode(r.mode||'all');setCountry(r.country||'DACH');setTerm(r.term||'');
        e.currentTarget.closest('section')?.scrollTo({top:0});notify('Suchkriterien übernommen.');
      }}>Suche übernehmen</button>}</>});
  }
  for(const row of ads.values()){
    const [id,name,theme,audience,hook,idea,date]=row;
    groups[3].push({key:id,title:name,tag:theme+' · '+stamp(date),record:{id,name,theme,audience,hook,idea,date},
      body:<><b>{audience}</b><p>{hook}</p>{idea&&<p><strong>BMS-Idee</strong>　{idea}</p>}{ad(id)}</>});
  }
  for(const row of posts.values()){
    const [user,kind,id,n,questions,interest,date]=row;
    groups[4].push({key:String(id),title:'@'+user,tag:stamp(String(date))+' · '+kind,record:{user,kind,id,n,questions,interest,date},
      body:<><p>{n} sichtbare Kommentare · {questions} Fragen · {interest} mögliche Coaching-Anfragen</p>
        {link('https://www.instagram.com/'+[user,kind,id].map(String).map(encodeURIComponent).join('/')+'/','Beitrag')}</>});
  }
  (data.scripts||[]).forEach((s,i)=>{
    const [title,...lines]=s.split('\n'),body=lines.join('\n').trim(),[id,angle]=data.angles?.[i]||[];
    groups[5].push({key:String(i),title,tag:'BMS · EN',record:{title,body,id,angle},
      body:<><p>{body}</p><p>{angle}</p><div className="lp-row"><button onClick={()=>copy(body)}><Copy/>Kopieren</button>{ad(id)}</div></>});
  });
  const list=groups[page].filter(c=>{
    if(selected&&page===0&&!selected.createdIds?.some(id=>(c.record as Data['leads'][number]).notes.startsWith('[Lucid Parser meta:'+id+']')))return false;
    if(selected&&page===3&&!selected.competitors?.some(row=>row[0]===c.key))return false;
    if((filter==='fitness'||filter==='web')&&c.kind!==filter)return false;
    if(filter==='open'&&(saved.has(c.key)||reviewed.has(c.key)))return false;
    if(filter==='reviewed'&&!reviewed.has(c.key))return false;
    if(filter==='saved'&&!saved.has(c.key))return false;
    if(filter==='high'&&(c.score??-1)<70)return false;
    if(filter==='issues'&&!['partial','error'].includes((c.record as Run).status))return false;
    return (c.title+' '+c.tag+' '+JSON.stringify(c.record)).toLowerCase().includes(query.trim().toLowerCase());
  });
  if(sort==='score')list.sort((a,b)=>(b.score??-1)-(a.score??-1));
  if(sort==='az')list.sort((a,b)=>a.title.localeCompare(b.title,'de'));
  return <section className="lp">
    <div className="lp-row lp-head">
      <h2>Lucid Parser</h2><span>Privat · VPS · Mo, Mi, Fr um 9 Uhr</span>{renew}
    </div>
    <div className="lp-launch">
      <form onSubmit={e=>{e.preventDefault();if(!starting&&!busy)submit('start',{mode,country,term:term.trim()})}}>
        <label>Bereich<select value={mode} onChange={e=>setMode(e.target.value as Mode)}>
          {Object.entries(modes).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
        <label>Region<select value={country} onChange={e=>setCountry(e.target.value)}>
          {['DACH','DE','AT','CH'].map(k=><option key={k}>{k}</option>)}</select></label>
        <label>Suchbegriff{mode==='all'?' für Websites':''} · optional<input maxLength={60} value={term} onChange={e=>setTerm(e.target.value)} placeholder="Automatische Auswahl"/></label>
        <button type="submit" className="lp-start" disabled={starting||!!busy}>
          {starting?<><LoaderCircle className="lp-spin"/>Läuft …</>:<><Play fill="currentColor"/>Parser starten</>}
        </button>
      </form>
      <details className="lp-import">
        <summary>Geschäftsprofile importieren</summary>
        <p>Bis zu zwölf Zeilen im Format <code>Firmenname;@profil;https://domain.de</code>. Für Fitness ist das Profil erforderlich. Für Websites reicht ein Profil oder eine Firmenwebsite mit HTTPS und .de, .at, .ch oder .com.</p>
        <form onSubmit={e=>{e.preventDefault();if(!starting&&!busy&&!validation)submit('import',{kind,text:profiles.trim()})}}>
          <label>Profile<textarea rows={3} value={profiles} maxLength={10000} onChange={e=>editProfiles(e.target.value)} placeholder={kind==='web'?'Muster Holzbau;;https://example.com':'Muster Coaching;@mustercoaching;'}/></label>
          <label>Bereich<select value={kind} onChange={e=>category(e.target.value==='web'?'web':'fitness')}>
            <option value="web">Websites</option><option value="fitness">Fitness</option>
          </select></label>
          <button disabled={starting||!!busy||!!validation}>Import starten</button>
        </form>
        {profiles&&validation&&<p role="alert">{validation}</p>}
      </details>
      <div role="status" className="lp-summary">
        <strong>{latest&&latest.status!=='error'&&latest.created!=null?'+'+latest.created:'–'} neu im CRM</strong>
        <span>{latest?'Letzter Lauf · '+stamp(latest.finished||latest.started)+' · '+states[latest.status]+
          ' · '+(latest.checked??'–')+' geprüft · '+(latest.duplicates??'–')+' bereits erfasst':
          reports[0]?'Archivbericht · '+stamp(reports[0].date):'Noch kein abgeschlossener Lauf'}</span>
        {latest&&latest.status!=='error'&&<span>{results(latest)}</span>}
        {starting&&<div className="lp-live">{live?criteria(live)+' · '+(live.phase||states[live.status]):'Auftrag wird gestartet …'}</div>}
      </div>
      {warnings(latest||reports[0])}
      {latest&&!starting&&runButtons(latest)}
    </div>
    <div className="lp-tabs" aria-label="Ergebnisse">{tabs.map((t,i)=>
      <button key={t} aria-pressed={i===page} onClick={()=>open(i)}>{t} <span>{groups[i].length}</span></button>)}</div>
    {selected&&<div className="lp-notice">Auswahl · {stamp(selected.started)} · {criteria(selected)}
      <button onClick={()=>focusRun('')}>Alle Läufe</button></div>}
    <div className="lp-row lp-tools">
      <label><Search/><input type="search" aria-label="Ergebnisse durchsuchen" placeholder={tabs[page]+' durchsuchen'} value={query} onChange={e=>{search(e.target.value);resize(18)}}/></label>
      {(page<=2||page===6)&&<select aria-label="Filtern" value={filter} onChange={e=>limit(e.target.value)}>
        <option value="">Alle</option>{page<2&&<option value="high">Score ab 70</option>}
        {page===0&&<><option value="web">Websites</option><option value="fitness">Fitness</option></>}
        {(page===1||page===2)&&<><option value="open">Noch offen</option><option value="reviewed">Geprüft</option><option value="saved">Im CRM</option></>}
        {page===6&&<option value="issues">Mit Problemen</option>}
      </select>}
      <select aria-label="Sortieren" value={sort} onChange={e=>order(e.target.value)}>
        {page<2&&<option value="score">Höchster Score</option>}<option value="default">Standard</option><option value="az">A – Z</option>
      </select>
      <button disabled={!list.length} onClick={()=>download(list,tabs[page])} title="Gefilterte Ergebnisse als JSON speichern"><Download/>JSON · {list.length}</button>
    </div>
    <p className="lp-hint">{hints[page]}</p>
    {page<2&&<details className="lp-explain"><summary>Wie wird der Score berechnet?</summary>
      <p>Bis zu 100 Punkte für die Priorisierung. Die Prüfung gewichtet Anzeigenkontext, Erreichbarkeit, Firmenzuordnung, Ort, Geschäftsnummer und fehlende Kontaktwege. Der Wert ist keine Abschlusswahrscheinlichkeit. Eine fehlende Zielseite lässt den Website-Status offen.</p>
    </details>}
    {note&&<div className="lp-notice" role="status">{note}<button onClick={()=>notify('')} aria-label="Hinweis schließen">OK</button></div>}
    <div className="lp-grid">
      {list.slice(0,size).map(c=><article key={page+':'+c.key}>
        <div className="lp-row"><small>{c.tag}</small>{c.score!=null&&<span className="lp-score">Score {c.score}</span>}</div>
        <h3>{c.title}</h3>{c.body}
      </article>)}
      {!list.length&&<p>{groups[page].length?'Keine Treffer. Passe die Suche oder den Filter an.':'In diesem Bereich liegen noch keine Ergebnisse vor.'}</p>}
    </div>
    {list.length>size&&<button onClick={()=>resize(n=>n+18)}>Mehr anzeigen · {list.length-size} weitere</button>}
  </section>;
}
