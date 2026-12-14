import { useEffect, useRef, useState } from 'react';
import { attachPlanet, type PlanetWorld } from './planetRenderer';
import { NearbyPlanets } from './PlanetNavigation';
import { worlds, worldPoster } from './planetWorlds';

export function WorldOpening({ id }: { id: PlanetWorld }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [zoom,setZoom] = useState(1);
  const changeZoom = (factor: number) => setZoom(value => Math.min(1.65, Math.max(.45, value * factor)));
  useEffect(() => {
    const el = canvas.current!;
    const planet = attachPlanet(el,id);
    let yaw = 0, pitch = 0;
    planet?.setView(yaw,pitch);
    function move(dx: number,dy: number) {
      yaw -= dx * .006; pitch = Math.max(-1.5,Math.min(1.5,pitch+dy*.006)); planet?.setView(yaw,pitch);
    }
    function wheel(e: WheelEvent) {
      e.preventDefault();
      if (e.ctrlKey) changeZoom(Math.exp(-e.deltaY*.01)); else move(-e.deltaX,-e.deltaY);
    }
    function down(e: PointerEvent) { if(e.button===0) el.setPointerCapture(e.pointerId); }
    function drag(e: PointerEvent) { if(el.hasPointerCapture(e.pointerId)) move(e.movementX,e.movementY); }
    el.addEventListener('wheel',wheel,{passive:false}); el.addEventListener('pointerdown',down); el.addEventListener('pointermove',drag);
    return () => { planet?.dispose(); el.removeEventListener('wheel',wheel); el.removeEventListener('pointerdown',down); el.removeEventListener('pointermove',drag); };
  },[id]);
  return <section className="world-opening" aria-label={worlds.find(w=>w.id===id)?.title}>
    <canvas ref={canvas} className="world-orb" style={{transform:`scale(${zoom})`,backgroundImage:`url(${worldPoster(id)})`}}/>
    <NearbyPlanets id={id} intensity={.6} visible={zoom < .9}/>
    <div className="world-opening-controls"><button onClick={()=>changeZoom(.77)} aria-label="Zoom out">−</button>
    <a href="#world-content">Explore {worlds.find(w=>w.id===id)?.title} ↓</a>
    <button onClick={()=>changeZoom(1/.77)} aria-label="Zoom in">+</button></div>
  </section>;
}
