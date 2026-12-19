import { useLocation } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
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
  sector('cosmic-concerts', 23, -17, '#eab760', 'DJ-Sets'),
  sector('sound-design', 112, 42, '#4bd3ef', 'Sound Design'),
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

function SpotifyBadge() {
  return <span className="audio-spotify-badge" aria-hidden="true">
    <svg viewBox="0 0 24 24" fill="currentColor" focusable="false">
      <path fillRule="evenodd" d="M12 0a12 12 0 1 0 0 24 12 12 0 1 0 0-24ZM4.65 7.07c4.27-1.3 10.77-1.07 15.03 1.46a1.13 1.13 0 0 1-1.15 1.94C14.87 8.29 9.02 8 5.31 9.23a1.13 1.13 0 0 1-.66-2.16Zm.55 4.18c3.9-1.18 8.96-.82 12.57 1.4a.94.94 0 0 1-.98 1.6c-3.1-1.9-7.63-2.25-11.04-1.2a.94.94 0 1 1-.55-1.8Zm.72 3.99c3.87-.9 7.4-.55 10.37 1.26a.75.75 0 0 1-.78 1.28c-2.56-1.57-5.7-1.93-9.25-1.08a.75.75 0 0 1-.34-1.46Z" />
    </svg>
  </span>;
}

const spotify = {
  longitude: -7, latitude: 43, label: 'Spotify',
  icon: <SpotifyBadge />,
  content: <div className="audio-spotify">
    <SpotifyBadge />
    <h2>Listen to all my tracks on Spotify</h2>
    <a className="lucid-action" href="https://open.spotify.com/artist/7yXTGAY4f9K4IB2p0qSJNH" target="_blank" rel="noopener noreferrer">
      Open artist profile <ArrowUpRight size={18} aria-hidden="true" />
    </a>
  </div>,
};

export default function Audio({ intensity = 1 }: { intensity?: number }) {
  const { state } = useLocation();
  const arrival = usePhotoOrbitArrival(state?.photoArrivalToken);
  return <PhotographyOrbit arrival={arrival} world="audio" atlas={audioAtlas} intensity={intensity} marker={spotify} />;
}
