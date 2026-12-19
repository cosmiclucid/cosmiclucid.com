import Instagram from './Instagram';
import CRMReview from './CRMReview';
import {useEffect, useRef, useState} from 'react';
import {ArrowLeft, Building2, CalendarDays, CheckCircle2, ChevronRight, CircleDollarSign, Clock3,
  Columns3, Inbox, LayoutDashboard, ListChecks, Mail, MessageSquare, NotebookPen, Phone, Plus, Search, Trash2, Users, Video} from 'lucide-react';
import {blankContact,blankDeal,contactStages,displayDate,money,newTask,openDeal,phases,total,
  type Contact,type Data,type Deal,type Task} from './crmModel';
import CRMTasks, {TaskForm} from './CRMTasks';
import CRMInbox from './CRMInbox';
import {Companies,CRMOverview,type View} from './CRMOverview';
import ContactTable from './ContactTable';
import './crm.css';

const kinds = ['Notiz', 'Anruf', 'E-Mail', 'Meeting'];
const sections:Record<View,typeof Users>={
  'Übersicht':LayoutDashboard, Instagram:LayoutDashboard, Eingang:Inbox, Prüfliste:CheckCircle2, Kontakte:Users, Unternehmen:Building2,
  Pipeline:Columns3, Aufgaben:ListChecks, Wiedervorlagen:Clock3
};
type Props = {
  api:(route:string,body?:string)=>Promise<(Data & {acceptedContactId?:string}) | Contact[]>;
  mark:(dirty:boolean)=>void;
  lock:(busy:boolean)=>void;
};

