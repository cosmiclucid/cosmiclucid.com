import {useState} from 'react';
import {ArrowRight, Inbox, MailOpen, RefreshCw, Trash2} from 'lucide-react';
import type {Contact, Inquiry} from './crmModel';

type Props = {
  inquiries:Inquiry[],contacts:Contact[],today:string,
  accept:(id:string,contactId:string,next:string)=>void,
  discard:(id:string)=>void, refresh:()=>void
};

function Message({inquiry,contacts,today,accept,discard}:Omit<Props,'inquiries'|'refresh'> & {inquiry:Inquiry}){
  const [next,setNext]=useState(today);
  const matches=contacts.filter(c=>c.email.toLowerCase()===inquiry.email.toLowerCase());
  const [choice,choose]=useState('');
  const contactId=matches.length===1?matches[0].id:choice;
  return <div className="crm-panel crm-mail">
    <small>Kontaktformular · {new Date(inquiry.stamp).toLocaleString('de-DE',{dateStyle:'medium',timeStyle:'short'})}</small>
    <h3>{inquiry.subject||'Anfrage'}</h3>
    <div><b>{inquiry.name}</b> · {inquiry.email}</div>
    <p>{inquiry.message}</p>
    <form onSubmit={e=>{e.preventDefault();accept(inquiry.id,contactId,next)}}>
      {matches.length>1?<label>Kontakt mit dieser E-Mail auswählen
        <select required value={choice} onChange={e=>choose(e.target.value)}>
          <option value="">Kontakt wählen</option>
          {matches.map(c=><option key={c.id} value={c.id}>{c.name} · {c.company||c.phone||c.stage}</option>)}
        </select></label>:<div>{matches.length?'Kontakt zuordnen · '+matches[0].name:'Neuen Kontakt anlegen · '+inquiry.name}</div>}
      <label>Antwortaufgabe fällig am<input required type="date" value={next} onChange={e=>setNext(e.target.value)}/></label>
      <div className="lcc-actions">
        <button className="lcc-primary" disabled={!next||(matches.length>0&&!contactId)}>Übernehmen <ArrowRight/></button>
        <button type="button" aria-label="Anfrage löschen" title="Anfrage löschen" onClick={()=>discard(inquiry.id)}><Trash2/></button>
      </div>
      <em>Die Nachricht kommt in die Chronik. Eine Antwort wird erst von dir verschickt.</em>
    </form>
  </div>;
}

export default function CRMInbox({inquiries,refresh,...props}:Props){
  const [selected,select]=useState('');
  const current=inquiries.find(item=>item.id===selected)??inquiries[0];
  return <>
    <div className="crm-toolbar"><h3>Eingang</h3>
      <button onClick={refresh}><RefreshCw/>Aktualisieren</button>
    </div>
    {!current?<div className="crm-empty"><Inbox/><h4>Keine offenen Anfragen</h4>
      Hier erscheinen neue Nachrichten aus deinem Kontaktformular.</div>:
      <div className="crm-inbox">
        <div className="crm-mail-list" role="group" aria-label="Offene Anfragen">
          {inquiries.map(item=><button key={item.id} aria-pressed={current.id===item.id} onClick={()=>select(item.id)}>
            <MailOpen/><span>{item.name}<em>{item.subject||item.email}</em></span>
          </button>)}
        </div>
        <Message key={current.id} inquiry={current} {...props}/>
      </div>}
  </>;
}
