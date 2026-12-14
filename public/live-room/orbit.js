import {watchPresence} from './presence.js';
const orbit=document.querySelector('#orbit'), main=document.querySelector('main');
const board=document.querySelector('#board'), canvas=orbit.querySelector('canvas'), ctx=canvas.getContext('2d');
const presence=document.querySelector('#presence');
let stopPresence;
function subscribe(){
  stopPresence=watchPresence(online=>{
    presence.textContent=online===null?'Status unbekannt':online?'● Louis online':'Louis offline';
    presence.dataset.online=String(online);
    const lobbyStatus=document.querySelector('#room-presence');
    lobbyStatus.textContent=online===null?'Status unbekannt':online?'● Louis ist im Raum':'Louis ist offline';
    lobbyStatus.dataset.online=String(online);
    if ( !document.querySelector('#visitor').hidden) {
      document.querySelector('#intro').textContent=online===false
        ? 'Ich bin gerade offline. Such dir einen Termin für unser persönliches Gespräch aus.'
        : 'Hier treffen wir uns zu zweit. Mit deinem persönlichen Einladungslink kommst du direkt ins Gespräch.';
    }
  });
}
subscribe();
window.addEventListener('pagehide',()=>stopPresence());
window.addEventListener('pageshow',e=>{if(e.persisted)subscribe();});
let w,h,r,angle=.9,target=angle,last=0,frame=0;
let seed=173;
const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
const stars=Array.from({length:500},()=>[rand(),rand(),rand()]);
const grain=Array.from({length:5000},()=>{
  const inner=rand()<.52, d=inner?1.27+rand()*.45:1.85+rand()*1.08;
  return {d,a:rand()*Math.PI*2,color:inner?['#ecc285','#ab734a','#ffdf9a'][Math.floor(rand()*3)]:['#7796b8','#465e84','#344867'][Math.floor(rand()*3)],size:.4+rand()*1.1};
});
function project(d,a){
  const x=Math.cos(a)*d*r, z=Math.sin(a)*d*r, y=z*.31;
  return {x:w*.5+x*.96-y*.28,y:h*.53+x*.28+y*.96,z};
}
function ring(d,color,front){
  ctx.beginPath();
  const start=front?0:Math.PI;
  for(let n=0;n<=100;n++){const p=project(d,start+n*Math.PI/100);if(n)ctx.lineTo(p.x,p.y);else ctx.moveTo(p.x,p.y);}
  ctx.strokeStyle=color;ctx.lineWidth=Math.max(.6,r*.009);ctx.stroke();
}
function disk(front){
  for(let i=0;i<94;i++){
    const d=i<39?1.27+i*.011:1.85+(i-39)*.02;
    ring(d,i<39?(i%4?'#a56b3d77':'#f9d697bd'):(i%4?'#48618a70':'#7998b27d'),front);
  }
  for(const g of grain){
    const p=project(g.d,g.a+angle);
    if((p.z>=0)!==front)continue;
    ctx.fillStyle=g.color;ctx.fillRect(p.x,p.y,g.size,g.size);
  }
}
function draw(time){
  frame=0;if(orbit.hidden)return;
  const dt=Math.max(0,Math.min(90,time-last));last=time;
  angle=matchMedia('(prefers-reduced-motion: reduce)').matches ? target : angle+(target-angle)*(1-Math.exp(-dt/65));
  ctx.clearRect(0,0,w,h);
  for(const [x,y,t] of stars){ctx.fillStyle=t>.8?'#d8cfc6':'#58667a';ctx.fillRect(((x+Math.sin(angle)*.014*t+1)%1)*w,y*h,t*1.6+.45,t*1.6+.45);}
  disk(false);
  const x=w*.5,y=h*.53;
  const glow=ctx.createRadialGradient(x+r*.36,y+r*.13,r*.62,x,y,r*1.38);
  glow.addColorStop(0,'#ffd89580');glow.addColorStop(1,'#b67a3600');ctx.fillStyle=glow;ctx.fillRect(x-r*1.4,y-r*1.4,r*2.8,r*2.8);
  const shade=ctx.createRadialGradient(x-r*.4,y-r*.36,0,x-r*.27,y-r*.15,r*1.29);
  for(const [offset,color] of [[0,'#100e15'],[.62,'#191821'],[.8,'#39303a'],[.93,'#b58461'],[1,'#ffe0a2']])shade.addColorStop(offset,color);
  ctx.fillStyle=shade;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
  disk(true);
  const p=project(2.07,angle);
  const scale=.83+.17*Math.sin(angle);
  const bx=Math.max(board.offsetWidth*.52+5,Math.min(w-board.offsetWidth*.52-5,p.x));
  board.style.transform='translate('+bx+'px,'+p.y+'px) translate(-50%,-100%) perspective(520px) rotateY('+(-23*Math.cos(angle))+'deg) scale('+scale+')';
  if(Math.abs(target-angle)>.0001)frame=requestAnimationFrame(draw);
}
function wake(){if(!frame&&!orbit.hidden){last=performance.now()-16;frame=requestAnimationFrame(draw);}}
function resize(){w=innerWidth;h=innerHeight;r=Math.min(w*.21,h*.18);const ratio=Math.min(2,devicePixelRatio);canvas.width=w*ratio;canvas.height=h*ratio;ctx.setTransform(ratio,0,0,ratio,0,0);wake();}
resize();window.addEventListener('resize',resize);
let pointer=null,previousX=0;
orbit.onpointerdown=e=>{if(e.target.closest('button'))return;pointer=e.pointerId;previousX=e.clientX;orbit.setPointerCapture(pointer);};
orbit.onpointermove=e=>{if(e.pointerId===pointer){target+=(e.clientX-previousX)*.009;previousX=e.clientX;wake();}};
orbit.onlostpointercapture=()=>{pointer=null;};
orbit.addEventListener('wheel',e=>{e.preventDefault();target+=(e.deltaX||e.deltaY)*.003;wake();},{passive:false});
window.addEventListener('keydown',e=>{if(!orbit.hidden&&['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();target+=e.key==='ArrowLeft'?-.3:.3;wake();}});
function open(){orbit.hidden=true;main.hidden=false;document.querySelector('#back').focus();}
board.onclick=open;
document.querySelector('#back').onclick=()=>{window.top.location.href='/about';};
if(location.hash==='#host' || location.hash==='#lobby' || new URLSearchParams(location.hash.slice(1)).has('invite'))open();
