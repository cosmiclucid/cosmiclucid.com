import * as THREE from 'three';

// Model units, measured from the sandbank origin in Palmenplanet.glb.
const seat = new THREE.Vector3(0, .35, .55);
const radius = 8.15;
const yAxis = new THREE.Vector3(0,1,0);
const sag = r => radius - Math.sqrt(radius*radius-r*r);

function shapeCoast(island) {
  // Drape the bank around the ocean, preserving the flat seat and palm roots.
  // Bake a polar height profile for the shallow water and breaking foam.
  const bins = 256;
  const shore = new Float32Array(bins);
  const local = new THREE.Vector3();
  island.updateMatrixWorld(true);
  island.traverse(mesh=>{
    if(!mesh.isMesh)return;
    const name=mesh.userData.name || mesh.name;
    if(/^(Orbit|Pelagisches|Äquator)/.test(name)){mesh.visible=false;return;}
    const bank=name.startsWith('Insel');
    mesh.receiveShadow=true;
    mesh.castShadow=!bank;
    // Align each trunk cross-section with the crown, also in side view.
    if(name.includes('Stamm')){
      const pos=mesh.geometry.attributes.position;
      const rings=new Map();
      for(let i=0;i<pos.count;i++){
        const y=pos.getY(i);
        if(!rings.has(y))rings.set(y,new THREE.Box3());
        rings.get(y).expandByPoint(local.fromBufferAttribute(pos,i));
      }
      const top=rings.get(Math.max(...rings.keys())).getCenter(new THREE.Vector3());
      for(let i=0;i<pos.count;i++){
        rings.get(pos.getY(i)).getCenter(local);
        pos.setX(i,pos.getX(i)+top.x-local.x);
        pos.setZ(i,pos.getZ(i)+top.z-local.z);
      }
      pos.needsUpdate=true;
      mesh.geometry.computeVertexNormals();
      mesh.geometry.computeBoundingSphere();
      return;
    }
    const bend=r=>sag(r)*THREE.MathUtils.smoothstep(r,.6,1.3);
    if(name.startsWith('Küstenkiesel')){
      mesh.position.y-=bend(Math.hypot(mesh.position.x,mesh.position.z));
      return;
    }
    if(!bank && !name.startsWith('Strandgras'))return;
    const geo=mesh.geometry, pos=geo.attributes.position, color=geo.attributes.color;
    for(let i=0;i<pos.count;i++){
      local.fromBufferAttribute(pos,i);
      const {x,y,z}=local, r=Math.hypot(x,z);
      pos.setY(i,y-bend(r));
      if(bank && y>=0){
        // The GLB has a black contact shadow baked into the vertex colors.
        // Restore grass and sand beneath the seat so only the live shadow moves.
        if(color && Math.abs(x)<.57 && z>.25 && z<1.17){
          const mix=THREE.MathUtils.smoothstep(r,.68,1.08);
          const shade=1-THREE.MathUtils.smoothstep(color.getX(i),.03,.28+.28*mix);
          const grain=1+.09*Math.sin(x*193+z*154);
          const lift=(v,base)=>THREE.MathUtils.lerp(v,base*grain,shade);
          color.setXYZ(i,lift(color.getX(i),.29+.35*mix),
            lift(color.getY(i),.33+.13*mix),lift(color.getZ(i),.15+.09*mix));
        }
        const bin=Math.floor((Math.atan2(z,x)/Math.PI*.5+.5)*bins)%bins;
        shore[bin]=Math.max(shore[bin],r);
      }
    }
    pos.needsUpdate=true;
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    if(bank){
      mesh.material.color.multiplyScalar(.62);
      mesh.material.envMapIntensity=.45;
    }
  });
  const bytes=new Uint8Array(bins);
  for(let i=0;i<bins;i++){
    const at=k=>shore[(i+k+bins)%bins];
    bytes[i]=Math.round(255*(at(-1)+2*at(0)+at(1))/10);
  }
  const texture=new THREE.DataTexture(bytes,bins,1,THREE.RedFormat);
  texture.wrapS=THREE.RepeatWrapping;
  texture.magFilter=texture.minFilter=THREE.LinearFilter;
  texture.needsUpdate=true;
  return texture;
}

