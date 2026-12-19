import {useEffect,useState} from 'react'
const labels={'meet-louis':'Meet Louis',fitness:'Fitness',music:'Music',film:'Film',photo:'Photo','web-apps':'Web & Apps',social:'Social Media'}
type Report={conversionsSince?:string,today:string,start:string,updated:number,days:Record<string,Record<string,number[]>>}
export default function Instagram({api}:{api:(name:string)=>Promise<unknown>}){
 const [report,set]=useState<Report>(),[period,select]=useState(7),[error,fail]=useState(false),[reload,refresh]=useState(0)
 const [sort,setSort]=useState<{column:number,asc:boolean}|null>(null)
 useEffect(()=>{
  let active=true
  async function load(){try{
   const data=await api('instagram') as Report
   if(active){set(data);fail(false)}
  }catch{if(active)fail(true)}}
  load();const timer=setInterval(load,30000)
  return ()=>{active=false;clearInterval(timer)}
 },[api,reload])
 const dateAt=(offset:number)=>report?new Date(Date.parse(report.today)-offset*86400000).toISOString().slice(0,10):''
 const since=dateAt(period-1), previousStart=dateAt(2*period-1), previousEnd=dateAt(period)
 const covered=!!report && previousStart>=report.start && previousStart>=(report.conversionsSince||report.start)
 const range=(from:string,to:string)=>Object.entries(report?.days||{}).filter(([date])=>date>=from&&date<=to)
 const days=range(since,dateAt(0)), previous=range(previousStart,previousEnd)
 const sum=(key:string,index:number,entries=days)=>entries.reduce((acc,[,row])=>acc+(row[key]?.[index]||0),0)
 const total=sum('all',0)
 const percent=new Intl.NumberFormat('de-DE',{style:'percent',minimumFractionDigits:1,maximumFractionDigits:2})
 const rates=(key:string)=>{
   const visitors=sum(key,1)
   return [2,3].map(index=>visitors ? sum(key,index)/visitors : null)
 }
 const rows=Object.entries(labels).map(([key,name],i)=>{
   const values=rates(key)
   return {key,name,values,color:colors[i],metrics:[sum(key,0),sum(key,1),sum(key,2),values[0],sum(key,3),values[1]]}
 })
 if(sort) rows.sort((a,b)=>{
   const direction=sort.asc?1:-1
   if(sort.column===0)return direction*a.name.localeCompare(b.name,'de')
   const x=a.metrics[sort.column-1],y=b.metrics[sort.column-1]
   if(x==null || y==null)return Number(x==null)-Number(y==null)
   return direction*(x-y)
 })
 const best=[0,1].map(i=>Math.max(0,...rows.map(row=>row.values[i]??0)))
 function format(rate:number|null){
   if(rate===null)return '—'
   if(rate>0 && rate<0.0001)return '< 0,01 %'
   return percent.format(rate)
 }
 const dateLabel=(iso:string)=>iso.split('-').reverse().join('.')
 const windowLabel=(start:string,end:string)=>start===end?dateLabel(end):dateLabel(start)+' – '+dateLabel(end)
 const trafficCovered=!!report&&previousStart>=report.start
 function countCell(key:string,metric:0|1|2|3){
   const comparable=metric<2?trafficCovered:covered
   const now=sum(key,metric),before=sum(key,metric,previous)
   const delta=now-before
   const color=delta>0?'#70edb6':delta<0?'#ff8b99':'#c4bdd9'
   const pct=before?Math.abs(delta)*100/before:0
   const amount=pct>0&&pct<0.01?'unter 0,01':pct.toLocaleString('de-DE',{maximumFractionDigits:2})
   const direction=delta>0?'↑':delta<0?'↓':'→'
   const label=before===0?(now?'↑ Neu':'→ unverändert'):direction+' '+amount+' %'
   return <td key={metric} style={cell}>
     {now.toLocaleString('de-DE')}
     <span style={{display:'block',fontSize:12,color:'#c4bdd9'}}>
       {comparable?<><span style={{display:'block'}}>vorher {before.toLocaleString('de-DE')} </span><span style={{color,fontWeight:700}}>{label}</span></>:'—'}
     </span>
   </td>
 }
 function change(key:string,col:number,current:number|null){
   const visitors=sum(key,1,previous)
   if(current===null)return null
   if(!covered||!visitors)return <span style={{display:'block',color:'#b8b2cf',fontSize:12}}>—</span>
   const before=sum(key,col+2,previous)/visitors
   const diff=(current-before)*100
   const amount=Math.abs(diff)<0.01?'unter 0,01':Math.abs(diff).toLocaleString('de-DE',{maximumFractionDigits:2})
   const direction=diff>0?'↑':diff<0?'↓':'→'
   const color=diff>0?'#70edb6':diff<0?'#ff8b99':'#c4bdd9'
   return <span style={{display:'block',fontSize:12,fontWeight:500,color:'#c4bdd9'}}>
     vorher {format(before)} <span style={{display:'block',color,fontWeight:700}}>{direction} {diff===0?'0':amount} Pp.</span>
   </span>
 }
 const cell={padding:'12px 8px',whiteSpace:'nowrap' as const,borderBottom:'1px solid #ffffff20',textAlign:'right' as const}
 return <div style={{maxWidth:940,margin:'0 auto',padding:12,color:'#eeeaff',font:'15px/1.5 system-ui'}}>
 <div className="crm-toolbar"><h3>Instagram · Highlights</h3><button onClick={()=>refresh(x=>x+1)}>Aktualisieren</button></div>
 <div style={{display:'flex',gap:6,flexWrap:'wrap',margin:'16px 0'}}>{[1,7,30].map(n=><button key={n} aria-pressed={period===n} style={{background:period===n?'#6744bf':undefined}} onClick={()=>select(n)}>{n===1?'Heute':n+' Tage'}</button>)}</div>
 {error?<p role="alert">Abruf fehlgeschlagen. Bitte erneut anmelden oder aktualisieren.</p>:!report?<p>Lädt …</p>:<>
 {Date.now()/1000-report.updated>120&&<p role="alert">Stand veraltet. Erfassung prüfen.</p>}
 <div style={{fontSize:21,fontWeight:600}}>{total} Aufrufe · {sum('all',1)} {period===1?'Besucher (ca.)':'Besuchertage (ca.)'}</div>
 <div style={{margin:'12px 0',display:'flex',gap:24,flexWrap:'wrap'}}><strong>{sum('all',2)} mit Termin · {format(rates('all')[0])}{change('all',0,rates('all')[0])}</strong><strong>{sum('all',3)} mit Anfrage · {format(rates('all')[1])}{change('all',1,rates('all')[1])}</strong></div>
 {period>1&&<Trend report={report} period={period} format={format}/>}
 <div style={{margin:'18px 0 10px',fontSize:14}}>
  <strong>Zeitraumvergleich</strong>
  <div>{windowLabel(since,report.today)} · bis jetzt</div>
  <div style={{color:'#cec4e4'}}>Vergleich mit {windowLabel(previousStart,previousEnd)}</div>
  <div style={{fontSize:13,color:'#cec4e4'}}>{covered?'Pp. = Prozentpunkte. Ohne Besucher in einem der Zeiträume erscheint „—“.':'Für den vollständigen Vergleich fehlen noch frühere Messdaten.'}</div>
 </div>
 {trafficCovered&&<div style={{fontSize:13,color:'#cec4e4',marginBottom:8}}>Die Veränderung der absoluten Zahlen steht in Prozent. „Neu“ bedeutet, dass der Wert von null auf mindestens eins gestiegen ist.</div>}
 <div style={{overflowX:'auto'}}><table style={{width:'100%',borderCollapse:'collapse',color:'inherit',fontSize:14}}><thead><tr>{['Highlight','Aufrufe',period===1?'Besucher ≈':'Besuchertage ≈','Mit Termin','Terminquote','Mit Anfrage','Anfragequote'].map((x,i)=>{
   const active=sort?.column===i
   return <th key={i} scope="col" aria-sort={active?(sort.asc?'ascending':'descending'):undefined} style={{...cell,...(!i?{position:'sticky' as const,left:0,background:'#15112b'}:{}),textAlign:i?'right':'left'}}>
     <button type="button" aria-label={x+' sortieren'} onClick={()=>setSort({column:i,asc:active?!sort.asc:i===0})}
       style={{background:'transparent',border:0,padding:'6px 0',minHeight:32,font:'inherit',color:active?'#d4b4ff':'inherit',cursor:'pointer'}}>
       {x} <span aria-hidden="true" style={{opacity:active?1:0.6}}>{active?(sort.asc?'↑':'↓'):'↕'}</span>
     </button>
   </th>
 })}</tr></thead>
 <tbody>{rows.map(({key,name,values,color})=><tr key={key}><td style={{...cell,textAlign:'left',position:'sticky',left:0,background:'#15112b'}}>{name}<div style={{height:4,marginTop:6,background:'#ffffff14'}}><div style={{height:4,width:(100*sum(key,0)/(total||1))+'%',background:color}}/></div></td>{countCell(key,0)}{countCell(key,1)}{values.flatMap((rate,col)=>{
   const top=rate!==null && rate>0 && rate===best[col]
   return [
     countCell(key,col===0?2:3),
     <td key={'rate'+col} style={{...cell,fontVariantNumeric:'tabular-nums',fontWeight:600,color:top?'#76f4c2':'inherit'}}>
       {top&&<span aria-label="Höchste Quote" title="Höchste Quote">★ </span>}{format(rate)}{change(key,col,rate)}
     </td>
   ]
 })}</tr>)}</tbody></table></div>
 <p style={{color:'#cec4e4'}}>★ Höchste positive Quote je Spalte. Die Quote teilt die jeweilige Zahl der Abschlüsse durch die geschätzten Besuchertage im Zeitraum. Ohne Besucher erscheint „—“. Bei wenigen Besuchen können die Quoten stark schwanken.</p>
 <p style={{color:'#cec4e4'}}>Abschlüsse ab {report.conversionsSince||'–'} · Geschätzte Besucher je Tag mit bestätigter Calendly-Buchung oder erfolgreichem Kontaktformular. Letztes Highlight im selben Tab innerhalb von 30 Minuten, nur mit Zustimmung. Externe Buchungen und Stornos werden nicht erfasst. Eine Person kann in beiden Spalten stehen.</p>
 <p style={{marginTop:18}}>Seit {new Date(report.start).toLocaleDateString('de-DE')} · Stand {new Date(report.updated*1000).toLocaleString('de-DE',{timeZone:'Europe/Berlin'})} (Berlin)</p>
 <p style={{color:'#cec4e4'}}>Gezählt werden erfolgreiche Seitenaufrufe der markierten Links, auch wenn sie geteilt wurden. Pro Tag und Highlight zählen gleiche IP und Browserkennung einmal, in der Gesamtsumme auch über Highlights hinweg nur einmal. Mehrere Tage werden addiert. Das ist eine Schätzung, keine Zahl eindeutiger Personen.</p>
 </>}
 </div>
}

