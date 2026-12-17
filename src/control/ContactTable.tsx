import {useMemo, useRef, useState} from 'react';
import {ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Columns3,
  ListFilter, Plus, RotateCcw, Search, Users} from 'lucide-react';
import {contactStages, displayDate, openDeal} from './crmModel';
import type {Activity, Contact, Deal, Task} from './crmModel';
import './contacts.css';

type Props = {
  contacts:Contact[];
  activities:Activity[];
  deals:Deal[];
  tasks:Task[];
  today:string;
  open:(contact:Contact)=>void;
  create:()=>void;
};
type Row = {
  contact:Contact;
  last?:Activity;
  next:string;
  source:string;
  deals:number;
  tasks:number;
};
const columns = [
  ['name','Name',176], ['company','Firma',132], ['email','E-Mail',156],
  ['phone','Telefon',136], ['stage','Status',144], ['last','Letzte Aktivität',148],
  ['next','Fällig am',112], ['deals','Offene Deals',136], ['tasks','Offene Aufgaben',160],
] as const;
type Column = typeof columns[number][0];
const defaultHidden:Column[] = ['company','deals','tasks'];
const defaultSort = {key:'name' as Column, descending:false};
const fields = ['name','company','email','phone'] as const;
const labels = {name:'Name',company:'Firma',email:'E-Mail',phone:'Telefon'};
const emptyFilters = {name:'',company:'',email:'',phone:''};
const pageSize = 25;
const collator = new Intl.Collator('de',{sensitivity:'base',numeric:true});
const localDate = new Intl.DateTimeFormat('de-DE',{dateStyle:'medium'});

function contactRows({contacts,activities,deals,tasks}:Pick<Props,'contacts'|'activities'|'deals'|'tasks'>){
  const rows = new Map<string,Row>();
  for(const contact of contacts){
    rows.set(contact.id,{contact,next:contact.next,source:'Kontakt',deals:0,tasks:0});
  }
  for(const activity of activities){
    const row=rows.get(activity.contactId);
    if(row&&(!row.last||activity.stamp>row.last.stamp))row.last=activity;
  }
  function schedule(row:Row,date:string,source:string){
    if(date&&(!row.next||date<row.next)){
      row.next=date;
      row.source=source;
    }
  }
  for(const deal of deals){
    const row=rows.get(deal.contactId);
    if(!row||!openDeal(deal))continue;
    row.deals++;
    schedule(row,deal.next,'Deal');
  }
  for(const task of tasks){
    const row=rows.get(task.contactId);
    if(!row||task.done)continue;
    row.tasks++;
    schedule(row,task.next,'Aufgabe');
  }
  return [...rows.values()];
}

function value(row:Row,key:Column){
  if(key==='last')return row.last?.stamp??'';
  if(key==='next'||key==='deals'||key==='tasks')return row[key];
  return row.contact[key];
}
function compare(a:Row,b:Row,{key,descending}:typeof defaultSort){
  const x=value(a,key), y=value(b,key);
  // Keep missing dates and contact details at the end in both directions.
  if((x==='')!==(y===''))return x===''?1:-1;
  const order=typeof x==='number'&&typeof y==='number'?x-y:collator.compare(String(x),String(y));
  return (descending?-order:order)||collator.compare(a.contact.name,b.contact.name);
}
function matches(text:string,query:string){
  return text.toLowerCase().includes(query.trim().toLowerCase());
}
function matchesPhone(phone:string,query:string){
  const digits=query.replace(/\D/g,'');
  return matches(phone,query)||Boolean(digits&&/^[+\d\s()./-]+$/.test(query)&&phone.replace(/\D/g,'').includes(digits));
}
function content(row:Row,key:Column,today:string,companyBelowName:boolean){
  const {contact,last,next,source}=row;
  if(key==='name'){
    const title=[contact.name,companyBelowName&&contact.company].filter(Boolean).join(' · ');
    return <button type="button" className="crm-person" aria-label={title+' öffnen'} title={title}>
      <i aria-hidden="true">{contact.name.trim().slice(0,1).toUpperCase()}</i>
      <span>{contact.name}{companyBelowName&&contact.company&&<em>{contact.company}</em>}</span>
    </button>;
  }
  if(key==='stage')return <span className="crm-tag" data-stage={contact.stage}>{contact.stage}</span>;
  if(key==='last'&&last)return <time dateTime={new Date(last.stamp).toISOString()} title={new Date(last.stamp).toLocaleString('de-DE')}>
    {localDate.format(last.stamp)}<em>{last.kind}</em>
  </time>;
  if(key==='next'&&next)return <time dateTime={next} data-due={next<=today}>
    {next===today?'Heute':displayDate(next)}<em>{source}</em>
  </time>;
  const text=value(row,key);
  return text===''?<span className="crm-contact-missing">–</span>:<span title={String(text)}>{text}</span>;
}

