const fmt=(n,d=0)=>Number.isFinite(n)?n.toFixed(d):'—';
export function summarize(reports,local,previous,next){
  const result={};
  for(const report of reports){
    for(const r of report.values()){
      if(r.type==='candidate-pair' && r.state==='succeeded' && r.nominated && Number.isFinite(r.currentRoundTripTime))
        result.rtt=r.currentRoundTripTime*1000;
      if(r.type!==(local?'outbound-rtp':'inbound-rtp'))continue;
      const kind=r.kind??r.mediaType;
      const key=r.id+':'+r.ssrc;
      const old=previous.get(key);
      next.set(key,r);
      const dt=r.timestamp-old?.timestamp;
      const delta=k=>r[k]-old?.[k];
      const bytes=delta(local?'bytesSent':'bytesReceived');
      const rate=dt>0&&bytes>=0?bytes*8/dt:NaN;
      const peer=local?report.get(r.remoteId):r;
      if(Number.isFinite(peer?.roundTripTime))result.rtt=peer.roundTripTime*1000;
      const lost=Math.max(0,delta('packetsLost'));
      const loss=local?peer?.fractionLost*100:100*lost/(lost+delta('packetsReceived'));
      if(kind==='audio'){
        result.audio={rate,loss,jitter:peer?.jitter*1000,level:r.audioLevel??report.get(r.mediaSourceId)?.audioLevel};
      }else if(kind==='video'){
        const frames=delta(local?'framesEncoded':'framesDecoded');
        const fps=dt>0&&frames>=0?1000*frames/dt:r.framesPerSecond;
        // Simulcast sends several layers. Show the largest active layer and total bitrate.
        if(Number.isFinite(rate))result.total=(result.total??0)+rate;
        const score=(fps>0?1e8:0)+(r.frameWidth??0);
        if(!result.video||score>result.video.score)result.video={score,fps,loss,size:r.frameWidth?r.frameWidth+'×'+r.frameHeight:'—'};
      }
    }
  }
  return result;
}

export function mountStats(call,name){
  const de=document.documentElement.lang==='de';
  const title=de?'Anrufdiagnose':'Call diagnostics';
  const panel=document.createElement('section'),button=document.createElement('button');
  panel.id='call-stats';
  panel.setAttribute('aria-label',title);
  panel.hidden=true;
  button.id='stats-toggle';
  button.title=title;
  button.setAttribute('aria-label',title);
  button.setAttribute('aria-controls',panel.id);
  button.setAttribute('aria-expanded','false');
  button.innerHTML='<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M2 12h5l3-9 4 18 3-9h5"/></svg>';
  panel.innerHTML='<header><strong></strong><button type="button">×</button></header><div></div><footer></footer>';
  panel.querySelector('strong').textContent=title;
  const close=panel.querySelector('button'),list=panel.querySelector('div');
  close.setAttribute('aria-label',de?'Schließen':'Close');
  panel.querySelector('footer').textContent=de?'Lokal gemessen · RTT zum Server · — keine Daten':'Measured here · RTT to server · — unavailable';
  document.querySelector('.attendance').after(button);
  document.getElementById('session').append(panel);
  let timer,version=0,history=new Map();
  async function refresh(run){
    try{
      const data=await call.reports();
      if(run!==version)return;
      const next=new Map(),cards=[];
      for(const {id,reports} of data){
        const who=name(id);
        if(!who)continue;
        const cache=new Map();
        const {audio:a,video:v,total,rtt}=summarize(reports,id===0,history.get(id)??new Map(),cache);
        next.set(id,cache);
        const card=document.createElement('article');
        const heading=document.createElement('b');
        heading.textContent=(id?'↓ ':'↑ ')+'@'+who;
        card.append(heading);
        const rows=[
          [de?'Spur':'Track','Video','Audio'],
          ['Bitrate',fmt(total)+' kb/s',fmt(a?.rate)+' kb/s'],
          [de?'Verlust':'Loss',fmt(v?.loss,1)+' %',fmt(a?.loss,1)+' %'],
          [de?'Qualität':'Quality',fmt(v?.fps,1)+' FPS','Jitter '+fmt(a?.jitter)+' ms'],
          ['RTT '+fmt(rtt)+' ms',v?.size??'—',Number.isFinite(a?.level)?fmt(a.level*100)+' % '+(de?'Pegel':'level'):'—']
        ];
        for(const row of rows){
          for(const value of row){
            const cell=document.createElement('span');
            cell.textContent=value;
            card.append(cell);
          }
        }
        cards.push(card);
      }
      history=next;
      list.replaceChildren(...cards);
    }catch{if(run===version)list.textContent='—'}
    if(run===version)timer=setTimeout(()=>refresh(run),1500);
  }
  function toggle(open){
    clearTimeout(timer);
    version++;
    history.clear();
    panel.hidden=!open;
    button.setAttribute('aria-expanded',String(open));
    list.replaceChildren();
    if(open)refresh(version);
  }
  button.onclick=()=>toggle(panel.hidden);
  close.onclick=()=>{toggle(false);button.focus()};
  function escape(e){if(e.key==='Escape'&&!panel.hidden){e.stopPropagation();close.click()}}
  document.addEventListener('keydown',escape,true);
  return ()=>{toggle(false);document.removeEventListener('keydown',escape,true);panel.remove();button.remove()};
}
