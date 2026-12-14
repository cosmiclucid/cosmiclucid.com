import type { Language } from '../i18n/LanguageProvider';
import { photoOrbitWorks, type PhotoRegion } from './photoOrbitWorks';

export type Region = {
  id: PhotoRegion;
  title: Record<Language, string>;
  longitude: number;
  latitude: number;
  light: string;
  headingLongitude: number;
  headingLatitude: number;
};

const radians = (degrees: number) => degrees * Math.PI / 180;
function region(id: PhotoRegion, longitude: number, latitude: number, light: string, title: Region['title']): Region {
  return {
    id, title, light,
    longitude: radians(longitude),
    latitude: radians(latitude),
    headingLongitude: radians(longitude + (id === 'models' ? 14 : id === 'weddings' ? -14 : 0)),
    // The polar captions face the equator. Other captions sit above their prints.
    headingLatitude: radians(latitude ? latitude - Math.sign(latitude) * 29 : 29),
  };
}

export const photoRegions: Region[] = [
  region('weddings', 38, 0, '#f43f5e', { en: 'Weddings', de: 'Hochzeiten', es: 'Bodas', ru: 'Свадьбы' }),
  region('models', -52, 0, '#db2777', { en: 'Models', de: 'Models', es: 'Modelos', ru: 'Модели' }),
  region('artists', -7, 70, '#627bff', { en: 'DJs & Artists', de: 'DJs & Artists', es: 'DJs y artistas', ru: 'Диджеи и артисты' }),
  region('abstract', -7, -72, '#f59e0b', { en: 'Abstract', de: 'Abstrakt', es: 'Abstractas', ru: 'Абстракция' }),
  region('events', 128, 0, '#9333ea', { en: 'Events', de: 'Events', es: 'Eventos', ru: 'События' }),
  region('companies', -142, 0, '#06b6d4', { en: 'Corporate', de: 'Firmen', es: 'Empresas', ru: 'Компании' }),
];

// Each cover reads at thumbnail size, with two contrasting frames behind it.
// The expanded collection keeps the editorial sequence in photoOrbitWorks.
const coverFiles: Partial<Record<PhotoRegion, readonly string[]>> = {
  weddings: ['A7406175', 'A7406213', 'A7407004'],
  models: ['A7407866', 'A7407935', 'A7407412'],
  artists: ['A7402756-Enhanced-NR', 'A7408874-Verbessert-RR', 'A7400890-Enhanced-NR'],
  abstract: ['elektrisch', 'Elements portrait 1', 'Archangel Michael'],
  events: ['A7402756-Enhanced-NR', 'A7403441-Enhanced-NR', 'A7402767-Enhanced-NR'],
  companies: ['A7403431', 'A7408579', 'A7408292'],
};

const stackLayers = [
  { east: 0, north: 0, rotation: 0, size: 1.23, layer: 3 },
  { east: -.067, north: .025, rotation: -9, size: 1.17, layer: 2 },
  { east: .081, north: .042, rotation: 10, size: 1.13, layer: 1 },
  { east: 0, north: 0, rotation: 0, size: 1.10, layer: 0 },
] as const;

// Lift the local layout onto the visible hemisphere. Viewed head-on, the
// original spacing and row alignment are preserved even at polar latitudes.
function locationOnFace(center: Region, east: number, north: number) {
  const depth = Math.sqrt(1 - east * east - north * north);
  const forward = depth * Math.cos(center.latitude) - north * Math.sin(center.latitude);
  const up = depth * Math.sin(center.latitude) + north * Math.cos(center.latitude);
  return {
    longitude: center.longitude + Math.atan2(east, forward),
    latitude: Math.atan2(up, Math.hypot(east, forward)),
  };
}

function arrangeRegion(center: Region, regionIndex: number, catalog = photoOrbitWorks) {
  const works = catalog.filter(work => work.region === center.id);
  if (!works.length) return [];
  const covers = (catalog === photoOrbitWorks ? coverFiles[center.id] ?? [] : []).flatMap(file =>
    works.filter(work => work.thumb.endsWith('/' + file + '.webp')),
  );
  const previews = [...new Set([...covers, ...works])].slice(0, 3);
  const stackAspect = previews[0].width / previews[0].height;
  // Bring the two equatorial entry collections and polar stacks just inside
  // the initial view. They still open onto their original spherical regions.
  const stackCenter = {
    ...center,
    longitude: center.longitude + radians(center.id === 'models' ? 8 : center.id === 'weddings' ? -8 : 0),
    latitude: center.latitude * .92,
  };
  const rowCount = Math.ceil(Math.sqrt(works.length / 1.5));
  const gap = .035; // Distances are fractions of the photo shell radius.
  const maxHeight = rowCount > 2 ? .235 : .285;
  const rows = Array.from({ length: rowCount }, (_, row) => {
    const from = Math.round(row * works.length / rowCount);
    const until = Math.round((row + 1) * works.length / rowCount);
    const items = works.slice(from, until);
    const aspects = items.reduce((sum, item) => sum + item.width / item.height, 0);
    const gaps = gap * (items.length - 1);
    const height = Math.min(maxHeight, (.87 - gaps) / aspects);
    return { items, height, width: height * aspects + gaps };
  });
  const totalHeight = rows.reduce((sum, row) => sum + row.height, gap * (rows.length - 1));
  let top = totalHeight / 2;
  return rows.flatMap(row => {
    const north = top - row.height / 2;
    top -= row.height + gap;
    let left = -row.width / 2;
    return row.items.map(work => {
      const aspect = work.width / work.height;
      const width = row.height * aspect;
      const east = left + width / 2;
      left += width + gap;
      const preview = previews.indexOf(work);
      const { east: offsetX, north: offsetY, rotation, size, layer } = stackLayers[preview < 0 ? 3 : preview];
      return [work, {
        ...locationOnFace(center, east, north),
        altitude: 1 + .015 * Math.cos(east * 4 + north * 3),
        // The controller scales from the geometric mean of each print's sides.
        size: Math.sqrt(width * row.height) / .34,
        regionIndex,
        order: works.indexOf(work),
        stack: {
          ...locationOnFace(stackCenter, offsetX, offsetY),
          rotation, size, layer, aspect: stackAspect,
        },
      }] as const;
    });
  });
}

export function makeOrbit(regions: Region[], works: typeof photoOrbitWorks) {
  const placements = new Map(regions.flatMap((region, index) => arrangeRegion(region, index, works)));
  return { regions, works, positions: works.map(work => placements.get(work)!) };
}
export const photographyAtlas = makeOrbit(photoRegions, photoOrbitWorks);
export const photoPositions = photographyAtlas.positions;
export { region };
