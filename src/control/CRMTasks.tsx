import {useState} from 'react';
import {CalendarDays, ChevronRight, Circle, CircleCheck, Flag, ListChecks, RotateCcw, Search, Trash2, UserRound} from 'lucide-react';
import {displayDate, type Contact, type Task} from './crmModel';
import './crm-tasks.css';

type TaskListProps = {
  tasks:Task[];
  contacts:Contact[];
  today:string;
  onContact:(contact:Contact)=>void;
  edit:(task:Task)=>void;
  toggle:(task:Task)=>void;
};
type TaskFormProps = {
  task:Task;
  contacts:Contact[];
  save:(task:Task)=>void;
  remove:(task:Task)=>void;
  change:(task:Task)=>void;
};

const priorities:Task['priority'][] = ['Hoch','Normal','Niedrig'];
const contactLabel = (contact:Contact)=>[contact.name, contact.company || contact.email || contact.phone].filter(Boolean).join(' · ');

export default function CRMTasks({tasks,contacts,today,onContact,edit,toggle}:TaskListProps){
  const [query,setQuery] = useState('');
  const [status,setStatus] = useState('');
  const [due,setDue] = useState('');
  const [priority,setPriority] = useState('');
  const names = new Map(contacts.map(c=>[c.id,c]));
  const search = query.trim().toLowerCase();
  const matches = tasks.filter(task=>{
    if(status && status!==(task.done?'Erledigt':'Offen'))return false;
    if(due && due!==(task.next<today?'Vor heute':task.next===today?'Heute':'Ab morgen'))return false;
    if(priority && task.priority!==priority)return false;
    if(!search)return true;
    const c=names.get(task.contactId);
    return [task.title,c?.name,c?.company,c?.email,c?.phone].join(' ').toLowerCase().includes(search);
  }).sort((a,b)=>a.next.localeCompare(b.next) || priorities.indexOf(a.priority)-priorities.indexOf(b.priority));
  const groups = [
    {label:'Überfällig', rows:matches.filter(t=>!t.done && t.next<today)},
    {label:'Heute', rows:matches.filter(t=>!t.done && t.next===today)},
    {label:'Demnächst', rows:matches.filter(t=>!t.done && t.next>today)},
    {label:'Erledigt', rows:matches.filter(t=>t.done).reverse()},
  ];

  if(!tasks.length)return <div className="crm-empty">
    <ListChecks aria-hidden="true"/><h4>Noch keine Aufgaben</h4>
    {contacts.length?'Lege eine Aufgabe mit Kontakt und Fälligkeitsdatum an.':'Lege zuerst einen Kontakt an, dem du eine Aufgabe zuordnen kannst.'}
  </div>;
  return <>
    <div className="crm-task-filters" role="group" aria-label="Aufgaben filtern">
      <label className="crm-search"><Search aria-hidden="true"/>
        <input type="search" aria-label="Aufgaben durchsuchen" placeholder="Aufgabe, Kontakt oder Firma" value={query} onChange={e=>setQuery(e.target.value)}/>
      </label>
      <select aria-label="Aufgabenstatus" value={status} onChange={e=>setStatus(e.target.value)}>
        <option value="">Alle Status</option><option>Offen</option><option>Erledigt</option>
      </select>
      <select aria-label="Fälligkeit filtern" value={due} onChange={e=>setDue(e.target.value)}>
        <option value="">Alle Termine</option><option>Vor heute</option><option>Heute</option><option>Ab morgen</option>
      </select>
      <select aria-label="Priorität filtern" value={priority} onChange={e=>setPriority(e.target.value)}>
        <option value="">Alle Prioritäten</option>{priorities.map(p=><option key={p}>{p}</option>)}
      </select>
      <button type="button" aria-label="Suche und Filter zurücksetzen" title="Suche und Filter zurücksetzen"
        disabled={!query&&!status&&!due&&!priority}
        onClick={()=>{setQuery('');setStatus('');setDue('');setPriority('')}}><RotateCcw aria-hidden="true"/></button>
    </div>
    {!matches.length&&<div className="crm-empty" aria-live="polite">
      <Search aria-hidden="true"/><h4>Keine Treffer</h4>Ändere die Suche oder setze die Filter zurück.
    </div>}
    {groups.map(({label,rows})=>rows.length>0&&<div className="crm-task-group" key={label}>
      <h4>{label}<em>{rows.length}</em></h4>
      <ul aria-label={label}>{rows.map(task=>{
        const contact=names.get(task.contactId);
        const action=task.done?'Wieder öffnen':'Als erledigt markieren';
        const CheckIcon=task.done?CircleCheck:Circle;
        return <li key={task.id} className="crm-task" data-done={task.done}>
          <button type="button" className="crm-task-check" role="checkbox" aria-checked={task.done}
            aria-label={action+' · '+task.title} title={action} onClick={()=>toggle(task)}>
            <CheckIcon aria-hidden="true"/>
          </button>
          <button type="button" className="crm-task-edit" title="Aufgabe bearbeiten" onClick={()=>edit(task)}>
            <b>{task.title}</b>
            <span className="crm-tag" data-priority={task.priority}><Flag aria-hidden="true"/>{task.priority}</span>
            <time className={'crm-date'+(!task.done&&task.next<=today?' due':'')} dateTime={task.next}>
              <CalendarDays aria-hidden="true"/>{displayDate(task.next)}
            </time>
            <ChevronRight aria-hidden="true"/>
          </button>
          {contact&&<button type="button" className="crm-task-contact" title="Kontakt öffnen" onClick={()=>onContact(contact)}>
            <UserRound aria-hidden="true"/><span>{contactLabel(contact)}</span>
          </button>}
        </li>;
      })}</ul>
    </div>)}
  </>;
}

export function TaskForm({task,contacts,save,remove,change}:TaskFormProps){
  const valid = task.title.trim() && task.contactId && task.next;
  return <form className="crm-panel crm-new" onSubmit={e=>{
    e.preventDefault();
    if(valid)save({...task,title:task.title.trim()});
  }}>
    <label>Aufgabe<input required maxLength={160} value={task.title} placeholder="z. B. Angebot nachfassen"
      onChange={e=>change({...task,title:e.target.value})}/></label>
    <label>Kontakt<select required value={task.contactId} onChange={e=>change({...task,contactId:e.target.value})}>
      <option value="">Kontakt wählen</option>
      {[...contacts].sort((a,b)=>a.name.localeCompare(b.name,'de')).map(c=><option key={c.id} value={c.id}>{contactLabel(c)}</option>)}
    </select></label>
    <div className="crm-fields">
      <label>Fällig am<input required type="date" max="9999-12-31" value={task.next} onChange={e=>change({...task,next:e.target.value})}/></label>
      <label>Priorität<select value={task.priority} onChange={e=>change({...task,priority:e.target.value as Task['priority']})}>
        {priorities.map(p=><option key={p}>{p}</option>)}
      </select></label>
    </div>
    <label className="crm-task-done"><input type="checkbox" checked={task.done} onChange={e=>change({...task,done:e.target.checked})}/>Erledigt</label>
    <div className="lcc-actions">
      <button className="lcc-primary" disabled={!valid}>Aufgabe speichern</button>
      {task.id&&<button type="button" aria-label="Aufgabe löschen" onClick={()=>remove(task)}><Trash2 aria-hidden="true"/></button>}
    </div>
  </form>;
}