export function mountMeetSurface({island,actor,scene,renderer,camera,host,globe,key}){
  const profile=shapeCoast(island);
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate=false;
  key.castShadow=true;
  key.shadow.mapSize.set(512,512);
  Object.assign(key.shadow.camera,{left:-3,right:3,bottom:-3,top:3,near:.1,far:16});
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.normalBias=.012;
  const sun=new THREE.Vector3(.64,.74,.36).normalize().multiplyScalar(9);
  actor.traverse(mesh=>{
    if(mesh.isMesh && !mesh.material.transparent)mesh.castShadow=true;
  });
  const planet=new THREE.Group(), beach=new THREE.Group();
  scene.add(planet);
  planet.add(beach);
  // Keep the island centered on the north pole, on the planet's spin axis.
  beach.position.y=radius;
  beach.add(island,key.target);
  // A depth-only sphere matches the analytic disc drawn by planetRenderer.
  // Its hidden half occludes the sand, fronds and character in one depth test.
  const ocean=new THREE.Mesh(new THREE.SphereGeometry(radius,192,128),
    new THREE.MeshBasicMaterial({colorWrite:false}));
  ocean.renderOrder=-100;
  planet.add(ocean);
  const wash=new THREE.Mesh(new THREE.SphereGeometry(radius+.002,192,48,0,2*Math.PI,0,.32),
    new THREE.ShaderMaterial({
      uniforms:{shore:{value:profile},clock:{value:0}},
      transparent:true,depthWrite:false,
      vertexShader:`
        varying vec2 coast;
        void main(){
          coast=position.xz;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader:`
        uniform sampler2D shore;
        uniform float clock;
        varying vec2 coast;
        void main(){
          float a=atan(coast.y,coast.x);
          float d=length(coast)-2.5*texture2D(shore,vec2(.5+a/6.2831853,.5)).r;
          float ripple=.018*sin(19.*a+clock)+.009*sin(51.*a-clock*1.7);
          float foam=1.-smoothstep(.012,.065,abs(d-.06+ripple+.028*sin(3.*a+clock)));
          float shelf=1.-smoothstep(.04,.62,d+ripple*3.);
          float glint=pow(.5+.5*cos(d*45.+clock*2.+ripple*85.),6.);
          vec3 c=mix(vec3(.015,.42,.42),vec3(.28,.92,.79),smoothstep(.0,.17,d));
          gl_FragColor=vec4(mix(c,vec3(.95,1.,1.),foam),shelf*(.37+.19*glint+.38*foam));
        }`
    }));
  wash.renderOrder=-1;
  planet.add(wash);
  const canvas=renderer.domElement;
  const root=host?.shadowRoot;
  const companion=host?.closest('.louis-companion');
  const stage=globe.closest('.meet-planet,.contact-orbit');
  const point=new THREE.Vector3(), spin=new THREE.Quaternion();
  let pixels=1, detached=false;
  // Render in the planet layer; keep the accessible HTML hit area over LUCID.
  canvas.className='meet-shore';
  canvas.removeAttribute('style');
  stage.appendChild(canvas);
  function view(){
    const {angle,pitch}=globe.meetView;
    planet.rotation.set(pitch,0,0);
    planet.quaternion.multiply(spin.setFromAxisAngle(yAxis,-angle));
    beach.localToWorld(point.copy(seat));
    key.position.copy(point).add(sun);
    renderer.shadowMap.needsUpdate=true;
    if(!detached){
      companion?.style.setProperty('--meet-landing-x',point.x*pixels+'px');
      companion?.style.setProperty('--meet-landing-y',point.y*pixels+'px');
      if(actor.parent===scene)actor.position.copy(point);
    }
  }
  function resize(){
    pixels=globe.offsetWidth/(2*radius);
    const w=detached?stage.clientWidth:Math.ceil(2.4*radius*pixels);
    const h=detached?stage.clientHeight:Math.ceil(1.38*radius*pixels);
    const center=globe.offsetTop;
    const top=detached?0:center-1.6*radius*pixels;
    canvas.style.cssText='width:'+w+'px;height:'+h+'px;top:'+top+'px';
    companion?.style.setProperty('--meet-land-height',2.42*pixels+'px');
    camera.left=-w/(2*pixels);camera.right=-camera.left;
    camera.top=(center-top)/pixels;camera.bottom=camera.top-h/pixels;
    camera.position.set(0,0,15);
    camera.updateProjectionMatrix();
    const ratio=Math.min(2,window.devicePixelRatio||1,2000/Math.max(w,h));
    if(canvas.width!==Math.floor(w*ratio)||canvas.height!==Math.floor(h*ratio)||renderer.getPixelRatio()!==ratio){
      renderer.setDrawingBufferSize(w,h,ratio);
    }
    view();
  }
  resize();
  return {
    view,resize,
    get units(){return 1/pixels;},
    sit(){beach.add(actor);actor.position.copy(seat);renderer.shadowMap.needsUpdate=true;},
    stand(){
      renderer.shadowMap.needsUpdate=true;
      scene.add(actor);
      actor.position.copy(point);
    },
    detach(){
      detached=true;
      scene.add(actor);
      actor.position.copy(point);
      // Orthographic projection keeps the size constant in front of the ocean.
      actor.position.z=radius+1.6;
      resize();
    },
    update(time){
      // Teleport clips can restore their initial destination mid-turn.
      if(!detached && actor.parent===scene)actor.position.copy(point);
      wash.material.uniforms.clock.value=time;
    },
    dispose(){
      key.shadow.dispose();profile.dispose();wash.geometry.dispose();wash.material.dispose();
      ocean.geometry.dispose();ocean.material.dispose();
      canvas.removeAttribute('style');canvas.className='';
      if(root)root.appendChild(canvas);else canvas.remove();
      for(const key of ['--meet-land-height','--meet-landing-x','--meet-landing-y'])companion?.style.removeProperty(key);
    }
  };
}
