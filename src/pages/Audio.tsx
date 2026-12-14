import { useLocation } from 'react-router-dom';
import { usePhotoOrbitArrival } from '../components/photoOrbitArrival';
import { PhotographyOrbit } from '../components/PhotographyOrbit';
import { makeOrbit, region } from '../components/photoOrbitRegions';
import type { PhotoOrbitWork, PhotoRegion } from '../components/photoOrbitWorks';
const categories = [
  {
    id: 'music' as const,
    videoIds: [
      'https://www.youtube.com/watch?v=op5NXUMrijI',
      'https://www.youtube.com/watch?v=BPqTFAAC2Sc',
    ],
  },
  {
    id: 'sound-design' as const,
    videoIds: [
      'https://www.youtube.com/watch?v=vU2lWOaB5yI',
      'https://www.youtube.com/watch?v=WfrPoyAVnF0&list=PLiaJ9onQC8P1jYGX85nY4YqA7oxTPgM-y&index=8',
    ],
  },
  {
    id: 'cosmic-concerts' as const,
    videoIds: [
      'https://www.youtube.com/watch?v=WhMLVbQWAQQ&t=402s',
      'https://www.youtube.com/watch?v=7F3Ady08O8c',
      'https://www.youtube.com/watch?v=SSiMHrGY3Yw&t=262s',
    ],
  },
];

const secretOffer = 'https://buy.stripe.com/8x214o3t052l4uv0aT1Jm04';
const sector = (id: PhotoRegion, longitude: number, latitude: number, light: string, title: string) =>
  region(id, longitude, latitude, light, { en: title, de: title, es: title, ru: title });
const audioRegions = [
  sector('music', -34, 0, '#a278ff', 'Music'),
  sector('sound-design', 36, 0, '#4bd3ef', 'Sound Design'),
  sector('cosmic-concerts', 112, 42, '#eab760', 'DJ-Sets'),
  sector('secret', -152, -28, '#a3f2cf', '✧'),
];
const artwork: Record<string, [string, string?]> = {
  op5NXUMrijI: ['GOKU — LUCID'], BPqTFAAC2Sc: ['Cosmic Fusion'],
  vU2lWOaB5yI: ['ÜBERREST', '/lucidverse/audio-surface.webp'],
  WfrPoyAVnF0: ['Frogging Hell'],
  'WhMLVbQWAQQ': ['Spanish Afro Deep House Mix | LUCID SET', '/lucidverse/film-stills/WhMLVbQWAQQ.jpg'],
  '7F3Ady08O8c': ['My first Set – LUCID SET 1', '/lucidverse/film-stills/7F3Ady08O8c.jpg'],
  'SSiMHrGY3Yw': ['Breathwork Electronic Music Set (LIVE)', '/lucidverse/film-stills/SSiMHrGY3Yw.jpg'],
};
const tracks = categories.flatMap(department => department.videoIds.map(raw => {
  const params = new URL(raw).searchParams;
  const videoId = params.get('v')!;
  const [title, src = `/lucidverse/film-stills/${videoId}.webp`] = artwork[videoId];
  return { region: department.id, category: 'events', title, videoId, src, thumb: src,
    width: 640, height: 360, startSeconds: parseInt(params.get('t') || '0', 10) } satisfies PhotoOrbitWork;
}));
const secretArt = '/lucidverse/audio/secret-sound.png';
const audioAtlas = makeOrbit(audioRegions, [...tracks, {
  region: 'secret', category: 'creative', title: 'Secret Sound', src: secretArt, thumb: secretArt,
  width: 960, height: 480, offerUrl: secretOffer,
}]);

export const openingArtwork = [...new Set(audioAtlas.works.map(work => work.thumb))];

export default function Audio({ intensity = 1 }: { intensity?: number }) {
  const { state } = useLocation();
  const arrival = usePhotoOrbitArrival(state?.photoArrivalToken);
  return <PhotographyOrbit arrival={arrival} world="audio" atlas={audioAtlas} intensity={intensity} />;
}
