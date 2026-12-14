function delay(ms,signal){return new Promise((resolve,reject)=>{
 if(signal?.aborted)return reject(new DOMException('Aborted','AbortError'));
 const cancel=()=>{clearTimeout(timer);reject(new DOMException('Aborted','AbortError'))};
 const timer=setTimeout(()=>{signal?.removeEventListener('abort',cancel);resolve()},ms);
 signal?.addEventListener('abort',cancel,{once:true});
})}

export function approvedVoiceAdapter({base,getSession,preferStream=true}){
 const adapter={async synthesize(text,{signal}){
  const session=getSession();if(!session)throw Error('Keine aktive Sitzung');
  for(let attempt=0;attempt<15;attempt++){
   const r=await fetch(base+'/api/speech',{method:'POST',headers:{'Content-Type':'application/json','X-Visitor-Token':session.token},body:JSON.stringify({sessionId:session.sessionId,text}),signal});
   if(r.status===422){
    const reason=await r.json().catch(()=>({}));
    throw Object.assign(Error(reason.error||'Speech unavailable'),{code:reason.code});
   }
   if(r.status===429&&attempt<14){const seconds=Math.min(3,Math.max(1,Number(r.headers.get('Retry-After'))||2));await r.body?.cancel();await delay(seconds*1000,signal);continue}
   if(!r.ok){const e=await r.json().catch(()=>({}));throw Error(e.error||'Sprachausgabe nicht verfügbar')}
   if(!r.headers.get('content-type')?.startsWith('audio/wav'))throw Error('Ungültige Audioantwort');
   const bytes=await r.arrayBuffer();try{bytes.lucidTiming=JSON.parse(r.headers.get('x-lucid-timing')||'{}')}catch{}return bytes;
  }
 }};
 if(preferStream)adapter.openStream=async(text,{signal})=>{
  const session=getSession();if(!session)throw Error('Keine aktive Sitzung');
  for(let attempt=0;attempt<15;attempt++){
   const r=await fetch(base+'/api/speech/stream',{method:'POST',headers:{'Content-Type':'application/json','X-Visitor-Token':session.token},body:JSON.stringify({sessionId:session.sessionId,text}),signal});
   if(r.status===422){
    const reason=await r.json().catch(()=>({}));
    throw Object.assign(Error(reason.error||'Speech unavailable'),{code:reason.code});
   }
   if(r.status===429&&attempt<14){await r.body?.cancel();await delay(1000,signal);continue}
   if(!r.ok){await r.body?.cancel();throw Error('Native Sprachausgabe nicht verfügbar')}
   if(!r.headers.get('content-type')?.startsWith('application/x-ndjson')){await r.body?.cancel();throw Error('Ungültiger Audiostream')}
   return {cancel:()=>r.body?.cancel().catch(()=>{}),startBufferMs:400,frames:(async function*(){
    let pending='';const decoder=new TextDecoder();let done=false;
    const reader=r.body.getReader();
    try{
     while(true){const {value:bytes,done:ended}=await reader.read();if(ended)break;pending+=decoder.decode(bytes,{stream:true});if(pending.length>2*1024*1024)throw Error('Audio frame too large');let i;
      while((i=pending.indexOf('\n'))>=0){const line=pending.slice(0,i);pending=pending.slice(i+1);if(!line)continue;const frame=JSON.parse(line);if(frame.type==='error')throw Error(frame.message||'Audioübertragung fehlgeschlagen');if(frame.type==='done')done=true;yield frame}
     }
     if(!done)throw Error('Audio stream incomplete');
    }finally{if(!done)await reader.cancel().catch(()=>{});reader.releaseLock()}
   })()};
  }
 };
 return adapter;
}

