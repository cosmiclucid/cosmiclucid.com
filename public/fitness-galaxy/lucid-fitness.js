// Include this module once. The existing anchor owns all navigation.
const src = file => new URL(file,import.meta.url).href;
class FitnessGalaxy extends HTMLElement {
  connectedCallback(){
    const thisElement=this;
    if(this.detach)return;
    const root=this.shadowRoot||this.attachShadow({mode:'open'});
    root.innerHTML=`<style>
      :host{display:block;position:relative;aspect-ratio:16/9;pointer-events:none}
      :host([hidden]),[hidden]{display:none!important}
      canvas,video,::slotted(img){width:100%;height:100%;position:absolute;inset:0;display:block;object-fit:contain;pointer-events:none}
      video{mask-image:radial-gradient(ellipse 52% 52%,#000 73%,transparent);-webkit-mask-image:radial-gradient(ellipse 52% 52%,#000 73%,transparent)}
    </style><slot></slot><canvas hidden></canvas><video hidden loop muted playsinline preload="none"></video>`;
    const [poster,canvas,video]=root.querySelectorAll('slot,canvas,video');
    const anchor=this.closest('a')||this,controller=new AbortController();
    const on=(t,name,fn)=>t.addEventListener(name,fn,{signal:controller.signal});
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    const small=matchMedia('(pointer:coarse)').matches||navigator.hardwareConcurrency<=4;
    let mode=this.getAttribute('mode')||'auto',stopped=false,seen=false,requested=false,paused=this.hasAttribute('paused');
    let display=0,frame=0,last=0,phase=0,busy=false,draw=null,budget=small?880:1648,count=0;
    let hx=0,hy=0,x=0,y=0,hover=0,inside=false,focused=false;
    const calm=()=>!requested&&(reduced.matches||navigator.connection?.saveData);
    const active=()=>!stopped&&seen&&display>0&&!document.hidden&&!paused&&!calm();
    const show=(el,state)=>{
      if(this.dataset.state===state&&el.hidden===false&&[poster,canvas,video].every(c=>c===el||c.hidden))return;
      for(const c of [poster,canvas,video])c.hidden=c!==el;
      this.dataset.state=state;
    };
    function fallback(){
      if(stopped)return;
      draw?.dispose();draw=null;mode='video';busy=false;show(poster,'poster');sync()
    }
    function run(now){
      frame=0;if(!active()||!draw)return;
      let elapsed=last?now-last:0;
      if(last&&elapsed<(!small&&(inside||focused)?15:31)){frame=requestAnimationFrame(run);return}
      phase=(phase+Math.min(elapsed,100)/8000)%1;last=now;
      let k=1-Math.exp(-elapsed*.006);
      hover+=((inside||focused?1:0)-hover)*k;
      x+=(hx-x)*k;y+=(hy-y)*k;
      const w=Math.min(budget,Math.max(288,Math.ceil(display*Math.min(devicePixelRatio||1,2.25)/16)*16));
      try{draw(phase,w,hover,x,y);show(canvas,'live')}catch(e){fallback();return}
      count=elapsed>57?count+1:Math.max(0,count-1);
      if(count>=18){
        if(w<=512){fallback();return}
        budget=Math.max(512,Math.floor(w*.64/16)*16);count=0;
      }
      frame=requestAnimationFrame(run);
    }
    async function init(){
      busy=true;
      try{
        const {createGalaxy}=await import('./galaxy.js');
        if(stopped)return;
        const d=await createGalaxy(canvas,{small});
        if(stopped||mode==='video'){d.dispose();return}
        draw=d;busy=false;sync()
      }catch(e){fallback()}finally{if(!stopped)thisElement.dataset.prepared="true"}
    }
    function sync(){
      if(stopped)return;
      if(!active()||mode==='poster'){
        cancelAnimationFrame(frame);frame=last=0;video.pause();
        if(calm()||mode==='poster')show(poster,'poster');
      }else if(mode==='video'){
        if(!video.src){video.muted=true;video.src=src('galaxy.mp4')}
        if(video.paused)video.play().catch(()=>{if(active()&&video.paused)show(poster,'poster')});
      }else if(draw){
        if(!frame)frame=requestAnimationFrame(run)
      }else if(!busy)init();
    }
    // Prepare GPU resources while the film is playing. Do not animate behind it.
    const uncover=()=>{paused=false;sync()};
    if(document.querySelector('#studio-intro:not([data-ink-released])')){
      paused=true;
      on(window,'lucid-creation-impact',uncover);
      on(window,'lucid-intro-end',uncover);
      if(!calm() && mode==='auto')init();
    }
    this.play=()=>{requested=true;paused=false;sync()};
    this.pause=()=>{paused=true;sync()};
    on(anchor,'pointerenter',e=>{inside=e.pointerType!=='touch'});
    on(anchor,'pointermove',e=>{
      if(!inside)return;
      const b=this.getBoundingClientRect();hx=(e.clientX-b.left)/b.width*2-1;hy=1-(e.clientY-b.top)/b.height*2;
    });
    on(anchor,'pointerleave',()=>{inside=false;hx=hy=0});
    on(anchor,'focus',()=>focused=true);on(anchor,'blur',()=>focused=false);
    on(document,'visibilitychange',sync);on(reduced,'change',()=>{requested=false;sync()});
    on(canvas,'webglcontextlost',fallback);
    on(video,'playing',()=>{if(active())show(video,'video');else video.pause()});
    on(video,'error',()=>{mode='poster';sync()});
    const io=new IntersectionObserver(([e])=>{seen=e.isIntersecting;sync()});
    const ro=new ResizeObserver(([e])=>{display=e.contentRect.width;sync()});
    show(poster,'poster');io.observe(this);ro.observe(this);
    this.detach=()=>{
      stopped=true;controller.abort();io.disconnect();ro.disconnect();cancelAnimationFrame(frame);
      video.pause();video.removeAttribute('src');video.load();draw?.dispose();draw=null;
      root.replaceChildren();this.detach=this.play=this.pause=null;
    }
  }
  disconnectedCallback(){this.detach?.()}
}
if(!customElements.get('lucid-fitness'))customElements.define('lucid-fitness',FitnessGalaxy);

