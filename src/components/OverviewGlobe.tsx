import { createElement, useEffect } from 'react';
import { PlanetSurface } from './PlanetSurface';
import type { World } from './planetWorlds';
import '../styles/lucidverse.css';

export function useFitnessGalaxy(still: boolean, covered = false) {
  useEffect(() => {
    if (still) return;
    // Load the standalone public module as-is, including on the Vite dev server.
    // Its custom element upgrades the linked poster when ready.
    if (customElements.get('lucid-fitness') || document.querySelector('script[data-fitness-galaxy]')) return;
    const script = document.createElement('script');
    script.type = 'module';
    script.src = '/fitness-galaxy/lucid-fitness.js';
    script.dataset.fitnessGalaxy = '';
    script.onerror = () => script.remove();
    const install=()=>document.head.append(script);
    if (!covered) install();
    else {
      window.addEventListener('lucid-enter',install,{once:true});
      return ()=>window.removeEventListener('lucid-enter',install);
    }
  }, [still, covered]);
}

export function OverviewGlobe({world, intensity, approaching=false}: {world: World; intensity: number; approaching?: boolean}) {
  return (
    <span className="lv-globe" aria-hidden="true"><span className="lv-globe-body"><PlanetSurface world={world.id} intensity={intensity} approaching={approaching}/></span><span className="lv-ring"/>
      {world.id === 'marketing' && [0, 1, 2].map(i =>
        <span key={i} className="lv-satellite-orbit"><span className="lv-satellite"/></span>)}
      {world.id === 'websites' && <span className="lv-satellite-orbit">
        {['#ae5fff','#35f1cb','#ffa84e','#546bff','#ff539f','#91deff'].map((color,i)=>
          <span key={color} className="lv-satellite" style={{'--start':(180-i*60)+'deg','--moon':color} as React.CSSProperties}/>)}
      </span>}
    </span>
  );
}

export function FitnessGlobe({still}: {still: boolean}) {
  return (
    <span className="lv-globe" aria-hidden="true"><span className="lv-globe-body">
      {createElement('lucid-fitness', { key: still ? 'poster' : 'live', mode: still ? 'poster' : 'auto' },
        <img src="/fitness-galaxy/galaxy.webp" alt="" />)}
    </span></span>
  );
}