export default function ContactTable({contacts,activities,deals,tasks,today,open,create}:Props){
  const [query,search]=useState('');
  const [filters,setFilters]=useState(emptyFilters);
  const [stage,setStage]=useState('');
  const [dueOnly,setDueOnly]=useState(false);
  const [panel,setPanel]=useState<''|'filters'|'columns'>('');
  const [hidden,setHidden]=useState(defaultHidden);
  const [sort,setSort]=useState(defaultSort);
  const [page,setPage]=useState(0);
  const results=useRef<HTMLDivElement>(null);
  const rows=useMemo(()=>contactRows({contacts,activities,deals,tasks}),[contacts,activities,deals,tasks]);
  const due=(row:Row)=>row.next!==''&&row.next<=today;
  const views=[
    {label:'Alle',stage:'',due:false,count:rows.length},
    {label:'Neu',stage:'Neu',due:false,count:rows.filter(r=>r.contact.stage==='Neu').length},
    {label:'Kunden',stage:'Kunde',due:false,count:rows.filter(r=>r.contact.stage==='Kunde').length},
    {label:'Fällig',stage:'',due:true,count:rows.filter(due).length},
  ];
  const active=fields.filter(field=>filters[field].trim());
  const shown=rows.filter(row=>{
    const c=row.contact;
    if((dueOnly&&!due(row))||(stage&&c.stage!==stage))return false;
    if(!active.every(f=>f==='phone'?matchesPhone(c.phone,filters.phone):matches(c[f],filters[f])))return false;
    return !query||matches([c.name,c.company,c.email,c.stage].join(' '),query)||matchesPhone(c.phone,query);
  }).sort((a,b)=>compare(a,b,sort));
  const visible=columns.filter(([key])=>!hidden.includes(key));
  const current=Math.min(page,Math.max(0,Math.ceil(shown.length/pageSize)-1));
  const start=current*pageSize;
  const end=Math.min(start+pageSize,shown.length);
  function reset(){
    search('');setFilters(emptyFilters);setStage('');setDueOnly(false);setPage(0);
  }
  function changeSort(key:Column){
    setSort({key,descending:sort.key===key?!sort.descending:key==='last'});
    setPage(0);
  }
  function selectColumns(keys:Column[]){
    setHidden(keys);
    if(keys.includes(sort.key)){setSort(defaultSort);setPage(0)}
  }
  function changePage(next:number){
    setPage(next);
    results.current?.focus({preventScroll:true});
    results.current?.scrollIntoView({block:'start'});
  }
  const direction=sort.descending?'descending':'ascending';
  const Direction=sort.descending?ArrowDown:ArrowUp;
  return <div className="crm-contacts">
    <div className="crm-toolbar crm-contacts-heading">
      <h3>Kontakte</h3>
      <button type="button" className="lcc-primary" onClick={create}><Plus aria-hidden="true"/>Kontakt</button>
    </div>
    {!contacts.length?<div className="crm-empty">
      <Users aria-hidden="true"/><h4>Dein erster Kontakt</h4>
      Hier sammelst du Anfragen, Gesprächsnotizen und Aufträge.
      <button type="button" onClick={create}><Plus aria-hidden="true"/>Kontakt anlegen</button>
    </div>:<>
      <div className="crm-contact-views" role="group" aria-label="Kontaktansichten">
        {views.map(v=><button type="button" key={v.label}
          aria-pressed={v.due?dueOnly:!dueOnly&&stage===v.stage}
          onClick={()=>{setStage(v.stage);setDueOnly(v.due);setPage(0)}}>
          {v.label}<span>{v.count}</span>
        </button>)}
      </div>
      <div className="crm-contact-controls" role="group" aria-label="Kontakte filtern">
        <label className="crm-search"><Search aria-hidden="true"/>
          <input type="search" aria-label="Kontakte durchsuchen" placeholder="Name, Firma, E-Mail …"
            value={query} onChange={e=>{search(e.target.value);setPage(0)}}/>
        </label>
        <select aria-label="Kontaktstatus filtern" value={stage} onChange={e=>{setStage(e.target.value);setPage(0)}}>
          <option value="">Alle Status</option>{contactStages.map(s=><option key={s}>{s}</option>)}
        </select>
        <button type="button" aria-expanded={panel==='filters'} onClick={()=>setPanel(panel==='filters'?'':'filters')}>
          <ListFilter aria-hidden="true"/>Filter{active.length>0&&' · '+active.length}
        </button>
        <button type="button" aria-label="Spalten bearbeiten" title="Spalten bearbeiten" aria-expanded={panel==='columns'}
          onClick={()=>setPanel(panel==='columns'?'':'columns')}><Columns3 aria-hidden="true"/><span>Spalten</span></button>
        <button type="button" aria-label="Suche und Filter zurücksetzen" title="Suche und Filter zurücksetzen"
          disabled={!query&&!stage&&!dueOnly&&!active.length} onClick={reset}><RotateCcw aria-hidden="true"/></button>
      </div>
      {panel==='filters'&&<div className="crm-contact-options" role="group" aria-label="Nach Kontaktdaten filtern">
        {fields.map(f=><label key={f}>{labels[f]}
          <input type="search" value={filters[f]} placeholder="Enthält …"
            onChange={e=>{setFilters({...filters,[f]:e.target.value});setPage(0)}}/>
        </label>)}
      </div>}
      {panel==='columns'&&<div className="crm-contact-options crm-contact-columns" role="group" aria-label="Sichtbare Spalten">
        {columns.map(([key,title])=>key!=='name'&&<label key={key}>
          <input type="checkbox" checked={!hidden.includes(key)}
            onChange={e=>selectColumns(e.target.checked?hidden.filter(k=>k!==key):[...hidden,key])}/>
          {key==='company'?'Firma als eigene Spalte':title}
        </label>)}
        <button type="button" onClick={()=>selectColumns(defaultHidden)}>Standard</button>
      </div>}
      <div className="crm-contact-sort">
        <select aria-label="Sortieren nach" value={sort.key} onChange={e=>changeSort(e.target.value as Column)}>
          {visible.map(([key,title])=><option value={key} key={key}>Sortieren nach {title}</option>)}
        </select>
        <button type="button" aria-label={sort.descending?'Aufsteigend sortieren':'Absteigend sortieren'}
          onClick={()=>changeSort(sort.key)}><Direction aria-hidden="true"/></button>
      </div>
      {!shown.length?<div className="crm-empty">
        <Search aria-hidden="true"/><h4>Keine Treffer</h4>
        <button type="button" onClick={reset}>Suche und Filter zurücksetzen</button>
      </div>:<div className="crm-contact-results" ref={results} tabIndex={-1}>
        <table aria-label="Kontakte">
          <colgroup>{visible.map(([key,,width])=><col key={key} style={{width}}/>)}</colgroup>
          <thead><tr>{visible.map(([key,title])=>{
            const Icon=sort.key===key?Direction:ArrowUpDown;
            return <th scope="col" key={key} aria-sort={sort.key===key?direction:undefined}>
              <button type="button" onClick={()=>changeSort(key)}>{title}<Icon aria-hidden="true"/></button>
            </th>;
          })}</tr></thead>
          <tbody>{shown.slice(start,end).map(row=><tr key={row.contact.id} onClick={()=>open(row.contact)}>
            {visible.map(([key,title])=><td key={key} data-column={key} data-label={title} data-empty={value(row,key)===''}>
              {content(row,key,today,hidden.includes('company'))}
            </td>)}
          </tr>)}</tbody>
        </table>
      </div>}
      <div className="crm-contact-pages">
        <span aria-live="polite">{shown.length>pageSize?
          (start+1)+'–'+end+' von '+shown.length+' Kontakten':shown.length+(shown.length===1?' Kontakt':' Kontakte')}</span>
        {shown.length>pageSize&&<>
          <button type="button" aria-label="Vorherige Seite" disabled={!current} onClick={()=>changePage(current-1)}><ChevronLeft aria-hidden="true"/></button>
          <button type="button" aria-label="Nächste Seite" disabled={end===shown.length} onClick={()=>changePage(current+1)}><ChevronRight aria-hidden="true"/></button>
        </>}
      </div>
    </>}
  </div>;
}
