import {startTeleportSound} from './experienceSound';

export const gateMs = 1520;
export function openPlanetGate(signal: AbortSignal) {
  void startTeleportSound(signal);
  const flash = document.createElement('div');
  flash.className='planet-gate';
  flash.setAttribute('aria-hidden','true');
  document.body.appendChild(flash);
  const pulse=flash.animate([
    {opacity:0,transform:'scale(.16)'},
    {opacity:.22,transform:'scale(.42)',offset:.42},
    {opacity:.86,transform:'scale(1)',offset:.56},
    {opacity:0,transform:'scale(1.75)'}
  ],{delay:gateMs-420,duration:750,easing:'linear'});
  pulse.finished.finally(()=>flash.remove());
}

// Hold the old view until the pilot has dissolved, even on a slow route load.
export async function leavePlanet() {
  const pilot = document.querySelector<HTMLElement & {depart?:(quick:boolean)=>boolean}>('.louis-companion louis-float');
  if (!pilot) return;
  pilot.dataset.departing = '';
  if (pilot.depart?.(true)) {
    await new Promise(resolve => setTimeout(resolve, 540));
  } else {
    await pilot.animate([{opacity:1},{opacity:0}],{duration:160,fill:'forwards'}).finished.catch(()=>{});
  }
}
