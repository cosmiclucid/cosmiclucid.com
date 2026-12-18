import {activeRig,christmas} from './season.mjs';
import {modelBlob,warmIsland} from './modelAssets.js';
import {mountMeetSurface} from './meetSurface.js';
import {createLucidMotion} from './lucid-motion.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const asset = path => new URL(path, location.origin+'/louis/').href;
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const nextFrame = () => new Promise(resolve => requestAnimationFrame(resolve));

// Three packs morph targets into GPU textures on first draw, even after
// compileAsync. Give the head and body their own frames behind the poster.
async function warmPilot(renderer,scene,camera,model,signal) {
  await nextFrame();
  if(signal.aborted)return;
  if(renderer.compileAsync)await renderer.compileAsync(scene,camera);
  else renderer.compile(scene,camera);
  if(signal.aborted)return;
  const maps=new Set(), meshes=[], large=new Set();
  model.traverseVisible(mesh=>{
    if(!mesh.isMesh)return;
    meshes.push(mesh);
    const map=mesh.material?.map;
    if(map?.image?.width>=1024)maps.add(map);
    const count=mesh.geometry.attributes.position.count;
    if(count*mesh.morphTargetInfluences?.length>200000)large.add(mesh);
  });
  for(const map of maps){
    await nextFrame();
    if(signal.aborted)return;
    renderer.initTexture(map);
  }
  for(const part of large){
    await nextFrame();
    if(signal.aborted)return;
    const masks=meshes.map(mesh=>mesh.layers.mask);
    try {
      for(const mesh of meshes)if(mesh!==part)mesh.layers.disableAll();
      renderer.setScissor(0,0,1,1);
      renderer.setScissorTest(true);
      renderer.render(scene,camera);
    } finally {
      renderer.setScissorTest(false);
      meshes.forEach((mesh,i)=>{mesh.layers.mask=masks[i];});
    }
  }
  await nextFrame();
}

// Keep the fetch on the page so it reuses the intro preload. Retain the
// Blob for the native fallback if worker startup is blocked or unavailable.
async function unpackRig(blob,signal) {
  signal.throwIfAborted();
  let worker,timeout,abort;
  try {
    worker=new Worker(new URL('./unpackRig.worker.js',import.meta.url),{type:'module'});
    return await new Promise((resolve,reject)=>{
      abort=()=>reject(signal.reason);
      signal.addEventListener('abort',abort,{once:true});
      worker.onmessage=({data})=>data ? resolve(data) : reject();
      worker.onerror=event=>{event.preventDefault();reject();};
      worker.onmessageerror=()=>reject();
      timeout=setTimeout(reject,8000);
      worker.postMessage(blob);
    });
  } catch {
    signal.throwIfAborted();
    return new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  } finally {
    if(abort)signal.removeEventListener('abort',abort);
    clearTimeout(timeout);
    worker?.terminate();
  }
}

async function loadModel(loader,signal,file,fallback) {
  if(typeof DecompressionStream==='function'){
    try {
      const bytes=await unpackRig(await modelBlob(file),signal);
      signal.throwIfAborted();
      return await loader.parseAsync(bytes,asset('./'));
    } catch(error) {
      if(signal.aborted)throw error;
    }
  }
  return loader.loadAsync(asset(fallback));
}

if(document.querySelector('#studio-intro') && !navigator.connection?.saveData){
  window.addEventListener('lucid-enter',warmIsland,{once:true});
}

