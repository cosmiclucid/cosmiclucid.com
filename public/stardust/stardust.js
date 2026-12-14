// LOUIS LUCID • Stardust. Independent of the site's version of Three.js.
const asset = file => new URL(file,import.meta.url).href;
class LucidStardust extends HTMLElement {
  static get observedAttributes(){return ['paused']}
  attributeChangedCallback(){this.sync?.()}
  pause(){this.setAttribute('paused','')}
  play(){this.removeAttribute('paused');this.startRequested?.()}
  connectedCallback(){
    if(this.close)return;
    const host=this,shadow=this.shadowRoot||this.attachShadow({mode:'open'});
    shadow.innerHTML=`<style>
     :host{display:block;position:relative;aspect-ratio:1;pointer-events:none}
     :host([hidden]),[hidden]{display:none!important}
     canvas,video,img{position:absolute;inset:0;display:block;width:100%;height:100%;object-fit:contain}
     video{mask-image:radial-gradient(closest-side,black 79%,transparent 100%);-webkit-mask-image:radial-gradient(closest-side,black 79%,transparent 100%)}
    </style>
    <img alt="" decoding="async">
    <canvas hidden aria-hidden="true"></canvas>
    <video hidden muted playsinline loop preload="none" aria-hidden="true"></video>`;
    if(!this.hasAttribute('aria-hidden')&&!this.hasAttribute('aria-label')){
      this.setAttribute('role','img');this.setAttribute('aria-label','Louis Lucid');
    }
    const [poster,canvas,video]=shadow.querySelectorAll('img,canvas,video');
    poster.src=asset('poster.webp');
    const reduced=matchMedia('(prefers-reduced-motion: reduce)'),controller=new AbortController();
    const on=(target,event,cb)=>target.addEventListener(event,cb,{signal:controller.signal});
    let requested=false,visible=false,dead=false,raf=0,render=null,loading=false,phase=0,prev=0;
    let worker=null,pending=false;
    let mode=host.getAttribute('mode')||'auto',w=0,cap=0,slow=0;
    const lite=mode==='lite'||(mode==='auto'&&(matchMedia('(pointer:coarse)').matches||navigator.hardwareConcurrency<=4));
    let limit=lite?840:1550;
    function show(node,state){
      for(const el of [poster,canvas,video])el.hidden=el!==node;
      if(host.dataset.state!==state)host.dataset.state=state;
    }
    const active=()=>!dead&&visible&&w>0&&!document.hidden&&(requested||(!reduced.matches&&!navigator.connection?.saveData))&&!host.hasAttribute('paused');
    function measure(){
      w=host.clientWidth;
      cap=Math.min(limit,Math.max(1,Math.round(w*Math.min(devicePixelRatio||1,2.5))));
    }
    function fallback(){
      if(dead||mode==='video')return;
      worker?.terminate();worker=null;
      render?.dispose?.();render=null;mode='video';loading=false;show(poster,'poster');sync();
    }
    function tick(now){
      raf=0;if(!active()||!render)return;
      let delta=prev?now-prev:0;
      if(pending||(prev&&delta<(lite?31:15))){raf=requestAnimationFrame(tick);return}
      prev=now;phase=(phase+Math.min(100,delta)/6000)%1;
      try{render(phase,cap,cap);if(!worker)show(canvas,'live')}catch(e){fallback();return}
      slow=delta>53?slow+1:Math.max(0,slow-1);
      if(slow>=20){
        if(limit<=540||cap<435){fallback();return}
        limit=Math.max(540,Math.floor(cap*.67));measure();slow=0;
      }
      raf=requestAnimationFrame(tick);
    }
    async function setup(){
      loading=true;
      try{
        if(canvas.transferControlToOffscreen && window.Worker){
          worker=new Worker(asset('render-worker.js'),{type:'module'});
          worker.onerror=fallback;
          worker.onmessage=({data})=>{
            if(dead||!worker)return;
            if(data==='fallback')return fallback();
            if(data==='ready'){
              // Never queue a backlog of frames when the GPU is busy.
              render=(phase,size)=>{pending=true;worker.postMessage({phase,size})};
              loading=false;sync();
            }else{
              pending=false;
              if(active())show(canvas,'live');
            }
          };
          const offscreen=canvas.transferControlToOffscreen();
          worker.postMessage({canvas:offscreen,lite},[offscreen]);
          return;
        }
        const {initLogo}=await import('./engine.js');
        if(dead)return;
        const draw=await initLogo(canvas,{lite});
        if(dead||mode==='video'){draw.dispose();return}
        render=draw;loading=false;sync();
      }catch(e){fallback()}
    }
    function sync(){
      if(dead)return;
      if(!active()||mode==='poster'){
        cancelAnimationFrame(raf);raf=prev=0;video.pause();
        if((!requested&&(reduced.matches||navigator.connection?.saveData))||mode==='poster')show(poster,'poster');
        return;
      }
      if(mode==='video'){
        if(!video.src){video.muted=true;video.src=asset('fallback.mp4')}
        if(video.paused)video.play().catch(()=>{if(active()&&video.paused)show(poster,'poster')});
      }else if(render){
        if(!raf)raf=requestAnimationFrame(tick);
      }else if(!loading)setup();
    }
    show(poster,'poster');this.sync=sync;this.startRequested=()=>{requested=true;sync()};
    const io=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;sync()});
    const ro=new ResizeObserver(()=>{measure();sync()});
    measure();ro.observe(host);io.observe(host);
    on(document,'visibilitychange',sync);on(reduced,'change',()=>{requested=false;sync()});
    on(video,'playing',()=>{if(active())show(video,'video');else video.pause()});
    on(video,'error',()=>{mode='poster';sync()});
    on(canvas,'webglcontextlost',fallback);
    this.close=()=>{
      dead=true;controller.abort();io.disconnect();ro.disconnect();cancelAnimationFrame(raf);
      worker?.terminate();worker=null;
      video.pause();video.removeAttribute('src');video.load();render?.dispose?.();render=null;
      shadow.replaceChildren();this.close=this.sync=this.startRequested=null;
    };
  }
  disconnectedCallback(){this.close?.()}
}
if(!customElements.get('lucid-stardust'))customElements.define('lucid-stardust',LucidStardust);