const colors=['#cb99ff','#ff926e','#25dbff','#ff67c2','#bacfff','#8980ff','#ffc94d']
function Trend({report,period,format}:{report:Report,period:number,format:(rate:number|null)=>string}){
 const [metric,setMetric]=useState(2)
 const [hidden,hide]=useState<string[]>([])
 const [offset,setOffset]=useState(0)
 useEffect(()=>setOffset(0),[period])
 const index=Math.max(0,period-1-offset)
 const [compare,toggle]=useState(true)
 const dates=Array.from({length:period},(_,i)=>
   new Date(Date.parse(report.today)-(period-1-i)*86400000).toISOString().slice(0,10))
 const short=(date:string)=>date.slice(8)+'.'+date.slice(5,7)+'.'
 const prior=dates.map(d=>new Date(Date.parse(d)-period*86400000).toISOString().slice(0,10))
 const metrics=['Aufrufe','Besucher','Terminquote','Anfragequote','Terminbuchungen','Anfragen']
 const isRate=metric===2||metric===3
 const isCount=metric===4||metric===5
 const column=isCount?metric-2:metric
 const pointsFor=(id:string,windowDates:string[])=>windowDates.map(date=>{
     const row=report.days[date]?.[id]
     if(date<report.start)return null
     if((isRate||isCount)&&date<(report.conversionsSince||report.start))return null
     const count=row?.[column]??0
     const visitors=row?.[1]??0
     if(isRate&&!visitors)return null
     return {value:isRate?count/visitors:count,count,visitors}
   })
 const series=Object.entries(labels).map(([id,name],i)=>({
   id,name,color:colors[i],points:pointsFor(id,dates),previous:pointsFor(id,prior)
 }))
 const visible=series.filter(s=>!hidden.includes(s.id))
 const values=visible.flatMap(s=>(compare?s.points.concat(s.previous):s.points).flatMap(p=>p?[p.value]:[]))
 const peak=Math.max(0,...values)*(isRate?100:1)
 const step=10**Math.max(0,Math.floor(Math.log10(Math.max(1,peak/4))))
 const countMax=4*step*([1,2,2.5,5,10].find(n=>Number.isInteger(n*step)&&n*step*4>=peak)??10)
 const max=!isRate?countMax:[1,2,5,10,20,40,60,80,100].find(n=>n>=peak)??Math.ceil(peak)
 const x=(i:number)=>100*i/(period-1)
 const y=(value:number)=>100-value*(isRate?10000:100)/max
 const ticks=period===7?[0,2,4,6]:[0,7,14,21,29]
 const metricName=metrics[metric]
 const describe=(p:ReturnType<typeof pointsFor>[number])=>{
   if(!p)return '—'
   if(!isRate)return p.count.toLocaleString('de-DE')
   return p.count+' / '+p.visitors+' · '+format(p.value)
 }
 const group={display:'flex',gap:6,flexWrap:'wrap' as const,alignItems:'center'}
 return <section aria-label="Tagesverlauf" style={{padding:14,margin:'18px 0',border:'1px solid #ffffff24',borderRadius:18,background:'#100c25',minWidth:0}}>
  <div style={{...group,justifyContent:'space-between'}}>
   <h4>Tagesverlauf · {period} Tage</h4>
   <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,132px),1fr))',gap:6,width:'min(100%,474px)'}}>{[0,1,4,5,2,3].map(i=>
    <button key={i} aria-pressed={metric===i} style={{fontSize:13,padding:'8px 4px',background:metric===i?'#6744bf':undefined}} onClick={()=>setMetric(i)}>{metrics[i]}</button>)}</div>
  </div>
  <div style={{...group,marginTop:14}}>
   {series.map(({id,name,color})=>{
    const off=hidden.includes(id)
    return <button key={id} disabled={!off&&visible.length===1} aria-pressed={!off} style={{padding:'6px 9px',fontSize:13,color:off?'#a29bbb':color,border:'1px solid '+(off?'#ffffff20':color+'65'),borderRadius:20}}
      onClick={()=>hide(off?hidden.filter(h=>h!==id):visible.length===1?hidden:[...hidden,id])}>{off?'○':'●'} {name}</button>
   })}
   {!!hidden.length&&<button onClick={()=>hide([])}>Alle zeigen</button>}
  </div>
  <div style={{...group,marginTop:16,gap:12,fontSize:13}}>
   <span><span style={{display:'inline-block',width:26,borderTop:'2px solid',verticalAlign:'middle'}}/> Aktuell · {short(dates[0])} – {short(dates[period-1])}</span>
   <button aria-pressed={compare} aria-label="Vorzeitraum" onClick={()=>toggle(!compare)} style={{color:compare?'#eeeaff':'#b8b2cf',padding:'6px 9px',fontSize:13}}>
    <span style={{display:'inline-block',width:26,borderTop:'2px dashed',verticalAlign:'middle'}}/> Vorzeitraum · {short(prior[0])} – {short(prior[period-1])} {compare?'✓':'+'}
   </button>
  </div>
  {compare&&!visible.some(s=>s.previous.some(Boolean))&&<div style={{color:'#cec4e4',fontSize:13,marginTop:6}}>Für diese Auswahl gibt es im Vorzeitraum noch keine Messwerte.</div>}
  <div style={{position:'relative',height:208,margin:'26px 19px 42px 53px',touchAction:'pan-y',cursor:'crosshair'}}
    onPointerMove={e=>{if(e.pointerType==='mouse'||e.buttons){const rect=e.currentTarget.getBoundingClientRect();setOffset(Math.round((1-Math.min(1,Math.max(0,(e.clientX-rect.left)/rect.width)))*(period-1)))}}}
    onPointerDown={e=>{const rect=e.currentTarget.getBoundingClientRect();setOffset(Math.round((1-(e.clientX-rect.left)/rect.width)*(period-1)))}}>
   {[0,1,2,3,4].map(v=><div key={v} style={{position:'absolute',top:v*25+'%',width:'100%',borderTop:'1px solid #ffffff1f'}}>
    <span style={{position:'absolute',right:'102%',transform:'translateY(-50%)',fontSize:11,color:'#c9c4df',whiteSpace:'nowrap'}}>{(max*(4-v)/4).toLocaleString('de-DE')}{isRate?' %':''}</span>
   </div>)}
   {ticks.map(i=><span key={i} style={{position:'absolute',top:'105%',whiteSpace:'nowrap',left:x(i)+'%',fontSize:'clamp(10px,2.5vw,12px)',transform:'translateX(-50%)',color:'#c9c4df'}}>{short(dates[i])}</span>)}
   <svg role="img" aria-label={metricName+' pro Highlight und Tag'} width="100%" height="100%" style={{position:'absolute',inset:0,width:'100%',height:'100%',overflow:'visible'}}>
    <line x1={x(index)+'%'} x2={x(index)+'%'} y2="100%" stroke="#e9ddff80" strokeDasharray="4 4"/>
    {compare&&visible.map(({id,color,previous})=><g key={id} stroke={color} opacity={0.78} data-prior={id}>
     {previous.map((p,i)=>{
      if(!p)return null
      const prev=previous[i-1]
      return <g key={i}>
       {prev&&<line x1={x(i-1)+'%'} y1={y(prev.value)+'%'} x2={x(i)+'%'} y2={y(p.value)+'%'} strokeWidth={2} strokeDasharray="5 4"/>}
       {(i===index||(!prev&&!previous[i+1]))&&<circle cx={x(i)+'%'} cy={y(p.value)+'%'} r={i===index?8:4} fill="none" strokeWidth={2} strokeDasharray="3 2"/>}
      </g>
     })}
    </g>)}
    {visible.map(({id,color,points})=><g key={id} stroke={color}>
     {points.map((p,i)=>{
      const prev=points[i-1]
      return p&&<g key={i}>
       {prev&&<line x1={x(i-1)+'%'} y1={y(prev.value)+'%'} x2={x(i)+'%'} y2={y(p.value)+'%'} strokeWidth={2.25}/>}
       <circle cx={x(i)+'%'} cy={y(p.value)+'%'} r={i===index?5:3} fill={i===index?color:'#100c25'} strokeWidth={2}/>
      </g>
     })}
    </g>)}
   </svg>
   {!values.length&&<div style={{position:'absolute',inset:'25% 0',display:'grid',placeItems:'center',textAlign:'center',background:'#100c25e6'}}>Noch keine Besucherdaten für diese Auswahl</div>}
  </div>
  <div style={{...group,justifyContent:'space-between'}}>
   <button aria-label="Vorheriger Tag" disabled={index===0} onClick={()=>setOffset(offset+1)}>←</button>
   <div style={{textAlign:'center'}}><strong>{short(dates[index])}{dates[index].slice(0,4)}{offset===0?' · Heute':''}</strong>{compare&&<div style={{fontSize:13,color:'#cec4e4'}}>vs. {short(prior[index])}{prior[index].slice(0,4)}</div>}</div>
   <button aria-label="Nächster Tag" disabled={offset===0} onClick={()=>setOffset(offset-1)}>→</button>
  </div>
  <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,210px),1fr))',gap:8,marginTop:12}}>
   {visible.map(({name,id,color,points,previous})=>{
    const p=points[index],before=previous[index]
    return <div key={id} style={{...group,justifyContent:'space-between',fontSize:13,background:'#ffffff08',borderRadius:9,padding:'8px 10px'}}>
     <span style={{color}}>{name}</span><span>{describe(p)}</span>
     {compare&&<span style={{width:'100%',display:'flex',justifyContent:'space-between',color:'#cec4e4'}}><span>Vorher</span><span>{describe(before)}</span></span>}
    </div>
   })}
  </div>
  <p style={{fontSize:13,color:'#cec4e4',marginBottom:0}}>Tag antippen oder mit den Pfeilen wählen. {isRate?'Abschlüsse je geschätztem Tagesbesucher. Ohne Besucher bleibt die Quote offen.':isCount?'Absolute Tageswerte wie in der Tabelle. Pro Highlight und geschätztem Besucher zählt jede Abschlussart höchstens einmal am Tag.':metric===1?'Geschätzte Besucher je Tag und Highlight.':'Alle erfassten Aufrufe je Tag, einschließlich wiederholter Besuche.'} Tage vor Messbeginn bleiben leer. Gleiche Werte können sich überlagern.</p>
 </section>
}
