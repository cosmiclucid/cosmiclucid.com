import {useState} from 'react';
import {Building2, CalendarDays, ChevronRight, CircleCheck, Columns3, Inbox, ListChecks, UserRound, Users} from 'lucide-react';
import {displayDate, openDeal, phases, total, type Contact, type Data, type Deal, type Task} from './crmModel';

export type View = 'Übersicht'|'Instagram'|'Prüfliste'|'Eingang'|'Kontakte'|'Unternehmen'|'Pipeline'|'Aufgaben'|'Wiedervorlagen';
type Props = {
  data:Data, today:string, go:(v:View)=>void,
  open:(c:Contact)=>void, editTask:(t:Task)=>void, editDeal:(d:Deal)=>void
};

export function CRMOverview({data,today,go,open,editTask,editDeal}:Props){
  const {contacts,deals,tasks,activities,inquiries}=data;
  const names=new Map(contacts.map(c=>[c.id,c]));
  const pending=deals.filter(openDeal);
  const schedule=[...contacts,...pending,...tasks.filter(t=>!t.done)].filter(r=>r.next)
    .sort((a,b)=>a.next.localeCompare(b.next));
  const highest=Math.max(1,...phases.map(p=>deals.filter(d=>d.stage===p).length));
  const due=schedule.filter(r=>r.next<=today).length;
  return <>
    <div className="crm-toolbar"><h3>Übersicht</h3>
      <em>{new Date(today+'T12:00:00').toLocaleDateString('de-DE',{dateStyle:'full'})}</em>
    </div>
    <div className="crm-summary">
      <button onClick={()=>go('Eingang')}><Inbox/><span>Anfragen<b>{inquiries.length}</b></span></button>
      <button onClick={()=>go('Pipeline')}><Columns3/><span>Offenes Volumen<b>{total(pending)}</b></span></button>
      <button onClick={()=>go('Kontakte')}><Users/><span>Kontakte<b>{contacts.length}</b></span></button>
    </div>
    <div className="crm-dash">
      <div className="crm-panel"><h4><CalendarDays/>Nächste Schritte <em>{due} fällig</em></h4>
        {!schedule.length&&<em>Aufgaben und Wiedervorlagen erscheinen hier.</em>}
        {schedule.slice(0,6).map(row=>{
          const task='done' in row;
          const linked='contactId' in row;
          const Icon=task?ListChecks:linked?Columns3:UserRound;
          return <button key={row.id} className="crm-line" onClick={()=>task?editTask(row):linked?editDeal(row):open(row)}>
            <Icon/><span>{linked?row.title:row.name}<em>{linked?names.get(row.contactId)?.name:'Wiedervorlage'}</em></span>
            <time className={'crm-date'+(row.next<=today?' due':'')}>{row.next===today?'Heute':displayDate(row.next)}</time>
          </button>;
        })}
      </div>
      <div className="crm-panel">
        <h4><Columns3/>Deal-Phasen<button onClick={()=>go('Pipeline')}>Pipeline <ChevronRight/></button></h4>
        {phases.map(stage=>{
          const rows=deals.filter(d=>d.stage===stage);
          return <div key={stage} className="crm-meter">
            <span>{stage} · {rows.length}</span><b>{total(rows)}</b>
            <div><i style={{width:100*rows.length/highest+'%'}}/></div>
          </div>;
        })}
      </div>
    </div>
    <div className="crm-panel">
      <h4><CircleCheck/>Letzte Aktivitäten</h4>
      {!activities.length&&<em>Bei deinen Kontakten kannst du Gespräche und Notizen festhalten.</em>}
      {activities.slice(0,5).map(a=>{
        const c=names.get(a.contactId);
        return c&&<button className="crm-line" key={a.id} onClick={()=>open(c)}>
          <span>{c.name} · {a.kind}<em>{a.body}</em></span>
          <time className="crm-date">{new Date(a.stamp).toLocaleDateString('de-DE')}</time>
        </button>;
      })}
    </div>
  </>;
}

export function Companies({contacts,deals,open,create}:Pick<Data,'contacts'|'deals'> & {open:(c:Contact)=>void,create:(name:string)=>void}){
  const [query,search]=useState('');
  const companies=new Map<string,Contact[]>();
  for(const c of contacts){
    const key=c.company.trim().toLowerCase();
    if(!key)continue;
    if(!companies.has(key))companies.set(key,[]);
    companies.get(key)!.push(c);
  }
  const visible=[...companies.values()].filter(group=>group.some(c=>
    [c.name,c.company,c.email].join(' ').toLowerCase().includes(query.trim().toLowerCase())))
    .sort((a,b)=>a[0].company.localeCompare(b[0].company,'de'));
  const byContact=new Map<string,Deal[]>();
  for(const d of deals.filter(openDeal)){
    if(!byContact.has(d.contactId))byContact.set(d.contactId,[]);
    byContact.get(d.contactId)!.push(d);
  }
  return <>
    <div className="crm-toolbar"><h3>Unternehmen</h3>
      <input type="search" aria-label="Unternehmen durchsuchen" placeholder="Firma oder Kontakt" value={query} onChange={e=>search(e.target.value)}/>
    </div>
    {!visible.length&&<div className="crm-empty"><Building2/>{companies.size?'Keine Treffer.':'Ergänze die Firma am Kontakt, um sie hier zu sehen.'}
      {!companies.size&&<button onClick={()=>create('')}>Kontakt anlegen</button>}</div>}
    {visible.map(group=>{
      const name=group[0].company;
      const pending=group.flatMap(c=>byContact.get(c.id)??[]);
      return <details className="crm-company" key={name}>
        <summary>{name}<em>{group.length} {group.length===1?'Kontakt':'Kontakte'} · {total(pending)} offen</em></summary>
        {group.map(c=><button key={c.id} className="crm-line" onClick={()=>open(c)}>
          <span>{c.name}<em>{c.email||c.phone}</em></span><i className="crm-tag">{c.stage}</i><ChevronRight/>
        </button>)}
        <button onClick={()=>create(name)}>Kontakt hinzufügen</button>
      </details>;
    })}
  </>;
}
