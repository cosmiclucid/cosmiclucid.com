let photoPreload: Promise<unknown> | undefined;
export function warmPhotography() {
  photoPreload ??= Promise.all([
    import('../pages/Photography').then(() => document.fonts.load('36px Michroma', 'Photography')),
    Promise.all([import('./photoOrbitRegions'), import('./photoOrbitWorks')]).then(([{ photoPositions }, { photoOrbitWorks }]) => {
      // These are the exact covers and backing prints visible on arrival.
      const openingYaw = -.12;
      const frontRegions = new Set(photoPositions.filter(({ stack }) => stack.layer === 3 &&
        Math.cos(stack.latitude) * Math.cos(stack.longitude - openingYaw) > -.10).map(site => site.regionIndex));
      for (const [i, site] of photoPositions.entries()) {
        if (!site.stack.layer || !frontRegions.has(site.regionIndex)) continue;
        const image = new Image();
        image.decoding = 'async';
        image.fetchPriority = 'low';
        image.src = photoOrbitWorks[i].thumb;
        void image.decode().catch(() => {});
      }
    }),
  ]).catch(() => { photoPreload = undefined; });
}

const warming = new Set<string>();
export function warmGallery(world: string) {
  if (world === 'photography') return void warmPhotography();
  if ((world !== 'film' && world !== 'audio') || warming.has(world)) return;
  warming.add(world);
  const page = world === 'film' ? import('../pages/Film') : import('../pages/Audio');
  void page.then(({ openingArtwork }) => {
    for (const url of openingArtwork) {
      const image = new Image();
      image.decoding = 'async';
      image.src = url;
      void image.decode().catch(() => warming.delete(world));
    }
  }).catch(() => warming.delete(world));
}
