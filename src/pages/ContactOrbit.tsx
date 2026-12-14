import {useEffect,useRef} from 'react';
import {attachPlanet} from '../components/planetRenderer';
import {attachMeetRingDust} from '../components/meetRingDust';
import './MeetLouis.css';

export default function ContactOrbit({animate}:{animate:boolean}){
  const stage=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const node=stage.current!;
    const globe=node.querySelector<HTMLCanvasElement>('.meet-sphere')! as HTMLCanvasElement & {meetView:{pitch:number,angle:number}};
    const surface=attachPlanet(globe,'about');
    const pitch=.27;
    const dust=animate?attachMeetRingDust(node.querySelector('.meet-dust')!,node.querySelector('.meet-ring')!,globe,pitch):null;
    let frame=0,last=0,angle=-.65,disposed=false;
    let paintCoast:((time:number)=>void)|undefined,disposeCoast:(()=>void)|undefined;
    function draw(time:number){
      if(animate)frame=requestAnimationFrame(draw);
      if(last && time-last<48)return;
      angle+=Math.min(100,time-last)*.000044;
      last=time;
      globe.meetView={pitch,angle};
      surface?.setView(angle,pitch);
      dust?.setYaw(angle);
      paintCoast?.(time);
    }
    draw(performance.now());
    // Use the same polar mesh and waterline as Meet Louis, leaving the pilot free.
    void Promise.all([import('three'),import('three/addons/loaders/GLTFLoader.js'),import('../character/meetSurface.js')]).then(async ([T,{GLTFLoader},{mountMeetSurface}])=>{
      if(disposed)return;
      const {scene:island}=await new GLTFLoader().loadAsync('/louis/Palmenplanet.glb');
      const release=()=>island.traverse(mesh=>{
        if(mesh instanceof T.Mesh){
          mesh.geometry.dispose();
          for(const material of [mesh.material].flat()){
            for(const value of Object.values(material))if(value instanceof T.Texture)value.dispose();
            material.dispose();
          }
        }
      });
      if(disposed){release();return;}
      const renderer=new T.WebGLRenderer({alpha:true,antialias:true});
      const camera=new T.OrthographicCamera(-1,1,1,-1,.05,30);
      const scene=new T.Scene(),key=new T.DirectionalLight(0xffefd6,2);
      scene.add(key,new T.HemisphereLight(0xdffaff,0x6997b8,1.9));
      const shore=mountMeetSurface({island,actor:new T.Group(),scene,renderer,camera,host:null,globe,key});
      paintCoast=time=>{shore.view();shore.update(time/1000);renderer.render(scene,camera)};
      const observer=new ResizeObserver(()=>{shore.resize();paintCoast?.(performance.now())});
      observer.observe(globe);
      disposeCoast=()=>{observer.disconnect();shore.dispose();release();renderer.dispose()};
    }).catch(error=>console.warn('Contact island unavailable',error));
    return ()=>{disposed=true;cancelAnimationFrame(frame);disposeCoast?.();surface?.dispose();dust?.dispose()};
  },[animate]);
  return <div className="contact-orbit" ref={stage} aria-hidden="true">
    <div className="meet-ring"/><canvas className="meet-sphere"/><div className="meet-ring meet-front"/><canvas className="meet-dust"/>
  </div>;
}