export default function CRM({api,mark,lock}:Props){
  const [data,setData] = useState<Data>();
  const [busy,setBusy] = useState(false);
  const [view,setView] = useState<View>('Kontakte');
  const [query,search] = useState('');
  const [task,setTask] = useState<Task>();
  const taskStart = useRef<Task|undefined>(undefined);
  const activityInput = useRef<HTMLTextAreaElement>(null);
  const [contact,select] = useState<Contact>();
  const [deal,selectDeal] = useState<Deal>();
  const [value,setValue] = useState('');
  const [body,write] = useState('');
  const [historyQuery,searchHistory] = useState('');
  const [kind,pick] = useState(kinds[0]);
  const [note,say] = useState('');
  const [error,warn] = useState('');
  const [retry,reload] = useState(0);
  const [drag,dragging] = useState('');
  const area = useRef<HTMLElement>(null);
  const {contacts=[],deals=[],activities=[],tasks=[],inquiries=[]} = data??{};
  const names = new Map(contacts.map(c=>[c.id,c]));
  const original = contact && (names.get(contact.id)??blankContact);
  const edits = contact && original && JSON.stringify(contact)!==JSON.stringify(original);
  const previousDeal = deals.find(d=>d.id===deal?.id)??blankDeal;
  const dealChanged = deal && (JSON.stringify(deal)!==JSON.stringify(previousDeal)||value!==String(previousDeal.amount/100).replace('.',','));
  const taskChanged=task&&JSON.stringify(task)!==JSON.stringify(taskStart.current);
  const dirty = Boolean(edits || body.trim() || dealChanged || taskChanged);
  const today = new Date().toLocaleDateString('sv-SE');
  const due = (date:string)=>date!=='' && date<=today;
  const pending = deals.filter(openDeal);
  const matches = (...fields:string[])=>fields.join(' ').toLowerCase().includes(query.trim().toLowerCase());
  const linkedTasks=tasks.filter(t=>t.contactId===contact?.id).sort((a,b)=>Number(a.done)-Number(b.done)||a.next.localeCompare(b.next));
  const scheduled = [...contacts,...pending].filter(row=>row.next).sort((a,b)=>a.next.localeCompare(b.next));
  const associated = deals.filter(d=>d.contactId===contact?.id);
  const history = activities.filter(a=>a.contactId===contact?.id);
  const results = history.filter(a=>(a.kind+' '+a.body).toLowerCase().includes(historyQuery.trim().toLowerCase()));
  const reminders = scheduled.filter(row=>{
    const c='title' in row?names.get(row.contactId):row;
    return matches(c?.name??'',c?.company??'',c?.email??'','title' in row?row.title:'');
  });

  useEffect(()=>mark(dirty),[dirty,mark]);
  useEffect(()=>{
    let active=true;
    api('crm').then(rows=>{
      if(active && !Array.isArray(rows))setData({...rows,tasks:rows.tasks??[],inquiries:rows.inquiries??[]});
    }).catch(e=>{if(active)warn(e.message)});
    return ()=>{active=false};
  },[api,retry]);
  useEffect(()=>{
    area.current?.scrollTo(0,0);
    area.current?.focus({preventScroll:true});
  },[view,contact?.id,deal?.id,task?.id]);

  useEffect(()=>{if(error)area.current?.scrollTo(0,0)},[error]);
  function reset(){
    warn('');say('');write('');searchHistory('');pick(kinds[0]);select(undefined);selectDeal(undefined);setTask(undefined);
  }
  function go(target:View){
    if(dirty && !confirm('Ungespeicherte Änderungen verwerfen?'))return;
    reset();setView(target);search('');
  }
  function editContact(c:Contact){
    reset();select(c);
  }
  function editDeal(d:Deal){
    if(edits||body.trim()){warn('Speichere zuerst die Kontaktänderungen und den neuen Eintrag.');return}
    warn('');say('');selectDeal(d);setValue(String(d.amount/100).replace('.',','));
  }
  function editTask(t:Task){
    if(edits||body.trim()){warn('Speichere zuerst die Kontaktänderungen und den neuen Eintrag.');return}
    warn('');say('');taskStart.current=t;setTask(t);
  }
  function toggle(t:Task){
    save('tasks',{...t,done:!t.done},t.done?'Aufgabe wieder offen.':'Aufgabe erledigt.');
  }
  async function refresh(){
    if(busy)return;
    warn('');say('');lock(true);setBusy(true);
    try{
      const response=await api('crm');
      if(!Array.isArray(response)){
        if(!response.inquiries)throw Error('Das Update des Kontodienstes steht noch aus.');
        setData(response);say('Eingang aktualisiert.');
      }
    }catch(e){warn((e as Error).message)}
    finally{lock(false);setBusy(false)}
  }
  async function save(route:string,record:object,success:string){
    if(busy)return;
    warn('');say('');lock(true);setBusy(true);
    try{
      const response=await api(route,JSON.stringify(record));
      if(Array.isArray(response)){
        const ids=new Set(response.map(c=>c.id));
        setData({contacts:response,deals,tasks,inquiries,activities:activities.filter(a=>ids.has(a.contactId))});
        if(route==='contacts')select(contact?.id?response.find(c=>c.id===contact.id):response[0]);
        else reset();
      }else{
        setData({...response,tasks:response.tasks??[],inquiries:response.inquiries??[]});
        if(response.acceptedContactId)select(response.contacts.find(c=>c.id===response.acceptedContactId));
        if(route.startsWith('tasks'))setTask(undefined);
        if(route==='activities'){write('');searchHistory('')}
        if(route.startsWith('deals')){
          if(deal){search('');selectDeal(undefined)}
          if(contact&&!edits)select(response.contacts.find(c=>c.id===contact.id));
        }
      }
      say(success);
    }catch(e){warn((e as Error).message)}
    finally{lock(false);setBusy(false)}
  }
  function move(d:Deal,stage:string){
    if(d.stage!==stage)save('deals',{...d,stage},'Deal verschoben.');
  }
  function dateTag(next:string){
    return next && <span className={due(next)?'crm-date due':'crm-date'}><CalendarDays/>{next===today?'Heute':displayDate(next)}</span>;
  }
  const alert=error?<p role="alert">{error}</p>:<p role="status">{note}</p>;
  if(!data)return <section className="crm">{error?<>{alert}<button onClick={()=>{warn('');reload(retry+1)}}>Erneut versuchen</button></>:'CRM wird geladen …'}</section>;

  const back=()=>{
    if(task){
      if(!taskChanged||confirm('Aufgabenänderungen verwerfen?')){setTask(undefined);warn('');say('')}
    }else if(deal){
      if(!dealChanged||confirm('Deal-Bearbeitung verwerfen?')){selectDeal(undefined);warn('');say('')}
    }else if(!dirty||confirm('Änderungen verwerfen?'))reset();
  };
  const detail=Boolean(contact||deal||task);
  const links=Object.keys(sections) as View[];
  const counts:Partial<Record<View,number>>={
    Eingang:inquiries.length, Aufgaben:tasks.filter(t=>!t.done&&due(t.next)).length,
    Wiedervorlagen:scheduled.filter(r=>due(r.next)).length
  };
  return <div className="crm-shell">
    <div role="navigation" aria-label="CRM" className="crm-rail">
      <small>Arbeitsbereich</small>
      {links.map(key=>{
        const Icon=sections[key];
        return <button key={key} aria-pressed={key===view} onClick={()=>go(key)}><Icon/>{key}
          {!!counts[key]&&<b>{counts[key]}</b>}
        </button>;
      })}
      <select aria-label="CRM-Bereich" value={view} onChange={e=>go(e.target.value as View)}>
        {links.map(key=><option key={key} value={key}>{key}{counts[key]?' · '+counts[key]:''}</option>)}
      </select>
    </div>
    <section ref={area} tabIndex={-1} className="crm" aria-label="Kunden und Deals">
    {detail&&<div className="crm-toolbar">
      <button onClick={back}><ArrowLeft/>{(task||deal)&&contact?'Zum Kontakt':view}</button>
      <h3>{task?(task.id?'Aufgabe bearbeiten':'Neue Aufgabe'):deal?(deal.id?'Deal bearbeiten':'Neuer Deal'):contact?.id?contact.name:'Neuer Kontakt'}</h3>
    </div>}
    {alert}
    {!detail&&view==='Prüfliste'&&<CRMReview api={api} refresh={refresh}/>}
    {view==='Kontakte'&&<div hidden={detail}>
      <ContactTable contacts={contacts} activities={activities} tasks={tasks} deals={deals} today={today} open={editContact} create={()=>editContact(blankContact)}/>
    </div>}
    {view==='Aufgaben'&&<div hidden={detail}>
      <div className="crm-toolbar"><h3>Aufgaben</h3>
        {contacts.length?<button className="lcc-primary" onClick={()=>editTask(newTask(today))}><Plus/>Aufgabe</button>:
          <button className="lcc-primary" onClick={()=>editContact(blankContact)}><Plus/>Kontakt</button>}
      </div>
      <CRMTasks tasks={tasks} contacts={contacts} today={today} onContact={editContact} edit={editTask} toggle={toggle}/>
    </div>}
    {!detail&&view==='Instagram'&&<Instagram api={api}/>}
    {!detail&&view==='Übersicht'&&<CRMOverview data={data} today={today} go={go} open={editContact} editDeal={editDeal} editTask={editTask}/>}
    {!detail&&view==='Unternehmen'&&<Companies contacts={contacts} deals={deals} open={editContact} create={company=>editContact({...blankContact,company})}/>}
    {!detail&&view==='Eingang'&&<CRMInbox inquiries={inquiries} contacts={contacts} today={today} refresh={refresh}
      accept={(id,contactId,next)=>save('inquiries/accept',{id,contactId,next},'Anfrage übernommen und Antwortaufgabe erstellt.')}
      discard={id=>{if(confirm('Anfrage endgültig löschen?'))save('inquiries/delete',{id},'Anfrage gelöscht.')}}/>}
    {!detail&&(view==='Pipeline'||view==='Wiedervorlagen')&&<div className="crm-toolbar">
      <h3>{view}</h3>
      <label className="crm-search"><Search/><input type="search" aria-label="Suchen" placeholder="Deal, Kontakt oder Firma" value={query} onChange={e=>search(e.target.value)}/></label>
      {view==='Pipeline'&&(contacts.length?
        <button className="lcc-primary" onClick={()=>editDeal(blankDeal)}><Plus/>Deal</button>:
        <button className="lcc-primary" onClick={()=>editContact(blankContact)}><Plus/>Kontakt</button>)}
    </div>}
    {task?<TaskForm task={task} contacts={contacts} change={setTask}
      save={t=>save('tasks',t,'Aufgabe gespeichert.')}
      remove={t=>{if(confirm('Aufgabe endgültig löschen?'))save('tasks/delete',{id:t.id,revision:t.revision},'Aufgabe gelöscht.')}}/>:
    deal?<form className="crm-panel crm-deal" onSubmit={e=>{
      e.preventDefault();
      if(!/^\d{1,9}([,.]\d{1,2})?$/.test(value.trim()))return warn('Betrag mit maximal zwei Nachkommastellen eingeben.');
      save('deals',{...deal,amount:Math.round(Number(value.replace(',','.'))*100)},'Deal gespeichert.');
    }}>
      <label>Dealname<input required maxLength={120} value={deal.title} onChange={e=>selectDeal({...deal,title:e.target.value})} placeholder="z. B. Website-Relaunch"/></label>
      <label>Kontakt<select required value={deal.contactId} onChange={e=>selectDeal({...deal,contactId:e.target.value})}>
        <option value="">Kontakt wählen</option>{contacts.map(c=><option key={c.id} value={c.id}>{c.name} · {c.company||c.email||c.phone}</option>)}</select></label>
      <div className="crm-fields">
        <label>Auftragswert in Euro<input required inputMode="decimal" value={value} onChange={e=>setValue(e.target.value)}/></label>
        <label>Phase<select value={deal.stage} onChange={e=>selectDeal({...deal,stage:e.target.value})}>{phases.map(s=><option key={s}>{s}</option>)}</select></label>
      </div>
      {openDeal(deal)&&<label>Wiedervorlage<input type="date" value={deal.next} onChange={e=>selectDeal({...deal,next:e.target.value})}/></label>}
      <div className="lcc-actions"><button className="lcc-primary" disabled={!deal.title.trim()||!deal.contactId}>Deal speichern</button>
        {deal.id&&<button type="button" aria-label="Deal löschen" onClick={()=>{if(confirm('Deal endgültig löschen?'))save('deals/delete',deal,'Deal gelöscht.')}}><Trash2/></button>}</div>
    </form>:contact?<div className={contact.id?'crm-record':'crm-new'}>
      <form className="crm-panel" onSubmit={e=>{e.preventDefault();save('contacts',contact,'Kontakt gespeichert.')}}>
        <h4><Users/>Kontaktdaten</h4>
        <div className="crm-fields">
          {(['name','company','email','phone'] as const).map((field,i)=><label key={field}>{['Name *','Firma','E-Mail','Telefon'][i]}
            <input required={!i} maxLength={[120,120,254,60][i]} type={['text','text','email','tel'][i]} value={contact[field]} onChange={e=>select({...contact,[field]:e.target.value})}/></label>)}
          <label>Status<select value={contact.stage} onChange={e=>select({...contact,stage:e.target.value})}>{contactStages.map(s=><option key={s}>{s}</option>)}</select></label>
          <label>Wiedervorlage<input type="date" value={contact.next} onChange={e=>select({...contact,next:e.target.value})}/></label>
        </div>
        <label>Notizen<textarea rows={4} maxLength={4000} value={contact.notes} onChange={e=>select({...contact,notes:e.target.value})}/></label>
        <div className="lcc-actions"><button className="lcc-primary" disabled={!edits||!contact.name.trim()}>Kontakt speichern</button>
          {contact.id&&<button type="button" aria-label="Kontakt löschen" onClick={()=>{
            if(associated.length||linkedTasks.length)return warn('Zuerst verknüpfte Deals und Aufgaben entfernen oder einem anderen Kontakt zuordnen.');
            if(confirm('Kontakt samt Aktivitäten endgültig löschen?'))save('contacts/delete',contact,'Kontakt gelöscht.');
          }}><Trash2/></button>}</div>
      </form>
      {contact.id&&<>
        <div className="crm-panel">
          <h4><NotebookPen/>Aktivitäten <em>{history.length}</em></h4>
          <div className="crm-quick">
            {kinds.map((k,i)=>{
              const Icon=[MessageSquare,Phone,Mail,Video][i];
              return <button key={k} aria-pressed={k===kind} onClick={()=>{pick(k);activityInput.current?.focus()}}><Icon/>{k}</button>;
            })}
          </div>
          <form onSubmit={e=>{e.preventDefault();save('activities',{contactId:contact.id,kind,body},'Aktivität gespeichert.')}}>
            <textarea ref={activityInput} required aria-label="Neue Aktivität" placeholder="Was habt ihr besprochen?" rows={2} maxLength={4000} value={body} onChange={e=>write(e.target.value)}/>
            <div className="lcc-actions">
              <button disabled={!body.trim()}><Plus/>{kind} eintragen</button></div>
          </form>
          {(history.length>1||historyQuery)&&<label className="crm-search"><Search/><input type="search" aria-label="Aktivitäten durchsuchen" placeholder="Aktivitäten durchsuchen" value={historyQuery} onChange={e=>searchHistory(e.target.value)}/></label>}
          {historyQuery&&!results.length&&<p>Keine passenden Aktivitäten.</p>}
          {results.map(a=>{
            const Icon=[MessageSquare,Phone,Mail,Video][kinds.indexOf(a.kind)]??Inbox;
            return <div key={a.id} className="crm-entry"><Icon/><div><b>{a.kind}</b><em>{new Date(a.stamp).toLocaleString('de-DE')}</em><p>{a.body}</p></div>
              <button aria-label="Eintrag löschen" onClick={()=>{if(confirm('Eintrag löschen?'))save('activities/delete',{id:a.id},'Eintrag gelöscht.')}}><Trash2/></button></div>;
          })}
        </div>
        <div className="crm-linked">
        <div className="crm-panel">
          <h4><CircleDollarSign/>Deals · {associated.length}<button onClick={()=>editDeal({...blankDeal,contactId:contact.id})}><Plus/>Deal</button></h4>
          {associated.map(d=><button className="crm-line" key={d.id} onClick={()=>editDeal(d)}><span>{d.title}<em>{d.stage}</em></span>{money(d.amount)}<ChevronRight/></button>)}
        </div>
          <div className="crm-panel">
            <h4><ListChecks/>Aufgaben · {linkedTasks.length}
              <button onClick={()=>editTask(newTask(today,contact.id))}><Plus/>Aufgabe</button>
            </h4>
            {linkedTasks.map(t=><button className="crm-line" key={t.id} onClick={()=>editTask(t)}>
              <span>{t.title}<em>{t.done?'Erledigt':displayDate(t.next)+' · '+t.priority}</em></span><ChevronRight/>
            </button>)}
          </div>
        </div>
      </>}
    </div>:view==='Pipeline'?<>
      {!contacts.length&&<p className="crm-empty">Lege zuerst einen Kontakt für deinen Deal an.</p>}
      <div className="crm-board">
        {phases.map((stage,i)=>{
          const rows=deals.filter(d=>d.stage===stage && matches(d.title,names.get(d.contactId)?.name??'',names.get(d.contactId)?.company??''));
          return <div key={stage} className="crm-lane" onDragOver={e=>{if(drag)e.preventDefault()}} onDrop={e=>{
            e.preventDefault();
            const d=deals.find(row=>row.id===drag);
            if(d)move(d,stage);
            dragging('');
          }}>
            <h4><i/>{stage}<em>{rows.length}</em></h4>
            <strong>{total(rows)}</strong>
            {rows.map(d=><div key={d.id} className="crm-card" draggable={!busy} onDragStart={e=>{e.dataTransfer.setData('text/plain',d.id);dragging(d.id)}} onDragEnd={()=>dragging('')}>
              <button onClick={()=>editDeal(d)}><b>{d.title}</b><em>{names.get(d.contactId)?.name}</em>
                <strong>{money(d.amount)}</strong>{i<3&&dateTag(d.next)}</button>
              <select aria-label={'Phase für '+d.title} value={d.stage} onChange={e=>move(d,e.target.value)}>{phases.map(s=><option key={s}>{s}</option>)}</select>
            </div>)}
            {!!contacts.length&&<button aria-label={'Deal für '+stage} onClick={()=>editDeal({...blankDeal,stage})}><Plus/>Deal</button>}
          </div>;
        })}
      </div>
    </>:view==='Wiedervorlagen'?<>
      {!scheduled.length&&<div className="crm-empty"><CheckCircle2/>Keine Wiedervorlagen. Lege ein Datum am Kontakt oder offenen Deal fest.</div>}
      {!!scheduled.length&&!reminders.length&&<p className="crm-empty">Keine passenden Wiedervorlagen.</p>}
      {reminders.map(row=><button className="crm-line" key={row.id} onClick={()=>'title' in row?editDeal(row):editContact(row)}>
        <span>{'title' in row?row.title:row.name}<em>{'title' in row?names.get(row.contactId)?.name:'Kontakt'}</em></span>
        {dateTag(row.next)}<ChevronRight/></button>)}
    </>:null}
    </section>
  </div>;
}