class LouisFloat extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({mode:'open'}).innerHTML = '<style>:host{display:block;position:relative;min-width:0;touch-action:pan-y pinch-zoom}canvas,.poster{position:absolute;inset:0;width:100%;height:100%;display:block}.poster{object-fit:contain;pointer-events:none}:host([data-state="ready"]) .poster{display:none}</style><img class="poster" alt=""><canvas aria-hidden="true"></canvas>';
    this.shadowRoot.querySelector('img').src = asset('./louis-poster.webp');
  }
  connectedCallback() {
    if (this.cleanup) return;
    this.dataset.state='loading';
    if (!this.hasAttribute('role')) this.setAttribute('role','img');
    if (!this.hasAttribute('aria-label')) this.setAttribute('aria-label','Schwebender Anime Louis mit violetter Sonnenbrille');
    const canvas = this.shadowRoot.querySelector('canvas');
    const media = matchMedia('(prefers-reduced-motion: reduce)');
    this.userPaused = media.matches;
    const controller = new AbortController();
    const listen = (on, type, fn) => on.addEventListener(type, fn, {passive:true,signal:controller.signal});
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power'});
    } catch (error) {
      this.dataset.state='fallback';
      this.dispatchEvent(new CustomEvent('louis-error',{detail:String(error)}));
      return;
    }
    renderer.setClearColor(0,0);
    renderer.outputColorSpace=THREE.SRGBColorSpace;
    const scene=new THREE.Scene(), actor=new THREE.Group(), target=new THREE.Vector2();
    scene.add(actor);
    const camera=new THREE.OrthographicCamera(-1,1,1,-1,.05,30);
    camera.position.set(0,1.08,4.0); camera.lookAt(0,1.08,0);
    const room=new RoomEnvironment(), pm=new THREE.PMREMGenerator(renderer);
    const env=pm.fromScene(room,.04,.1,100,{size:128}); scene.environment=env.texture;
    room.dispose(); pm.dispose();
    scene.add(new THREE.HemisphereLight(0xfff0e2,0xaab3d2,1.1));
    const key=new THREE.DirectionalLight(0xffe6c6,1.35);key.position.set(-2,3,3);scene.add(key);

    const shadowCanvas=document.createElement('canvas');shadowCanvas.width=256;shadowCanvas.height=128;
    const ctx=shadowCanvas.getContext('2d');ctx.scale(1,.5);
    const grad=ctx.createRadialGradient(128,128,0,128,128,128);
    grad.addColorStop(0,'rgba(39,31,43,.52)');grad.addColorStop(.4,'rgba(39,31,43,.28)');grad.addColorStop(1,'rgba(39,31,43,0)');
    ctx.fillStyle=grad;ctx.fillRect(0,0,256,256);
    const shadowMap=new THREE.CanvasTexture(shadowCanvas);shadowMap.colorSpace=THREE.SRGBColorSpace;
    const shadow=new THREE.Mesh(new THREE.PlaneGeometry(1.05,.14),new THREE.MeshBasicMaterial({map:shadowMap,transparent:true,opacity:.67,depthWrite:false}));
    scene.add(shadow);shadow.position.set(0,.034,-.25);

    let motion,island,shore;
    let model=null, frame=0, previous=0, visible=true, disposed=false, warming=true;
    const draco=new DRACOLoader().setDecoderPath(asset('./draco/')).setWorkerLimit(2);
    function disposeModel(obj) {
      const geos=new Set(),mats=new Set(),textures=new Set(),skeletons=new Set();
      obj.traverse(n=>{if(n.skeleton)skeletons.add(n.skeleton);if(n.geometry)geos.add(n.geometry);if(n.material)for(const m of [].concat(n.material)){mats.add(m);for(const v of Object.values(m))if(v?.isTexture)textures.add(v);}});
      for(const set of [geos,mats,textures,skeletons])for(const x of set)x.dispose();
    }
    const render=()=>renderer.render(scene,camera);
    const offset=new THREE.Vector3(), dragOrigin=new THREE.Vector3();
    let flight, detached=false, dragging=false, speaking=false, voiceTime=-Infinity, pendingFlip=false;
    const units=()=>shore?.units ?? 2*camera.top/(canvas.getBoundingClientRect().height||1);
    const companion=this.closest('.louis-companion');
    const energyLink=companion?.querySelector('.energy-link');
    const ray=new THREE.Raycaster(), point=new THREE.Vector2();
    this.hitButton=(x,y)=>{
      if(!motion?.buttonReady || !motion.button.visible || departure)return false;
      const r=canvas.getBoundingClientRect();
      point.set(2*(x-r.left)/r.width-1,1-2*(y-r.top)/r.height);
      ray.setFromCamera(point,camera);
      return ray.intersectObject(motion.button,false).length>0;
    };
    if(energyLink){
      listen(energyLink,'pointermove',e=>motion?.setButtonHover(this.hitButton(e.clientX,e.clientY)));
      listen(energyLink,'focus',()=>motion?.setButtonHover(true));
      for(const event of ['pointerleave','blur'])listen(energyLink,event,()=>motion?.setButtonHover(false));
    }
    const bounds=new THREE.Box3();
    let settled=0,layoutDirty=true,station=energyLink?.dataset.station;
    // Keep the hold clear of the pending station hint, including cached loads.
    let hintDue=performance.now()+1050;
    const alignButton=()=>{
      if(!energyLink)return;
      const ready=motion.buttonReady && !departure;
      if(!ready){
        if(this.hasAttribute('data-button-ready')){
          this.removeAttribute('data-button-ready');
          energyLink.removeAttribute('style');
          motion.setButtonHover(false);
        }
        return;
      }
      if(!layoutDirty && this.hasAttribute('data-button-ready'))return;
      const r=canvas.getBoundingClientRect(), parent=companion.getBoundingClientRect();
      bounds.setFromObject(motion.button);
      bounds.min.project(camera);bounds.max.project(camera);
      Object.assign(energyLink.style,{
        left:r.left-parent.left+(bounds.min.x+1)*r.width/2+'px',
        top:r.top-parent.top+(1-bounds.max.y)*r.height/2+'px',
        width:(bounds.max.x-bounds.min.x)*r.width/2+'px',
        height:(bounds.max.y-bounds.min.y)*r.height/2+'px'
      });
      this.toggleAttribute('data-button-ready',true);
      layoutDirty=false;
    }
    const lips=[];
    let level=0, amplitude=0;
    this.setVoiceLevel=rms=>{
      amplitude=clamp((Math.sqrt(Math.max(0,rms))-.045)*2.1,0,.92);
      if(rms>0){voiceTime=performance.now();speaking=true;wake();}
    };
    this.stopSpeech=()=>{speaking=false;amplitude=0;motion?.stopSpeech();};
    this.backflip=()=>{
      if(flight||dragging)return;
      pendingFlip=true;
      wake();
    };
    this.beginDrag=()=>{
      this.stopSpeech();
      if(motion?.state==='Meditieren'||motion?.state==='EnergieButton')motion.hover();
      if(motion?.state!=='Schweben')return false;
      if(shore && !detached){shore.detach();detached=true;}
      if(!motion.startDrag())return false;
      dragging=true;
      dragOrigin.copy(actor.position);
      return true;
    };
    this.dragBy=(x,y)=>{
      if(!dragging)return;
      offset.set(x,-y,0).multiplyScalar(units()).add(dragOrigin);
      motion.dragTo(offset);
      wake();
    };
    this.endDrag=()=>{dragging=false;motion?.endDrag();};
    let departure, arrivalVeil, arrivalPending=false;
    const portal=direction=>window.dispatchEvent(new CustomEvent('lucid-portal',{detail:direction}));
    const relocate=(point,sit=false)=>{
      if(!motion.teleportTo(point,sit))return;
      portal('out');
      arrivalPending=true;
    };
    this.depart=(quick=false)=>{
      if(!motion||this.userPaused)return false;
      this.stopSpeech();
      this.endDrag();
      pendingFlip=false;
      if(motion.state==='EnergieButton')motion.hover();
      const sitting=motion.state==='Meditieren';
      const started=motion.teleportTo(actor.position);
      if(!started&&!quick)return false;
      // The full overview gate already plays its own longer buildup.
      if(quick)portal('out');
      arrivalPending=false;
      departure={start:performance.now(),elapsed:0,quick,sitting,started};
      wake();
      return true;
    };
    this.startPlanetFlight=(dx,dy,landX,landY)=>{
      if(!motion)return;
      this.stopSpeech();
      this.endDrag();
      pendingFlip=false;
      const scale=units();
      const start=actor.position.clone();
      const goal=new THREE.Vector3(landX,-landY,0).multiplyScalar(scale).add(start);
      const planet=new THREE.Vector3(dx,-dy,0).multiplyScalar(scale).add(start);
      // A user can drag the pilot onto the exact landing point.
      if(goal.distanceTo(start)<.02)goal.y+=.03;
      let clock=0;
      flight='waiting';
      return seconds=>{
        if(flight==='waiting'){
          if(!motion.flyTo(goal,{clearStart:true,directionTarget:planet}))return null;
          flight=true;
          resize();
        }
        if(departure)return {x:landX,y:landY};
        const next=seconds;
        motion.update(Math.max(0,next-clock));
        clock=next;
        return {x:(actor.position.x-start.x)/scale,y:(start.y-actor.position.y)/scale};
      };
    };
    let covered=!!this.closest('.lv-pilot') && !!document.querySelector('#studio-intro:not([data-ink-released])');
    let checkVisibilityAt=0, concealed=false, lastSteer=-Infinity;
    const draw=time=>{
      frame=0;
      if(disposed||!model||!visible||document.hidden||covered)return;
      // IntersectionObserver still reports a fixed guide as onscreen when
      // the layout hides it behind copy or the booking form.
      if(companion && time>=checkVisibilityAt){
        concealed=getComputedStyle(companion).visibility==='hidden';
        checkVisibilityAt=time+120;
      }
      if(concealed && !flight && !departure && !dragging){
        previous=0;
        frame=requestAnimationFrame(draw);
        return;
      }
      // Don't spend the reveal frames behind the previous route's opaque veil.
      if(arrivalVeil?.isConnected && !departure){
        previous=0;
        frame=requestAnimationFrame(draw);
        return;
      }
      arrivalVeil=null;
      const hint=this.hasAttribute('data-hint');
      // Only the small corner guide idles at 30 Hz. Respond immediately
      // to input and keep flight, speech and the button reveal at full rate.
      if(companion&&!shore&&!flight&&!departure&&!dragging&&!pendingFlip&&!speaking&&!hint&&
        !this.userPaused && time-lastSteer>350 && time-previous<32 &&
        (motion.state==='Schweben'||motion.buttonReady)){
        frame=requestAnimationFrame(draw);
        return;
      }
      const dt=previous?clamp((time-previous)/1000,0,.05):0;previous=time;
      const quietHands=hint||speaking||this.hasAttribute('data-cursor-locked')||departure;
      let buttonStarted=false;
      if(energyLink){
        if(station!==energyLink.dataset.station){
          station=energyLink.dataset.station;
          hintDue=time+1050;
        }
        const offer=!document.querySelector('.solar-journey[data-diving], [data-clear-pilot], [data-finale], body[data-web-station="Partners"]') && time>=hintDue && !quietHands && !pendingFlip && !dragging && !flight && !this.userPaused &&
          !energyLink.hasAttribute('data-hint-active') && !this.hasAttribute('data-departing');
        if(!offer && motion.state==='EnergieButton')motion.hover();
        settled=offer && motion.state==='Schweben'?settled+dt:0;
        if(settled>.25)buttonStarted=motion.createButton();
      }
      if(time-voiceTime>320 && speaking)this.stopSpeech();
      if(pendingFlip && motion.state==='Meditieren')relocate(offset);
      if(pendingFlip && !flight && ['Schweben','Sprechen'].includes(motion.state)){
        motion.stopSpeech();
        motion.backflip();
        if(motion.state==='Backflip')pendingFlip=false;
      }
      if(!departure && shore && !detached && !pendingFlip && motion.state==='Schweben' && !dragging){
        relocate(actor.position,true);
      }
      const seated=motion.state==='Meditieren';
      if((speaking||hint) && !flight && !pendingFlip && !departure)motion.speak();
      else if(!hint&&!speaking&&motion.state==='Sprechen')motion.stopSpeech();
      if(this.hasAttribute('data-cursor-locked'))motion.look(0,0);
      else motion.look(target.x,target.y);
      for(const lip of lips)lip.weights[lip.jaw]=lip.base;
      if(departure){
        // Hold the fully dissolved pose until the destination commits.
        const age=Math.max(0,(time-departure.start)/1000);
        // Compress the hand gesture, leaving time for the particle sweep.
        const fast=departure.sitting?Math.min(.359,age*.72):Math.min(age*5,1.15+age-.23);
        const elapsed=clamp(departure.quick?fast:age,departure.elapsed,1.52);
        if(departure.started)motion.update(elapsed-departure.elapsed);
        else motion.dissolve(Math.min(1,age/.5));
        if(departure.quick && age>=.5)actor.visible=false;
        departure.elapsed=elapsed;
      }else if(flight!==true)motion.update(buttonStarted?0:dt);
      if(arrivalPending && !departure && actor.visible && (motion.state==='Meditieren'||motion.relocated)){
        arrivalPending=false;
        portal('in');
      }
      level=THREE.MathUtils.damp(level,amplitude,amplitude>level?28:10,dt);
      for(const lip of lips){
        lip.base=lip.weights[lip.jaw];
        if(speaking && !flight && motion.state!=='Backflip')lip.weights[lip.jaw]=level;
      }
      if(shore){
        if(!seated && motion.state==='Meditieren')shore.sit();
        if(seated && motion.state!=='Meditieren')shore.stand();
        shore.update(time/1000);
      }
      if(this.dataset.clip!==motion.state){
        if(this.dataset.clip==='Backflip' && motion.state==='Schweben')
          this.dispatchEvent(new Event('lucid-landed',{bubbles:true}));
        this.dataset.clip=motion.state;
      }
      // DOM moves the guide and chat together. Track the host in camera space
      // so the same displacement isn't applied twice to the skinned mesh.
      const center=flight===true?actor.position:offset;
      if(!shore)camera.position.set(center.x,1.08+center.y,4);
      shadow.visible=actor.visible&&!flight&&!island?.visible&&motion.state!=='Teleportieren';
      shadow.position.x=center.x;shadow.position.y=center.y+.034;
      render();
      alignButton();
      if(!this.userPaused||dragging||pendingFlip||motion.state!=='Schweben'&&motion.state!=='Meditieren')frame=requestAnimationFrame(draw);
    };
    const wake=()=>{if(!disposed&&!warming&&model&&visible&&!document.hidden&&!covered&&!frame){previous=0;frame=requestAnimationFrame(draw);}};
    if(covered)listen(window,'lucid-intro-end',()=>{covered=false;wake();});
    this.refresh=wake;
    const resize=()=>{
      if(shore){shore.resize();wake();return;}
      const w=this.clientWidth,h=this.clientHeight;
      if(!w||!h)return;
      const aspect=w/h, height=Math.max(2.42,1.22/aspect);
      layoutDirty=true;
      const wide=flight?3:energyLink?2.12:1.55;
      canvas.style.width=wide*100+'%';canvas.style.left=(1-wide)*50+'%';
      // Extend the canvas and frustum together, retaining the original pixels per unit.
      const tall=(energyLink?1.7:1.5)+(christmas ? .12/height:0);
      canvas.style.height=tall*100+'%';canvas.style.top=(1-tall)*50+'%';
      camera.left=-height*aspect*wide/2;camera.right=-camera.left;camera.top=height*tall/2;camera.bottom=-camera.top;camera.updateProjectionMatrix();
      const ratio=Math.min(window.devicePixelRatio||1,energyLink?2:1.65,1800/(w*wide),1700/(h*tall));
      if(canvas.width!==Math.floor(w*wide*ratio)||canvas.height!==Math.floor(h*tall*ratio)||renderer.getPixelRatio()!==ratio){
        renderer.setDrawingBufferSize(w*wide,h*tall,ratio);
      }
      if(model&&!warming)render();
    };
    const resizeObserver=new ResizeObserver(resize);resizeObserver.observe(this);resize();
    const observer=new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;previous=0;if(visible)wake();});observer.observe(this);
    const steer=ev=>{
      if(this.hasAttribute('data-cursor-locked')||this.userPaused||!visible||(ev.pointerType!=='mouse'||flight))return;
      lastSteer=performance.now();
      const r=this.getBoundingClientRect();
      target.set(clamp((ev.clientX-r.left-r.width/2)*2/innerWidth,-1,1),clamp((r.top+r.height/2-ev.clientY)*2/innerHeight,-1,1));wake();
    };
    listen(window,'pointermove',steer);listen(window,'pointerdown',steer);
    const center=()=>{if(!this.hasAttribute('data-cursor-locked'))target.set(0,0);};
    listen(document.documentElement,'pointerleave',center);
    listen(window,'blur',center);
    listen(window,'pointerup',ev=>{if(ev.pointerType==='touch')center();});
    listen(window,'pointercancel',center);
    listen(document,'visibilitychange',wake);
    listen(media,'change',ev=>{if(ev.matches)this.pause();else this.play();});
    this.cleanup=()=>{
      disposed=true;cancelAnimationFrame(frame);controller.abort();resizeObserver.disconnect();observer.disconnect();
      if(motion?.state==='EnergieButton')motion.hover();
      motion?.dispose();
      if(model)disposeModel(model);
      shore?.dispose();
      if(island)disposeModel(island);
      draco.dispose();env.dispose();shadowMap.dispose();shadow.geometry.dispose();shadow.material.dispose();renderer.dispose();
      this.refresh=null;this.cleanup=null;
    };
    const loader=new GLTFLoader().setDRACOLoader(draco);
    const about=location.pathname.replace(/\/$/,'')==='/about';
    if(about)warmIsland();
    loadModel(loader,controller.signal,activeRig.packed,activeRig.raw).then(async gltf=>{
      await nextFrame();
      if(disposed){disposeModel(gltf.scene);return;}
      const clip=THREE.AnimationClip.findByName(gltf.animations,'Schweben');
      if(!clip){disposeModel(gltf.scene);this.dataset.state='fallback';return;}
      model=gltf.scene;
      actor.add(model);
      model.traverse(mesh=>{
        const jaw=mesh.morphTargetDictionary?.['Face · JawOpen'];
        if(jaw!==undefined)lips.push({jaw,weights:mesh.morphTargetInfluences,base:0});
      });
      const demo=model.getObjectByName('Zielplanet');
      if(demo)demo.visible=false;
      motion=createLucidMotion(actor,gltf,camera);
      // Keep the animated mesh, UVs and hit area, with the current page’s CTA.
      if(energyLink){
        const material=motion.button.material;
        const labelCanvas=document.createElement('canvas');
        labelCanvas.width=1024;
        labelCanvas.height=266;
        const ctx=labelCanvas.getContext('2d');
        const map=new THREE.CanvasTexture(labelCanvas);
        map.flipY=material.map.flipY;
        map.colorSpace=THREE.SRGBColorSpace;
        material.map.dispose();
        material.map=map;
        const label=()=>{
          const glow=ctx.createLinearGradient(0,0,1024,266);
          glow.addColorStop(0,'#3838b6');glow.addColorStop(.5,'#201352');glow.addColorStop(1,'#812ab7');
          ctx.fillStyle=glow;ctx.fillRect(0,0,1024,266);
          ctx.strokeStyle='#c2baff';ctx.lineWidth=7;
          ctx.beginPath();ctx.roundRect(5,5,1014,256,106);ctx.stroke();
          ctx.fillStyle='#fff';ctx.textAlign='center';ctx.textBaseline='middle';
          ctx.font='600 80px system-ui';
          ctx.fillText(energyLink.textContent,512,133,885);
          map.needsUpdate=true;
        };
        label();
        const observer=new MutationObserver(label);
        observer.observe(energyLink,{childList:true,subtree:true,characterData:true});
        controller.signal.addEventListener('abort',()=>observer.disconnect(),{once:true});
      }
      motion.update(0);
      if(this.hasAttribute('data-arrive'))arrivalVeil=document.querySelector('.orbit-flight[aria-hidden="true"]');
      const landing=this.hasAttribute('data-arrive')&&!this.userPaused && location.pathname.replace(/\/$/,'')==='/about';
      if(!landing && this.hasAttribute('data-arrive')&&!this.userPaused){
        motion.teleportTo(actor.position);
        motion.update(37/24+.01);
        arrivalPending=true;
      }
      this.dataset.clip=motion.state;
      if(actor.visible)await warmPilot(renderer,scene,camera,model,controller.signal);
      if(disposed)return;
      warming=false;
      if(about)loadModel(loader,controller.signal,'island-v1.bin','Palmenplanet.glb').then(world=>{
        if(disposed){disposeModel(world.scene);return;}
        const globe=document.querySelector('.meet-sphere');
        if(!globe){disposeModel(world.scene);actor.visible=true;wake();return;}
        island=world.scene;
        const mount=()=>{
          if(disposed||!globe.meetView)return;
          shore=mountMeetSurface({island,actor,scene,renderer,camera,host:this,globe,key});
          if(landing && !departure){
            shore.sit();
            motion.arriveSeated();
            arrivalPending=true;
            actor.visible=true;
          }
          resizeObserver.observe(globe);
          resizeObserver.observe(globe.parentElement);
          listen(globe,'meet-view',()=>{shore.view();wake();});
          wake();
        };
        if(globe.meetView)mount();
        else globe.addEventListener('meet-view',mount,{once:true,signal:controller.signal});
      }).catch(()=>{if(!disposed&&!departure){actor.visible=true;wake();}});
      resize();this.dataset.state='ready';wake();
      this.dispatchEvent(new CustomEvent('louis-ready',{detail:{duration:clip.duration}}));
    }).catch(error=>{if(!disposed){this.dataset.state='fallback';this.dispatchEvent(new CustomEvent('louis-error',{detail:String(error)}));}});
  }
  pause(){this.userPaused=true;this.dispatchEvent(new Event('louis-playstate'));this.refresh?.();}
  play(){this.userPaused=false;this.dispatchEvent(new Event('louis-playstate'));this.refresh?.();}
  get paused(){return this.userPaused;}
  disconnectedCallback(){this.cleanup?.();}
}
if(!customElements.get('louis-float')) customElements.define('louis-float',LouisFloat);
