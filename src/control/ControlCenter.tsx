import Parser from './Parser';
import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {ArrowDown,ArrowUp,ArrowUpRight,History,Images,Users,Layers,Plus,Trash2,Upload,X} from 'lucide-react';
import {defaults} from '../pages/portfolioDefaults';
import CRM from './CRM';
import './control.css';

type Project={title:string,type:string,path:string,img:string};
type Media={id:string,label:string,size:number};
type State={revision:number,published:number,media:Media[],items:Project[],history:{id:number,stamp:number,items:Project[]}[]};
const base='/live-room/cms/';
const prefix=base+'image/';
const headers=()=>({Authorization:'Bearer '+sessionStorage.getItem('account-session')});
async function api(route:string,body?:BodyInit){
  const res=await fetch(base+route,{headers:headers(),method:body?'POST':'GET',body,cache:'no-store',redirect:'error'});
  if(!res.ok)throw Error(({403:'Bitte erneut als @louislucid anmelden.',409:'Eine neuere Version liegt vor. Bitte das Control Center neu öffnen.',413:'Speicherlimit erreicht oder Bild zu groß.',400:/^(contacts|deals|activities|tasks|inquiries)/.test(route)?'Bitte prüfe deine Eingaben.':'Bitte Titel, Kategorie, Bild und Link aller Projekte prüfen.'} as Record<number,string>)[res.status]||'Server nicht erreichbar.');
  return res.json();
}
function Cover({src}:{src:string}){
  const [url,set]=useState('');
  useEffect(()=>{
    if(!src.startsWith(prefix))return;
    const controller=new AbortController();
    let object='';
    fetch(src,{headers:headers(),signal:controller.signal,redirect:'error'}).then(r=>{if(!r.ok)throw Error();return r.blob()})
      .then(blob=>{if(!controller.signal.aborted)set(object=URL.createObjectURL(blob))}).catch(()=>{});
    return ()=>{controller.abort();if(object)URL.revokeObjectURL(object)};
  },[src]);
  const image=src.startsWith(prefix)?url:src;
  return image?<img src={image} alt=""/>:<Images/>;
}
async function optimize(file:File){
  if(!['image/jpeg','image/webp','image/png'].includes(file.type)||file.size>16000000)throw Error('PNG, JPEG oder WebP bis 16 MB wählen.');
  const bitmap=await createImageBitmap(file);
  const scale=Math.min(1,1920/Math.max(bitmap.width,bitmap.height));
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(bitmap.width*scale));
  canvas.height=Math.max(1,Math.round(bitmap.height*scale));
  canvas.getContext('2d')!.drawImage(bitmap,0,0,canvas.width,canvas.height);
  bitmap.close();
  return new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?.type==='image/webp'?resolve(b):reject(Error('WebP-Konvertierung fehlgeschlagen.')),'image/webp',.87));
}
export default function ControlCenter({close}:{close:()=>void}){
  const dialog=useRef<HTMLDialogElement>(null);
  const [state,set]=useState<State>();
  const [items,update]=useState<Project[]>([]);
  const [idx,select]=useState(0);
  const [tab,open]=useState(3);
  const [dirty,mark]=useState(false);
  const [busy,lock]=useState(false);
  const [note,say]=useState('Lade Portfolio …');
  const [changed,track]=useState(false);
  const current=items[idx];
  function exit(){if(!busy&&(!(dirty||changed)||confirm('Ungespeicherte Änderungen verwerfen?')))close()}
  useEffect(()=>{
    const el=dialog.current!;
    el.showModal();
    let active=true;
    api('state').then(data=>{
      if(!active)return;
      set(data);update(data.items.length?data.items:defaults);say('');
    }).catch(e=>{if(active)say(e.message)});
    const expire=()=>{if(!active)return;set(undefined);say('Sitzung abgelaufen. Bitte erneut anmelden.')};
    const timer=setInterval(()=>api('session').catch(e=>{if(e.message.includes('@louislucid'))expire()}),60000);
    return ()=>{active=false;clearInterval(timer);el.close()};
  },[]);
  function edit(list:Project[],i=idx){update(list);select(i);mark(true);say('')}
  function patch(data:Partial<Project>){edit(items.map((p,i)=>i===idx?{...p,...data}:p))}
  function move(to:number){const list=items.slice();list.splice(to,0,...list.splice(idx,1));edit(list,to)}
  async function save(live:boolean){
    if(!state||busy)return;
    const invalid=items.findIndex(p=>!p.title.trim()||!p.type.trim()||!p.img||!(/^(https:\/\/[^/]|\/(?!\/))/.test(p.path.trim())));
    if(invalid>=0){select(invalid);open(0);say('Bitte alle Felder ausfüllen und einen HTTPS-Link oder /Pfad angeben.');return}
    if(live&&!confirm('Portfolio auf louislucid.com veröffentlichen?'))return;
    lock(true);
    try{
      const data=await api(live?'publish':'save',JSON.stringify({revision:state.revision,items:items.map(p=>({...p,title:p.title.trim(),type:p.type.trim(),path:p.path.trim()}))}));
      set(data);update(data.items);mark(false);say(live?'Portfolio veröffentlicht.':'Entwurf gespeichert.');
    }catch(e){say((e as Error).message)}finally{lock(false)}
  }
  async function upload(file:File){
    if(!state||busy)return;
    lock(true);say('Optimiere Bild …');
    try{
      const media=await api('upload?label='+encodeURIComponent(file.name),await optimize(file));
      set({...state,media:[media,...state.media]});patch({img:prefix+media.id});open(0);
    }catch(e){say((e as Error).message)}finally{lock(false)}
  }
  const library=[...(state?.media??[]).map(m=>({src:prefix+m.id,title:m.label})),...defaults.map(p=>({src:p.img,title:p.title}))];
  return createPortal(<dialog ref={dialog} className={tab===3?"lcc lcc-crm":"lcc"} lang="de" aria-label="LUCID Control Center" onCancel={e=>{e.preventDefault();exit()}} onKeyDown={e=>e.stopPropagation()} onWheel={e=>e.stopPropagation()} onPointerDown={e=>e.stopPropagation()}>
    <header><div><small>LUCIDVERSE　 /　 <span className="account-tag owner-tag">@louislucid</span></small><h2>Control Center</h2></div>
      {state&&<span className="lcc-status">{tab>=3?(changed?'Ungespeichert':'Privat'):dirty?'Ungespeichert':state.revision!==state.published?'Entwurf':'Live'}</span>}
      <button onClick={exit} aria-label="Schließen"><X/></button></header>
    {state&&current&&<fieldset disabled={busy}>
      <nav aria-label="Control Center"><button aria-pressed={tab===3} onClick={()=>open(3)}><Users/>CRM</button><button aria-pressed={tab===4} onClick={()=>{if(!changed||confirm('Ungespeicherte CRM-Änderungen verwerfen?')){track(false);open(4)}}}>Parser</button>{[Layers,Images,History].map((Icon,i)=><button key={i} aria-pressed={tab===i} onClick={()=>{if(!changed||confirm('Ungespeicherte CRM-Änderungen verwerfen?')){track(false);open(i)}}}><Icon/>{['Portfolio','Medien','Versionen'][i]} <b>{[items.length,library.length,state.history.length][i]}</b></button>)}</nav>
      {tab===4?<Parser api={api}/>:tab===3?<CRM api={api} mark={track} lock={lock}/>:<section>
      {tab===0?<div className="lcc-grid">
        <aside>{items.map((p,i)=><button key={i} aria-pressed={i===idx} onClick={()=>select(i)}><Cover key={p.img} src={p.img}/><span>{p.title||'Neues Projekt'}</span></button>)}
          <button disabled={items.length>=40} onClick={()=>edit([...items,{title:'',type:'',path:'',img:''}],items.length)}><Plus/> Projekt</button></aside>
        <div className="lcc-editor">
          <small>Websites &amp; Apps　 /　 {idx+1} von {items.length}</small>
          <div className="lcc-preview"><Cover key={current.img} src={current.img}/><div><small>{current.type}</small><strong>{current.title}</strong></div><ArrowUpRight/></div>
          <div className="lcc-actions"><button onClick={()=>open(1)}><Images/> Bild wählen</button>
            <button disabled={!idx} aria-label="Nach oben" onClick={()=>move(idx-1)}><ArrowUp/></button>
            <button disabled={idx===items.length-1} aria-label="Nach unten" onClick={()=>move(idx+1)}><ArrowDown/></button>
            <button disabled={items.length===1} aria-label="Projekt entfernen" onClick={()=>{if(confirm('Projekt aus dem Entwurf entfernen?'))edit(items.filter((_,i)=>idx!==i),Math.max(0,idx-1))}}><Trash2/></button></div>
          {(['title','type','path'] as const).map((field,i)=><label key={field}>{['Projekttitel','Kategorie','Link'][i]}<input maxLength={[80,70,512][i]} value={current[field]} onChange={e=>patch({[field]:e.target.value})} placeholder={i===2?'https://… oder /pfad':''}/></label>)}
        </div></div>:tab===1?<><small>Titelbild für {current.title||'neues Projekt'} · {(state.media.reduce((n,m)=>n+m.size,0)/1048576).toFixed(1)} / 512 MB</small>
          <label className="lcc-upload"><Upload/> Bild hochladen · PNG, JPEG, WebP<input type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>{const file=e.target.files?.[0];if(file)upload(file);e.target.value=''}}/></label>
          <div className="lcc-library">{library.map(m=><button key={m.src} aria-pressed={current.img===m.src} onClick={()=>{patch({img:m.src});open(0)}}><Cover src={m.src}/><span>{m.title}</span></button>)}</div></>:<>
          <small>Als Entwurf übernehmen und vor dem Veröffentlichen prüfen</small>
          {[...state.history,{id:0,stamp:0,items:defaults}].map(v=><button key={v.id} className="lcc-version" onClick={()=>{if(!dirty||confirm('Aktuelle Änderungen ersetzen?')){edit(v.items,0);open(0)}}}><History/>{v.id?new Date(v.stamp).toLocaleString('de-DE'):'Original'} · {v.items.length} Projekte</button>)}</>}
      </section>}
    </fieldset>}
    {(!state||tab<3)&&<footer><span role="status">{note}</span>{state&&<><button disabled={busy||!dirty} onClick={()=>save(false)}>Entwurf speichern</button><button className="lcc-primary" disabled={busy||(!dirty&&state.revision===state.published)} onClick={()=>save(true)}>Veröffentlichen <ArrowUpRight/></button></>}</footer>}
  </dialog>,document.body);
}
