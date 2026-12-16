import {warmIsland} from '../character/modelAssets.js';
const destinations = [
  { id: 'marketing', title: 'Social Media Marketing', path: '/portfolio/marketing', load: () => import('../pages/Marketing') },
  { id: 'websites', title: 'Websites & Apps', path: '/websites', load: () => import('../pages/Websites') },
  { id: 'photography', title: 'Photography', path: '/portfolio/photography', load: () => import('../pages/Photography') },
  { id: 'production', title: 'Audiovisual Production', path: '/production', load: () => import('../pages/Production') },
  { id: 'audio', title: 'Audio', path: '/portfolio/audio', load: () => import('../pages/Audio') },
  { id: 'film', title: 'Film', path: '/portfolio/film', load: () => import('../pages/Film') },
  { id: 'about', title: 'Meet Louis', path: '/about', load: () => import('../pages/MeetLouis') },
] as const;

export type World = typeof destinations[number];

export const worlds: readonly World[] = destinations;

export function worldPoster(id: World['id']) {
  if(id==='websites')return '/lucidverse/neon-sun.webp';
  if(id==='about')return '/lucidverse/meet-louis-ring.webp';
  return '/lucidverse/' + (id === 'marketing' ? 'marketing-gold' : id) + '.webp';
}

const prepared = new Map<string, Promise<void>>();
export function prepareWorld(world: World) {
  if(world.id==='about')warmIsland();
  const cached = prepared.get(world.id);
  if (cached) return cached;
  // The overview renderer already owns the texture. Only warm it on other routes.
  if (!document.querySelector(`.lv-scene canvas[data-surface="${world.id}"]`)) {
    const image = new Image();
    image.decoding = 'async';
    image.src = world.id === 'production' ? '/lucidverse/solar-convection.png' : '/lucidverse/' + world.id + '-surface.webp';
    void image.decode().catch(() => {});
  }
  const ready = world.load().then(() => {});
  prepared.set(world.id, ready);
  void ready.catch(() => prepared.delete(world.id));
  return ready;
}
