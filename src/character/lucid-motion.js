import * as THREE from 'three';

// host is an upright Group in scene space. Its child is the imported GLTF scene.
// Destinations are expressed in host.parent coordinates, including seat anchors.
export function createLucidMotion(host, gltf, camera) {
  const mixer = new THREE.AnimationMixer(gltf.scene);
  // The speech take was authored for a portrait crop. Keep the full-body
  // aura running on its own clock across idle/speech fades in this mixer.
  const isAura = track => /^BlueAura(?:Portrait)?\./.test(track.name);
  const idle = gltf.animations.find(c => c.name === 'Schweben');
  const aura = mixer.clipAction(new THREE.AnimationClip('AmbientAura', idle.duration, idle.tracks.filter(isAura)));
  // The mixer caches actions. Bind each take on first use instead of binding
  // all 3,000 tracks while the planets are appearing.
  const clips = new Map(gltf.animations.map(clip => {
    const body = ['Schweben','Sprechen','EnergieButton'].includes(clip.name)
      ? new THREE.AnimationClip(clip.name,clip.duration,clip.tracks.filter(track => !isAura(track)))
      : clip;
    return [clip.name,body];
  }));
  aura.play();
  const once = new Set(['Runterschweben','RunterschwebenLinks','RunterschwebenRechts','FlugLinks','FlugRechts','FlugLinksUnten','FlugRechtsUnten','Backflip','Teleportieren']);
  const fx = new THREE.Group();
  host.add(fx);
  const verts = [];
  for(let i=0;i<42;i++){
    const a=i*2.39996, r=.23+.17*(i%7)/6, z=Math.sin(a)*r;
    const x=Math.cos(a)*r, y=.28+1.4*((i*17)%43)/43;
    verts.push(x,y,z,x+.012,y+.08+.42*(i%9)/8,z);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));
  const material=new THREE.LineBasicMaterial({color:0x9ae5ff,transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending});
  fx.add(new THREE.LineSegments(geo,material));
  fx.visible=false;
  gltf.scene.traverse(o=>{if(o.isSkinnedMesh)o.frustumCulled=false;});
  const trailPositions=new Float32Array(24*2*3);
  const trailGeo=new THREE.BufferGeometry();
  trailGeo.setAttribute('position',new THREE.BufferAttribute(trailPositions,3));
  const indices=[];
  for(let i=0;i<23;i++){const j=2*i;indices.push(j,j+1,j+2,j+1,j+3,j+2);}
  trailGeo.setIndex(indices);
  const trailUV=[];
  for(let i=0;i<24;i++)trailUV.push(i/23,-1,i/23,1);
  trailGeo.setAttribute('uv',new THREE.Float32BufferAttribute(trailUV,2));
  const trailMat=new THREE.ShaderMaterial({
    side:THREE.DoubleSide,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
    uniforms:{power:{value:0},phase:{value:0}},
    vertexShader:`varying vec2 arc;
      void main(){arc=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 arc; uniform float power,phase;
      void main(){
        float u=arc.x, v=arc.y, k=12.*u-phase*13.;
        float wake=smoothstep(.0,.13,u)*(1.-smoothstep(.38,1.,u));
        float w=v-0.155*sin(k)*(.5+u);
        float hot=exp(-92.*w*w);
        float glow=exp(-4.9*w*w);
        float strand=v+.37*sin(k*.76+.9);
        float streak=exp(-295.*strand*strand)*(.42+.35*cos(k+u*5.));
        vec3 col=vec3(.07,.34,.98)*glow*.78 + vec3(.38,.81,1.)*hot*.86 + vec3(.16,.59,1.)*streak;
        gl_FragColor=vec4(col,power*wake*(1.-smoothstep(.83,1.,abs(v))));
      }`
  });
  trailMat.forceSinglePass=true;
  const trail=new THREE.Mesh(trailGeo,trailMat);trail.frustumCulled=false;trail.visible=false;host.parent.add(trail);
  const samples=[], ribbon=Array.from({length:24},()=>new THREE.Vector3());
  let arrival=0,leavingSeat=0;
  const bones=new Map();
  gltf.scene.traverse(o=>{if(o.isBone)bones.set(o.userData.name||o.name,o)});
  const offsets=new Map();
  // Geometry-dependent contact shading. Independent of elapsed time and playback rate.
  const surfaces=[];
  gltf.scene.traverse(o=>{
    if(!o.isMesh || !['HandSkin','Atlas_head','Atlas_body'].includes(o.material?.name))return;
    const material=o.material, hands=material.name==='HandSkin';
    const extra=!!o.geometry.attributes._lucid;
    const amount=hands?.42:.155;
    const factor={value:0}, lift={value:0};
    if(extra)surfaces.push([factor,o,lift,o.morphTargetDictionary?.['Overhead | Shoulder support']]);
    if(material.map){material.map.anisotropy=8;material.map.needsUpdate=true;}
    material.onBeforeCompile=shader=>{
      shader.uniforms.contactWeight=factor;
      shader.uniforms.liftWeight=lift;
      const vary='varying vec3 lucidNormal; varying float crease; varying float fabric; varying float reach;\n';
      shader.vertexShader=vary+(extra?'attribute vec4 _lucid; uniform float contactWeight; uniform float liftWeight;\n':'')+shader.vertexShader.replace('#include <project_vertex>',`
        #include <project_vertex>
        lucidNormal = normalize(transformedNormal);
        fabric=0.;crease=0.;reach=0.;
        ${extra?`
        float seated = contactWeight;
        reach=liftWeight*smoothstep(.138,.185,abs(position.x))*smoothstep(1.015,1.165,position.y);
        crease = _lucid.w*seated;
        fabric = ${hands?'0.':'(1.0-smoothstep(.865,.935,position.y))'};
        vec3 poseNormal=normalize(normalMatrix*_lucid.xyz);
        lucidNormal=mix(lucidNormal,poseNormal,seated*${hands?'.71':'max(.08,fabric*.95)'});
        `:''}
      `);
      shader.fragmentShader=vary+shader.fragmentShader.replace('#include <opaque_fragment>',`
        vec3 n=normalize(lucidNormal);
        float key=dot(n,normalize(vec3(-0.49,0.65,0.67)));
        float rim=pow(max(1.0-abs(n.z),0.),3.0)*max(n.x,0.0);
        vec3 painted=outgoingLight;
        outgoingLight*=1.0+${amount.toFixed(3)}*(key-0.32);
        outgoingLight+=vec3(.025,.055,.10)*rim;
        vec3 weave=painted*(.78+.90*smoothstep(-.40,.75,key));
        float silk=pow(max(0.,dot(n,normalize(vec3(-.33,.68,.84)))),12.);
        weave+=vec3(.009,.011,.014)*silk+rim*vec3(.028,.052,.086);
        outgoingLight=mix(outgoingLight,weave,fabric);
        outgoingLight*=max(.25,1.0-crease*mix(${hands?'.54':'.27'},.74,fabric));
        float supportLight=max(0.,dot(n,normalize(vec3(.13,.25,.96))));
        outgoingLight*=1.+reach*(.14+.27*supportLight);
        outgoingLight+=reach*vec3(.033,.016,.009)*supportLight;
        #include <opaque_fragment>
      `);
    };
    material.customProgramCacheKey=()=> 'lucid-soft-v9-'+material.name;
    material.needsUpdate=true;
  });
  // An upward scan disassembles and reassembles the character at full proportions.
  const source=gltf.scene.getObjectByName('CharacterMotion');
  const inverseHost={value:new THREE.Matrix4()}, gate={value:new THREE.Vector3(0,0,0)};
  const bound=new Map();
  gltf.scene.traverse(o=>{
    if(!o.isMesh)return;
    const m=o.material;
    if(bound.has(m))return;
    const compile=m.onBeforeCompile,key=m.customProgramCacheKey();
    bound.set(m,[compile,m.customProgramCacheKey]);
    m.customProgramCacheKey=()=>key+'-particle-v9';
    m.onBeforeCompile=(shader,renderer)=>{
      compile.call(m,shader,renderer);
      shader.uniforms.lucidSpace=inverseHost;
      shader.uniforms.lucidGate=gate;
      shader.vertexShader='varying vec3 lucidCoord;uniform mat4 lucidSpace;\n'+shader.vertexShader.replace('#include <project_vertex>',`
        #include <project_vertex>
        lucidCoord=(lucidSpace*modelMatrix*vec4(transformed,1.)).xyz;
      `);
      shader.fragmentShader='varying vec3 lucidCoord;uniform vec3 lucidGate;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
        if(abs(lucidGate.x)>.5){
          vec3 q=lucidCoord;
          float n=fract(sin(dot(floor(q*vec3(280.,122.,280.)),vec3(24.67,71.8,92.4)))*4245.76);
          float drift=.041*sin(q.x*34.+q.z*24.+q.y*7.)+.018*sin(q.x*95.-q.y*8.);
          float distanceToEdge=lucidGate.x*(q.y+drift-lucidGate.y);
          if(distanceToEdge+.080*(n-.5)<0.)discard;
          float glow=exp(-abs(distanceToEdge)*14.);
          outgoingLight=mix(outgoingLight,vec3(.11,.35,1.),.46*lucidGate.z)
                        +vec3(.25,1.42,3.8)*glow +vec3(.8,1.,1.)*pow(glow,3.)*1.6;
        }
        #include <opaque_fragment>
      `);
    };
    m.needsUpdate=true;
  });
  // A cool atmospheric rim follows the planet in the viewer. Hand shadows
  // are evaluated on the sphere using the live wrist locations.
  const globe=gltf.scene.getObjectByName('Himmelsplanet');
  const contactL={value:new THREE.Vector3()},contactR={value:new THREE.Vector3()};
  const handL=bones.get('hand.L')||bones.get('handL');
  const handR=bones.get('hand.R')||bones.get('handR');
  let atmosphere;
  if(globe){
    const m=globe.material, compile=m.onBeforeCompile, key=m.customProgramCacheKey();
    m.customProgramCacheKey=()=>key+'-pelagos-v9';
    m.onBeforeCompile=(shader,renderer)=>{
      compile.call(m,shader,renderer);
      shader.uniforms.contactL=contactL;
      shader.uniforms.contactR=contactR;
      shader.vertexShader='varying vec3 pelagosLocal;\n'+shader.vertexShader.replace('#include <project_vertex>',`
        #include <project_vertex>
        pelagosLocal=position;
      `);
      shader.fragmentShader='varying vec3 pelagosLocal;uniform vec3 contactL;uniform vec3 contactR;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
        float angle=max(0.,dot(normal,normalize(vViewPosition)));
        vec3 atmosphereColor=vec3(.035,.49,.95);
        float contactDist=min(distance(contactL,pelagosLocal),distance(contactR,pelagosLocal));
        outgoingLight=outgoingLight*.86+atmosphereColor*(.41*pow(1.-angle,3.)+1.32*pow(1.-angle,9.));
        outgoingLight*=mix(.48,1.,smoothstep(.032,.122,contactDist));
        #include <opaque_fragment>
      `);
    };
    m.needsUpdate=true;
    const glow=new THREE.ShaderMaterial({
      transparent:true,side:THREE.BackSide,blending:THREE.AdditiveBlending,depthWrite:false,
      vertexShader:`varying float incidence;
        void main(){
          vec4 v=modelViewMatrix*vec4(position,1.);
          incidence=abs(dot(normalize(normalMatrix*normal),normalize(v.xyz)));
          gl_Position=projectionMatrix*v;
        }`,
      fragmentShader:`varying float incidence;
       void main(){
        float q=1.38*sqrt(max(0.,1.0-incidence*incidence));
        float a=max(0.,q-1.);
        gl_FragColor=vec4(.118,.61,1.,(.29*exp(-7.*a)+.61*exp(-67.*a))*(1.-smoothstep(.19,.38,a)));
       }`
    });
    atmosphere=new THREE.Mesh(new THREE.SphereGeometry(.358*1.38,88,60),glow);
    atmosphere.raycast=()=>{};
    globe.add(atmosphere);
  }
  function liftPlanet(fade=.72){
    if(state!=='Schweben'||dragging||settling||!globe)return false;
    play('Planetenheben',fade);return true;
  }
  function shadePlanet(){
    if(!globe)return;
    globe.visible=globe.scale.x>.001;
    if(!globe.visible||!handL||!handR)return;
    globe.updateWorldMatrix(true,false);
    globe.worldToLocal(handL.getWorldPosition(contactL.value));
    globe.worldToLocal(handR.getWorldPosition(contactR.value));
    contactL.value.x+=.012;contactL.value.y+=.015;contactL.value.z-=.045;
    contactR.value.x-=.012;contactR.value.y+=.015;contactR.value.z-=.045;
  }


  const count=248, seeds=new Float32Array(count*3);
  for(let i=0;i<count;i++){
    const t=i*2.399963, r=.14+.25*((i*113)%239)/239;
    seeds.set([r*Math.cos(t),((i*97)%251)/251,r*Math.sin(t)],3*i);
  }
  const sparkGeo=new THREE.BufferGeometry();
  sparkGeo.setAttribute('position',new THREE.BufferAttribute(seeds,3));
  const sparkMat=new THREE.ShaderMaterial({
    uniforms:{burst:{value:new THREE.Vector3(0,0,0)}},transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
    vertexShader:`uniform vec3 burst;varying float opacity;
      void main(){vec3 p=position;
       float t=p.y;
       p.y=(t-.5)*burst.z+burst.x;
       opacity=burst.y*(.35+.65*abs(sin(t*97.)));
       p.xz*=.70+.39*t;
       gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
       gl_PointSize=1.6+6.*opacity;
      }`,
    fragmentShader:`varying float opacity; void main(){float v=clamp(1.-2.*length(gl_PointCoord-.5),0.,1.);gl_FragColor=vec4(.44+v*.6,.78+v*.25,1.,opacity*v);}`
  });
  const sparks=new THREE.Points(sparkGeo,sparkMat);sparks.frustumCulled=false;host.add(sparks);
  function updateGate(exit){
    const g=gate.value;
    g.set(0,0,0);
    if(exit!==undefined){
      g.set(1,-.28+2.55*smooth(exit),Math.sin(Math.PI*exit));
    }else if(state==='Teleportieren'){
      if(source){source.scale.setScalar(1);source.position.setScalar(0);}
      const out=elapsed<37/24;
      const u=out?(elapsed-1.153)/.329:(elapsed-1.604)/.337;
      if(u>=0&&out||!out&&u<=1)g.set(out?1:-1,-.28+2.55*smooth(u),Math.sin(Math.PI*THREE.MathUtils.clamp(u,0,1)));
    }else if(leavingSeat>0||arrival>0){
      const u=leavingSeat>0?1-leavingSeat/.36:1-arrival/.34;
      g.set(leavingSeat>0?1:-1,-.23+1.57*smooth(u),Math.sin(Math.PI*u));
    }
    if(g.x){
      host.updateWorldMatrix(true,false);inverseHost.value.copy(host.matrixWorld).invert();
    }
    sparks.visible=g.z>.001;
    sparkMat.uniforms.burst.value.set(g.y,g.z,state==='Meditieren'?.73:1.04);
  }

  const goal=new THREE.Vector3();
  const velocity=new THREE.Vector3();
  const follow={body:0,arm:0,hand:0,foot:0,lift:0};
  let dragging=false, settling=false;
  function restore(){
    for(const [bone,q] of offsets)bone.quaternion.copy(q);
    offsets.clear();
  }
  function lean(name,ax,ay,az){
    const bone=bones.get(name)||bones.get(name.replaceAll('.',''));
    if(!bone)return;
    offsets.set(bone,bone.quaternion.clone());
    const axis=new THREE.Vector3(ax,ay,az);
    const angle=axis.length();
    if(angle<.00001)return;
    const parent=bone.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
    axis.normalize().applyQuaternion(host.getWorldQuaternion(new THREE.Quaternion())).applyQuaternion(parent);
    bone.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(axis,angle));
    bone.updateMatrixWorld(true);
  }
  function startDrag(){
    if(state!=='Schweben')return false;
    goal.copy(host.position);dragging=true;settling=false;return true;
  }
  function dragTo(position){if(dragging)goal.copy(position)}
  function endDrag(){if(dragging){dragging=false;settling=true;velocity.multiplyScalar(.36);}}
  const gaze=new THREE.Vector2(), aim=new THREE.Vector2();
  function inertia(dt){
    const looking=!dragging && !settling && (state==='Schweben'||state==='Sprechen');
    gaze.x=THREE.MathUtils.damp(gaze.x,looking?aim.x:0,10,dt);
    gaze.y=THREE.MathUtils.damp(gaze.y,looking?aim.y:0,10,dt);

    if(dragging||settling){
      const steps=Math.max(1,Math.ceil(dt*120)), h=dt/steps;
      for(let i=0;i<steps;i++){
        velocity.addScaledVector(goal.clone().sub(host.position),h*350);
        velocity.multiplyScalar(Math.exp(-30*h));
        host.position.addScaledVector(velocity,h);
      }
      if(settling&&velocity.lengthSq()<.0001&&host.position.distanceToSquared(goal)<.00001){
        host.position.copy(goal);velocity.setScalar(0);settling=false;
      }
    }
    const damp=(x,y,k)=>THREE.MathUtils.damp(x,y,k,dt);
    const speed=Math.max(.001,host.scale.y);
    const side=Math.tanh(velocity.x/(speed*2.35)),vertical=Math.tanh(velocity.y/(speed*1.9));
    follow.body=damp(follow.body,side,13);follow.arm=damp(follow.arm,side,7);
    follow.hand=damp(follow.hand,follow.arm,12);follow.foot=damp(follow.foot,side,5);
    follow.lift=damp(follow.lift,vertical,8);
    const {body,arm,hand,foot,lift}=follow;
    lean('spine.02',.04*lift-.045*gaze.y,.07*body+.11*gaze.x,-.06*body);
    lean('head',-.07*lift-.15*gaze.y,.16*body+.25*gaze.x,.18*body-.06*hand-.025*gaze.x);
    if(Math.max(...Object.values(follow).map(Math.abs))<.0002)return;
    lean('pelvis',-.045*lift,.07*body,-.18*body);
    for(const [side,k] of [['L',1],['R',-1]]){
      const outer=Math.max(0,-k*arm);
      lean('upper_arm.'+side,.12*Math.abs(arm),.06*hand,-.12*arm+k*(.35*outer+.12*Math.abs(lift)));
      lean('forearm.'+side,-.16*Math.abs(hand),0,-.17*hand);
      lean('hand.'+side,.12*lift,0,-.16*hand);
      lean('thigh.'+side,.085*k*foot,0,-.07*foot+k*.08*Math.abs(foot));
      lean('shin.'+side,.17*Math.abs(foot),0,-.06*foot);
    }
  }
  let current=null, state='', elapsed=0, trip=null, after='Schweben', relocating=false;
  const smooth=x=>{x=THREE.MathUtils.clamp(x,0,1);return x*x*(3-2*x);};
  function play(name,fade=.14) {
    const clip=clips.get(name);
    const next=clip && mixer.clipAction(clip);
    if(!next)throw Error('Missing LUCID clip '+name);
    if(current===next)return;
    dragging=false;settling=false;velocity.setScalar(0);
    const previous=current;
    const ambient = clip => clip==='Schweben'||clip==='Sprechen'||clip==='EnergieButton';
    if(ambient(name)!==ambient(state)){
      if(ambient(name)){aura.enabled=true;aura.setEffectiveWeight(1).fadeIn(fade);}
      else aura.fadeOut(fade);
    }
    current=next; state=name; elapsed=0; relocating=false;
    next.reset().setEffectiveTimeScale(1).setEffectiveWeight(1);
    next.setLoop(once.has(name)?THREE.LoopOnce:THREE.LoopRepeat,once.has(name)?1:Infinity);
    next.clampWhenFinished=once.has(name); next.play();
    if(previous)previous.crossFadeTo(next,fade,false);
  }
  function flyTo(destination, {dive=false,clearStart=false,directionTarget=destination}={}) {
    if(once.has(state)||['Planetenheben','EnergieButton'].includes(state)||arrival>0||leavingSeat>0)return false;
    host.parent.updateWorldMatrix(true,false);camera.updateWorldMatrix(true,false);
    if(state==='Meditieren'||destination.distanceTo(host.position)<.02)return false;
    // Compare the same point on the hovering body at both depths. Projecting
    // just the feet makes a level flight look uphill in a perspective view.
    const project=(p,h)=>host.parent.localToWorld(p.clone().addScaledVector(up,h*host.scale.y)).project(camera);
    const a=project(host.position,.94),b=project(directionTarget,.94);
    const m=camera.projectionMatrix.elements;
    const dx=(b.x-a.x)*Math.abs(m[5]/m[0]);
    const unit=Math.abs(project(host.position,1.94).y-a.y);
    const down=directionTarget===destination ? a.y-b.y>Math.max(unit*.25,Math.abs(dx)*.23) : directionTarget.y<host.position.y;
    const left=(Math.abs(dx)<unit*.05?b.x:dx)<0;
    const floating=down&&!dive;
    trip={start:host.position.clone(),end:destination.clone(),down,floating,clearStart};
    if(floating){
      samples.length=0;
      const straight=Math.abs(dx)<Math.max(.09*unit,.18*(a.y-b.y));
      play('Runterschweben'+(straight?'':left?'Links':'Rechts'),.32);
      return true;
    }
    samples.length=0;
    play((left?'FlugLinks':'FlugRechts')+(down?'Unten':''));return true;
  }
  const up=new THREE.Vector3(0,1,0);
  const ease5=(a,b)=>THREE.MathUtils.smootherstep(elapsed,a,b);
  function flyPath(){
    const {start,end,down}=trip;
    if(trip.floating){
      // Independent ease on each axis. Drift laterally while braking.
      host.position.lerpVectors(start,end,trip.clearStart ? ease5(.105,2.56) : ease5(.22,2.52));
      const dip=Math.min(.047*host.scale.y,.039*start.distanceTo(end));
      host.position.y=THREE.MathUtils.lerp(start.y,end.y,trip.clearStart ? ease5(.49,2.38) : ease5(.16,2.24))
         -dip*ease5(1.46,2.08)*(1-ease5(2.08,2.63));
      return;
    }
    if(!down){
      const u=smooth((elapsed-.24)/1.60);
      host.position.lerpVectors(start,end,u);
      host.position.y-=.14*host.scale.y*Math.sin(Math.PI*u);
      return;
    }
    // Start the pull-out before lateral speed drops. The last few centimetres
    // return upward into the hover, with zero slope at both ends.
    host.position.lerpVectors(start,end,ease5(.22,1.83));
    const dip=Math.min(.08*host.scale.y,.067*start.distanceTo(end));
    host.position.y=THREE.MathUtils.lerp(start.y,end.y,ease5(.245,1.63))
      -dip*ease5(.85,1.47)*(1-ease5(1.47,1.86));
  }
  const heels=['L','R'].map(s=>bones.get('foot.'+s)||bones.get('foot'+s));
  const camPos=new THREE.Vector3(), tangent=new THREE.Vector3(), toward=new THREE.Vector3();
  const normal=new THREE.Vector3(),lastNormal=new THREE.Vector3(),tmp=new THREE.Vector3();
  function flyTrail(){
    trail.visible=false;
    if(!state.startsWith('Flug')||!trip){samples.length=0;return;}
    // Sample the evaluated pose *after* the mixer. Resample a fixed time
    // window so the ribbon follows each bend equally at 30, 60 or 120 Hz.
    const p=heels[0].getWorldPosition(new THREE.Vector3()).lerp(heels[1].getWorldPosition(tmp),.5);
    host.parent.worldToLocal(p);
    if(samples[0]?.time!==elapsed)samples.unshift({p,origin:host.position.clone(),time:elapsed});
    const life=.36;
    while(samples.length>2 && samples.at(-2).time<=elapsed-life)samples.pop();
    const pulse=trip.down?smooth((elapsed-.48)/.34)*(1-smooth((elapsed-1.23)/.44)):
      smooth((elapsed-.44)/.28)*(1-smooth((elapsed-1.42)/.38));
    if(pulse<=.01||samples.length<3)return;
    for(let i=0,j=1;i<ribbon.length;i++){
      const t=elapsed-life*i/(ribbon.length-1);
      while(j<samples.length-1&&samples[j].time>t)j++;
      const a=samples[j-1],b=samples[j];
      const mix=THREE.MathUtils.clamp((a.time-t)/(a.time-b.time),0,1);
      ribbon[i].lerpVectors(a.p,b.p,mix);
      if(trip.down){
        // Keep the source on the boots but advect the wake with the dive.
        // A heel-only trace would draw a hook as the legs pitch upward.
        const drag=tmp.lerpVectors(a.origin,b.origin,mix).sub(host.position);
        const slip=.92-.64*smooth((elapsed-.88)/.48);
        ribbon[i].lerp(drag.multiplyScalar(1.16).add(p),slip);
      }
    }
    host.parent.worldToLocal(camera.getWorldPosition(camPos));
    for(let i=0;i<ribbon.length;i++){
      tangent.subVectors(ribbon[Math.max(0,i-1)],ribbon[Math.min(i+1,ribbon.length-1)]);
      toward.subVectors(camPos,ribbon[i]);
      normal.crossVectors(tangent,toward);
      if(normal.lengthSq()<1e-12)normal.copy(i?lastNormal:up);
      if(i&&normal.dot(lastNormal)<0)normal.negate();
      lastNormal.copy(normal.normalize());
      const half=.133*host.scale.y*(.72+.28*pulse)*(1-.73*i/(ribbon.length-1));
      for(let k=0;k<2;k++)tmp.copy(ribbon[i]).addScaledVector(normal,k?half:-half).toArray(trailPositions,(i*2+k)*3);
    }
    trailGeo.attributes.position.needsUpdate=true;
    trailMat.uniforms.power.value=pulse;
    trailMat.uniforms.phase.value=elapsed;
    trail.visible=true;
  }
  function teleportTo(destination, meditate=false) {
    if(once.has(state)||arrival>0||leavingSeat>0)return false;
    trip={start:host.position.clone(),end:destination.clone()};after=meditate?'Meditieren':'Schweben';
    if(state==='Meditieren'){leavingSeat=.36;return true;}
    play('Teleportieren');return true;
  }
  function update(dt) {
    if(dt>.05){const chunks=Math.ceil(dt/.05);for(let i=0;i<chunks;i++)update(dt/chunks);return;}
    restore();
    if(leavingSeat>0){
      leavingSeat=Math.max(0,leavingSeat-dt);
      const k=smooth(leavingSeat/.36);
      
      fx.visible=true;material.opacity=.8*Math.sin(k*Math.PI);fx.position.y=-.32;
      if(leavingSeat===0){
        current.stop();current=null;play('Teleportieren',0);elapsed=current.time=36/24;
        gltf.scene.scale.setScalar(1);fx.position.y=0;
      }
    }
    elapsed+=dt;
    if(trip&&(trip.floating||state.startsWith('Flug')))flyPath();
    if(state==='Teleportieren' && trip){
      if(elapsed>=37/24 && !relocating){
        host.position.copy(trip.end);relocating=true;
        if(after==='Meditieren'){
          current.stop();current=null;trip=null;play('Meditieren',0);
          arrival=.34;
        }
      }
      const pulse=Math.max(0,1-Math.abs(elapsed-1.37)/.21,1-Math.abs(elapsed-1.78)/.24);
      fx.visible=pulse>0;material.opacity=.9*pulse;fx.scale.set(1+.22*(1-pulse),1+.12*pulse,1);
    }
    mixer.update(dt);
    for(const [u,o,light,i] of surfaces){
      u.value=o.morphTargetInfluences.at(-1);
      light.value=o.morphTargetInfluences[i]??0;
    }
    if(arrival>0){
      arrival=Math.max(0,arrival-dt);
      const reveal=smooth(1-arrival/.34);
      
      fx.visible=arrival>0;material.opacity=.8*Math.sin(reveal*Math.PI);
      fx.position.y=-.32;
      if(arrival===0){fx.position.y=0;gltf.scene.scale.setScalar(1);}
    }
    updateGate();
    inertia(dt);
    flyTrail();shadePlanet();updateButton(dt);
    if(once.has(state) && elapsed>=current.getClip().duration){
      const target=state==='Teleportieren'?after:'Schweben';
      const drift=trip?.floating;
      if(trip)host.position.copy(trip.end);
      const remainder=Math.max(0,elapsed-current.getClip().duration);
      trip=null;fx.visible=false;
      if(drift){
        // Last sample equals Schweben at t=0. Retain the fraction of a frame.
        current.stop();current=null;play(target,0);elapsed=current.time=remainder;mixer.update(0);
      }else play(target,.16);
    }
  }
  play('Schweben',0);
  const button=gltf.scene.getObjectByName('BuildMyWebsite');
  const plasma=gltf.scene.getObjectByName('Energiestrahlen');
  gltf.scene.getObjectByName('Energiekern').visible=false;
  button.material.toneMapped=false;
  plasma.frustumCulled=false;
  const halo=new THREE.Mesh(new THREE.PlaneGeometry(3.2,1.66),new THREE.ShaderMaterial({
    uniforms:{clock:{value:0},extent:{value:new THREE.Vector2()},power:{value:1}},
    transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false,
    vertexShader:`varying vec2 p;
    void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 p;
    uniform float clock,power;
    uniform vec2 extent;
    float g(float x){return exp(-x*x);}
    float pulse(float t,float a,float b){return g((t-a)/b);}
    void main(){
      float t=clock;
      vec3 blue=vec3(.11,.40,1.),violet=vec3(.63,.17,1.);
      vec3 tint=mix(blue,violet,smoothstep(-1.,1.,p.x));
      vec2 size=extent*vec2(1.02,.26292);
      float r=.19956*min(extent.x,extent.y);
      vec2 b=abs(p)-(size-r);
      float d=min(max(b.x,b.y),0.)+length(max(b,0.))-r;
      float outside=smoothstep(-.008,.001,d);
      float rise=smoothstep(2.46,2.95,t);
      vec3 col=rise*tint*(.48+.08*sin(t*4.))*(.77*exp(-abs(d)*14.)+.66*exp(-abs(d)*69.))*(.10+.9*outside);
      col+=rise*tint*(.20*g((p.x+.18*p.y+1.55-(t-3.10)*2.6)/.22))*(1.-outside);
      float charge=smoothstep(1.10,1.85,t)*(1.-smoothstep(2.53,3.04,t));
      float flash=pulse(t,2.62,.205);
      float rad=length(p);
      float a=atan(p.y,p.x);
      float wave=sin(a*5.+t*9.+rad*19.)*.007+cos(a*3.-t*6.+rad*25.)*.012;
      float core=.033+.074*smoothstep(1.46,2.45,t)+.025*flash;
      float ring=abs(rad-core+wave);
      vec3 hot=vec3(.73,.88,1.);
      col+=charge*((.5*violet+blue)*(.75*exp(-rad*5.)+.85*exp(-ring*63.))+hot*1.6*g(rad/core));
      col+=charge*vec3(.43,.58,1.)*pow(.5+.5*cos(a*13.-rad*8.+t*4.+sin(a*7.+t*5.)),8.)*.68*exp(-rad*7.);
      col+=flash*(hot*1.63*g(p.y/.038)*g(p.x/.89)+violet*.78*g(p.y/.19)*g(p.x/.88));
      col+=tint*.52*pulse(t,2.85,.27)*g((length(p*vec2(.69,1.))-(t-2.51)*1.12)/.013);
      vec2 hand=vec2(abs(p.x)-.182,p.y+.323);
      col+=tint*(charge+.29*rise)*(g(length(hand)/.076)+.38*g(length(hand)/.15));
      col+=rise*tint*g((abs(p.x)-size.x)/.13)*g(p.y/.32)*pulse(t,3.04,.21)*.82;
      // Additive blending multiplies by alpha. Preserve the light while
      // leaving unlit parts of the transparent website canvas clear.
      vec3 light=col*power*smoothstep(0.,.19,min(1.60-abs(p.x),.83-abs(p.y)));
      float alpha=min(1.,sqrt(max(light.r,max(light.g,light.b))));
      gl_FragColor=vec4(light/max(.0001,alpha),alpha);
    }`
  }));
  halo.name='CTA_Glow';halo.visible=false;halo.raycast=()=>{};button.parent.add(halo);
  const energyLamp=new THREE.PointLight(0x9caaff,0,1.46,2);
  halo.add(energyLamp);energyLamp.position.set(0,-.095,.21);
  let buttonHover=false, highlight=0;
  function updateButton(dt){
    highlight=THREE.MathUtils.damp(highlight,buttonHover?1:0,13,dt);
    button.visible=button.scale.y>.002;
    plasma.visible=plasma.scale.x>.001;
    halo.visible=state==='EnergieButton' || button.visible;
    if(!halo.visible){energyLamp.intensity=0;return;}
    const t=state==='EnergieButton'?elapsed:5;
    const u=halo.material.uniforms;
    u.clock.value=t;u.extent.value.copy(button.scale);
    u.power.value=state==='EnergieButton'?1+.55*highlight:button.scale.y;
    halo.position.copy(button.position);halo.position.z+=.025;
    energyLamp.intensity=(.058+.24*Math.exp(-((t-2.59)**2)/.14))*smooth((t-1.11)/.66)*u.power.value;
  }
  function createButton(){
    if(state!=='Schweben'||dragging||settling)return false;
    play('EnergieButton',.18);current.setLoop(THREE.LoopOnce,1);current.clampWhenFinished=true;return true;
  }


  return {createButton,button,liftPlanet,
    get buttonReady(){return state==='EnergieButton' && elapsed>=3.3;},
    setButtonHover(on){buttonHover=on;},
    look(x,y){aim.set(x,y);},
    stopSpeech(){if(state==='Sprechen')play('Schweben',.2);},
    speak(){if(state==='Schweben'&&!dragging)play('Sprechen',.21);},update,flyTo,teleportTo,startDrag,dragTo,endDrag,backflip(){if(state==='Schweben'&&!dragging)play('Backflip');},
    get relocated(){return state==='Teleportieren' && relocating;},
    dissolve: updateGate,
    arriveSeated(){play('Meditieren',0);arrival=.34;update(0);},
    meditate(anchor){if(!once.has(state)){if(anchor)host.position.copy(anchor);play('Meditieren',.4);}},
    hover(){if(!once.has(state))play('Schweben',state==='EnergieButton'||state==='Planetenheben'?.55:.3);},get state(){return state;},
    dispose(){halo.removeFromParent();halo.geometry.dispose();halo.material.dispose();energyLamp.dispose();if(atmosphere){globe.remove(atmosphere);atmosphere.geometry.dispose();atmosphere.material.dispose();}host.remove(sparks);sparkMat.dispose();sparkGeo.dispose();for(const [m,[fn,key]] of bound){m.onBeforeCompile=fn;m.customProgramCacheKey=key;m.needsUpdate=true;}mixer.stopAllAction();mixer.uncacheRoot(gltf.scene);host.parent.remove(trail);trailGeo.dispose();trailMat.dispose();host.remove(fx);geo.dispose();material.dispose();}};
}
