import { useLocation } from 'react-router-dom';
import { PhotographyOrbit } from '../components/PhotographyOrbit';
import { usePhotoOrbitArrival } from '../components/photoOrbitArrival';
import { makeOrbit, region } from '../components/photoOrbitRegions';
import type { PhotoOrbitWork, PhotoRegion } from '../components/photoOrbitWorks';

const regions = [
  region('artists', -48, 0, '#916fff', { en: 'Artists', de: 'Artists', es: 'Artistas', ru: 'Артисты' }),
  region('brands', 40, 0, '#06b6d4', { en: 'Brands', de: 'Marken', es: 'Marcas', ru: 'Бренды' }),
  region('events', -5, 68, '#df40ae', { en: 'Events', de: 'Events', es: 'Eventos', ru: 'События' }),
  region('music', -5, -36, '#9062ff', { en: 'Music videos', de: 'Musikvideos', es: 'Videoclips', ru: 'Клипы' }),
  region('weddings', 128, 0, '#e2af55', { en: 'Weddings', de: 'Hochzeiten', es: 'Bodas', ru: 'Свадьбы' }),
  region('short-films', -142, 0, '#48bacb', { en: 'Short films', de: 'Kurzfilme', es: 'Cortometrajes', ru: 'Короткометражки' }),
];

function film(region: PhotoRegion, videoId: string, title: string): PhotoOrbitWork {
  const src = `/lucidverse/film-stills/${videoId}.webp`;
  return { region, videoId, title, src, thumb: src, width: 640, height: 360, category: 'events' };
}

const atlas = makeOrbit(regions, [
  film('artists', 'BPqTFAAC2Sc', 'Cosmic Fusion'),
  film('artists', 'aSMSqcw3UUE', 'Event Showreel'),
  film('brands', 'W3vKqelgV_M', 'Brand Showreel'),
  film('brands', 'dwQQ-DwHLyw', 'Filament spraying'),
  film('events', 'aSMSqcw3UUE', 'Event Showreel'),
  film('events', 'Uzhbw3YcWcY', 'Mannheims lange Nacht der Clubs'),
  film('weddings', 'XRyHbwbO6ZI', 'Arthur & Maria'),
  film('weddings', 'mKHtSbhmf1Q', "The Time Is Now"),
  film('music', '50hbUKu0T1w', 'COCONUT LIFE'),
  film('music', 'PFDPVj7wT-M', 'KIRIC & LUCID — Breathing Exercise'),
  film('music', '2D8vSpkX7bY', 'Wherever It Takes Us'),
  film('music', 'op5NXUMrijI', 'GOKU — LUCID'),
  film('short-films', 'WfrPoyAVnF0', 'Frogging Hell'),
  film('short-films', 'BPqTFAAC2Sc', 'Cosmic Fusion'),
  film('short-films', '0TiAQ2He40w', 'Swedish Bounce'),
]);

export const openingArtwork = [...new Set(atlas.works.map(work => work.thumb))];

export default function Film({ intensity = 1 }: { intensity?: number }) {
  const { state } = useLocation();
  const arrival = usePhotoOrbitArrival(state?.photoArrivalToken);
  return <PhotographyOrbit world="film" atlas={atlas} intensity={intensity} arrival={arrival} />;
}
