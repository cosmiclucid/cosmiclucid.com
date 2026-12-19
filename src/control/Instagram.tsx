import {useEffect,useState} from 'react'
const labels={'meet-louis':'Meet Louis',fitness:'Fitness',music:'Music',film:'Film',photo:'Photo','web-apps':'Web & Apps',social:'Social Media'}
type Report={conversionsSince?:string,today:string,start:string,updated:number,days:Record<string,Record<string,number[]>>}
export default function Instagram({api}:{api:(name:string)=>Promise<unknown>}){
 const [report,set]=useState<Report>(),[period,select]=useState(7),[error,fail]=useState(false),[reload,refresh]=useState(0)
 useEffect(()=>{
  let active=true
  async function load(){try{
   const data=await api('instagram') as Report
   if(active){set(data);fail(false)}
  }catch{if(active)fail(true)}}
  load();const timer=setInterval(load,30000)
  return ()=>{active=false;clearInterval(timer)}
 },[api,reload])
 const since=report?new Date(Date.parse(report.today)-(period-1)*86400000).toISOString().slice(0,10):''
 const days=Object.entries(report?.days||{}).filter(([date])=>date>=since)
 const sum=(key:string,index:number)=>days.reduce((acc,[,row])=>acc+(row[key]?.[index]||0),0)
 const total=sum('all',0)
 const percent=new Intl.NumberFormat('de-DE',{style:'percent',minimumFractionDigits:1,maximumFractionDigits:2})
 const rates=(key:string)=>{
   const visitors=sum(key,1)
   return [2,3].map(index=>visitors ? sum(key,index)/visitors : null)
 }
 const rows=Object.entries(labels).map(([key,name])=>({key,name,values:rates(key)}))
 const best=[0,1].map(i=>Math.max(0,...rows.map(row=>row.values[i]??0)))
 function format(rate:number|null){
   if(rate===null)return '—'
   if(rate>0 && rate<0.0001)return '< 0,01 %'
   return percent.format(rate)
 }
 const cell={padding:'12px 8px',whiteSpace:'nowrap' as const,borderBottom:'1px solid #ffffff20',textAlign:'right' as const}
 return <div style={{maxWidth:940,margin:'0 auto',padding:12,color:'#eeeaff',font:'15px/1.5 system-ui'}}>
 <div className="crm-toolbar"><h3>Instagram · Highlights</h3><button onClick={()=>refresh(x=>x+1)}>Aktualisieren</button></div>
 <div style={{display:'flex',gap:6,flexWrap:'wrap',margin:'16px 0'}}>{[1,7,30].map(n=><button key={n} aria-pressed={period===n} style={{background:period===n?'#6744bf':undefined}} onClick={()=>select(n)}>{n===1?'Heute':n+' Tage'}</button>)}</div>
 {error?<p role="alert">Abruf fehlgeschlagen. Bitte erneut anmelden oder aktualisieren.</p>:!report?<p>Lädt …</p>:<>
 {Date.now()/1000-report.updated>120&&<p role="alert">Stand veraltet. Erfassung prüfen.</p>}
 <div style={{fontSize:21,fontWeight:600}}>{total} Aufrufe · {sum('all',1)} {period===1?'Besucher (ca.)':'Besuchertage (ca.)'}</div>
 <div style={{margin:'12px 0',display:'flex',gap:24,flexWrap:'wrap'}}><strong>{sum('all',2)} mit Termin · {format(rates('all')[0])}</strong><strong>{sum('all',3)} mit Anfrage · {format(rates('all')[1])}</strong></div>
 <div style={{overflowX:'auto'}}><table style={{width:'100%',borderCollapse:'collapse',color:'inherit',fontSize:14}}><thead><tr>{['Highlight','Aufrufe',period===1?'Besucher ≈':'Besuchertage ≈','Mit Termin','Terminquote','Mit Anfrage','Anfragequote'].map((x,i)=><th key={x} style={{...cell,textAlign:i?'right':'left'}}>{x}</th>)}</tr></thead>
 <tbody>{rows.map(({key,name,values},i)=><tr key={key}><td style={{...cell,textAlign:'left'}}>{name}<div style={{height:4,marginTop:6,background:'#ffffff14'}}><div style={{height:4,width:(100*sum(key,0)/(total||1))+'%',background:['#c68bff','#b875ff','#25dbff','#ff67c2','#bacfff','#9274ff','#ffc56b'][i]}}/></div></td><td style={cell}>{sum(key,0)}</td><td style={cell}>{sum(key,1)}</td>{values.flatMap((rate,col)=>{
   const top=rate!==null && rate>0 && rate===best[col]
   return [
     <td key={'count'+col} style={cell}>{sum(key,col+2)}</td>,
     <td key={'rate'+col} style={{...cell,fontVariantNumeric:'tabular-nums',fontWeight:600,color:top?'#76f4c2':'inherit'}}>
       {top&&<span aria-label="Höchste Quote" title="Höchste Quote">★ </span>}{format(rate)}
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
