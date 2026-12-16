import {useEffect,useState} from 'react';
import {Plus,Trash2,Save} from 'lucide-react';

const empty={id:'',revision:0,name:'',company:'',email:'',phone:'',stage:'Neu',next:'',notes:''};
const stages=['Neu','Im Gespräch','Angebot','Kunde','Abgeschlossen'];
type Contact=typeof empty;
type Props={api:(route:string,body?:string)=>Promise<Contact[]>,mark:(dirty:boolean)=>void,lock:(busy:boolean)=>void};
export default function CRM({api,mark,lock}:Props){
  const [list,set]=useState<Contact[]>([]);
  const [item,select]=useState(empty);
  const [query,search]=useState('');
  const [filter,filterBy]=useState('');
  const [note,say]=useState('Lade Kontakte …');
  const [ready,start]=useState(false);
  const original=list.find(c=>c.id===item.id)??empty;
  const dirty=JSON.stringify(original)!==JSON.stringify(item);
  const today=new Date().toLocaleDateString('sv-SE');
  const due=(c:Contact)=>!!c.next&&c.next<=today;
  const shown=list.filter(c=>(!filter||(filter==='Fällig'?due(c):c.stage===filter))&&
    [c.name,c.company,c.email,c.phone].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a,b)=>(a.next||'9999').localeCompare(b.next||'9999')||a.name.localeCompare(b.name,'de'));
  useEffect(()=>{
    let active=true;
    api('contacts').then(rows=>{if(active){set(rows);start(true);say('')}}).catch(e=>{if(active)say(e.message)});
    return ()=>{active=false};
  },[api]);
  function choose(c:Contact){
    if(dirty&&!confirm('Ungespeicherte Kontaktänderungen verwerfen?'))return;
    select(c);mark(false);say('');
  }
  function patch(data:Partial<Contact>){
    const changed={...item,...data};
    select(changed);mark(JSON.stringify(original)!==JSON.stringify(changed));say('');
  }
  async function save(remove=false){
    if(remove&&!confirm('Kontakt samt Notizen endgültig löschen?'))return;
    lock(true);
    try{
      const rows=await api(remove?'contacts/delete':'contacts',JSON.stringify(item));
      set(rows);select(remove?empty:item.id?rows.find(c=>c.id===item.id)!:rows[0]);
      search('');filterBy('');mark(false);say(remove?'Kontakt gelöscht.':'Kontakt gespeichert.');
    }catch(e){say((e as Error).message)}finally{lock(false)}
  }
  if(!ready)return <section role="status">{note}</section>;
  return <section className="crm">
    <small>{list.length} Kontakte　·　{list.filter(due).length} Wiedervorlagen fällig</small>
    <div className="crm-tools">
      <input type="search" aria-label="Kontakte suchen" placeholder="Name, Firma, E-Mail …" value={query} onChange={e=>search(e.target.value)}/>
      <select aria-label="Filter" value={filter} onChange={e=>filterBy(e.target.value)}><option value="">Alle Kontakte</option>{['Fällig',...stages].map(s=><option key={s}>{s}</option>)}</select>
      <button onClick={()=>choose(empty)}><Plus/>Kontakt</button>
    </div>
    <div className="lcc-grid">
      <aside>{!shown.length&&<p>{list.length?'Keine Treffer':'Lege deinen ersten Kontakt an.'}</p>}
        {shown.map(c=><button key={c.id} aria-pressed={item.id===c.id} onClick={()=>choose(c)}><span>{c.name}<br/><small>{c.stage}{due(c)?' · Fällig':''}</small></span></button>)}</aside>
      <form className="lcc-editor" autoComplete="off" onSubmit={e=>{e.preventDefault();save()}}>
        <small>{item.id?'Kontakt bearbeiten':'Neuer Kontakt'}</small>
        <div className="crm-fields">
          {(['name','company','email','phone'] as const).map((field,i)=><label key={field}>{['Name *','Firma','E-Mail','Telefon'][i]}
            <input required={!i} maxLength={[120,120,254,60][i]} type={['text','text','email','tel'][i]} value={item[field]} onChange={e=>patch({[field]:e.target.value})}/></label>)}
          <label>Status<select value={item.stage} onChange={e=>patch({stage:e.target.value})}>{stages.map(s=><option key={s}>{s}</option>)}</select></label>
          <label>Wiedervorlage<input type="date" value={item.next} onChange={e=>patch({next:e.target.value})}/></label>
        </div>
        <label>Notizen<textarea rows={4} maxLength={4000} value={item.notes} onChange={e=>patch({notes:e.target.value})}/></label>
        <div className="lcc-actions"><button className="lcc-primary" disabled={!dirty||!item.name.trim()}><Save/> Speichern</button>
        {item.id&&<button type="button" onClick={()=>save(true)}><Trash2/> Löschen</button>}</div>
        <div role="status">{note}</div>
      </form>
    </div>
  </section>
}
