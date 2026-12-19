const key = 'lucid-highlight-v1';
const targets:Record<string,string> = {
  'meet-louis':'/about',fitness:'/coaching',music:'/portfolio/audio',film:'/portfolio/film',
  photo:'/portfolio/photography','web-apps':'/websites',social:'/portfolio/marketing'
};
type Visit = {tag:string,until:number,booking?:boolean,inquiry?:boolean};
const accepted=()=>localStorage.getItem('cookie-consent-v2')==='accepted';
function read():Visit|null {
  try {
    if (!accepted()) return null;
    const v=JSON.parse(sessionStorage.getItem(key)||'null');
    if (!v || !Object.prototype.hasOwnProperty.call(targets,v.tag) || v.until<=Date.now()) return null;
    return v;
  } catch {return null}
}
export function captureHighlight(){
  try {
    if (!accepted()) {sessionStorage.removeItem(key);return}
    const q=new URLSearchParams(location.search);
    if (!q.has('utm_source')) return;
    const tag=q.get('utm_content')||'';
    const host=tag==='fitness'?'fitness.louislucid.com':'louislucid.com';
    if (location.hostname!==host || targets[tag]!==location.pathname ||
        q.get('utm_source')!=='instagram'||q.get('utm_medium')!=='organic_social'||
        q.get('utm_campaign')!=='lucidverse_highlights') {
      sessionStorage.removeItem(key);return;
    }
    const last=read();
    if (last?.tag!==tag) sessionStorage.setItem(key,JSON.stringify({tag,until:Date.now()+1800000}));
  } catch { /* Storage restrictions must not interfere with contact or booking. */ }
}
export function conversion(kind:'booking'|'inquiry'){
  const v=read();
  if (!v || v[kind]) return;
  try {
    sessionStorage.setItem(key,JSON.stringify({...v,[kind]:true}));
    void fetch('https://louislucid.com/ig/convert/'+v.tag+'/'+kind,{
      method:'POST',credentials:'omit',referrerPolicy:'no-referrer',keepalive:true
    }).catch(()=>{});
  } catch { /* leave the completed action intact */ }
}
function scheduled(e:MessageEvent){
  if(e.origin!=='https://calendly.com'||e.data?.event!=='calendly.event_scheduled'||!e.data?.payload?.invitee?.uri)return;
  if(Array.from(document.querySelectorAll<HTMLIFrameElement>('iframe[src^="https://calendly.com/"]')).some(f=>f.contentWindow && f.contentWindow===e.source))conversion('booking');
}
export function listenHighlights(){
  captureHighlight();
  window.addEventListener('fitness:consent-set',captureHighlight);
  window.addEventListener('message',scheduled);
  return ()=>{
    window.removeEventListener('fitness:consent-set',captureHighlight);
    window.removeEventListener('message',scheduled);
  };
}
export function openTrackedCalendar(url:string){
  if(!read()||typeof HTMLDialogElement==='undefined')return false;
  const dialog=document.createElement('dialog');
  dialog.setAttribute('aria-label','Calendly');
  dialog.style.cssText='width:min(980px,96vw);height:90dvh;padding:0;margin:auto;background:white;color:#201c31;border:0;border-radius:16px';
  const close=document.createElement('button');
  close.type='button';close.textContent='Close ×';close.style.cssText='padding:12px 20px;cursor:pointer;color:#342965';
  close.onclick=()=>dialog.close();
  const fallback=document.createElement('a');
  fallback.href=url;fallback.target='_blank';fallback.rel='noopener noreferrer';
  fallback.textContent='Open Calendly externally';fallback.style.cssText='font:14px system-ui;color:#5239bc';
  const frame=document.createElement('iframe');
  frame.title='Calendly';frame.style.cssText='width:100%;height:calc(100% - 54px);border:0;display:block';
  const embed=new URL(url);
  embed.searchParams.set('embed_domain',location.hostname);
  embed.searchParams.set('embed_type','Inline');
  frame.src=embed.href;
  dialog.append(close,fallback,frame);
  dialog.onclose=()=>dialog.remove();
  document.body.append(dialog);
  try{dialog.showModal();return true}catch{dialog.remove();return false}
}
