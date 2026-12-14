import type { Language } from '../i18n/LanguageProvider';

const folders = { portraits: 'Portraits', brands: 'brands', events: 'events', creative: 'creative-edits', weddings: 'weddings' } as const;
type PhotoCategory = keyof typeof folders;
export type PhotoRegion = 'models' | 'artists' | 'weddings' | 'abstract' | 'events' | 'companies' | 'brands' | 'music' | 'short-films' | 'sound-design' | 'cosmic-concerts' | 'secret';
type Title = string | Record<Language, string>;

export interface PhotoOrbitWork {
  src: string;
  thumb: string;
  width: number;
  height: number;
  category: PhotoCategory;
  region: PhotoRegion;
  title: Title;
  videoId?: string;
  startSeconds?: number;
  offerUrl?: string;
}

export function photoOrbitTitle(work: PhotoOrbitWork, language: Language) {
  return typeof work.title === 'string' ? work.title : work.title[language];
}

function photo(region: PhotoRegion, category: PhotoCategory, file: string, width: number, height: number, en: string, de?: string, es?: string, ru?: string): PhotoOrbitWork {
  return {
    src: `/Photography/${folders[category]}/${file}.webp`,
    thumb: `/lucidverse/photo-orbit/${file}.webp`,
    category, region, width, height,
    title: de && es && ru ? { en, de, es, ru } : en,
  };
}

export const photoOrbitWorks: PhotoOrbitWork[] = [
  photo("models", "portraits", "A7404918", 1600, 2400, "Portrait with a sports car", "Porträt mit Sportwagen", "Retrato con un deportivo", "Портрет со спорткаром"),
  photo("models", "portraits", "A7407412", 1600, 2400, "Portrait in white", "Porträt in Weiß", "Retrato de blanco", "Портрет в белом"),
  photo("models", "portraits", "A7407432", 1600, 2400, "Golden silhouette", "Goldene Silhouette", "Silueta dorada", "Золотой силуэт"),
  photo("models", "portraits", "A7407512", 1600, 2400, "Runway in scarlet", "Scharlachrot auf dem Laufsteg", "Escarlata en la pasarela", "Алый цвет на подиуме"),
  photo("models", "brands", "A7407564", 1600, 2400, "Blue on the runway", "Blau auf dem Laufsteg", "Azul en la pasarela", "Синий цвет на подиуме"),
  photo("models", "portraits", "A7407935", 1600, 2400, "Poolside in turquoise", "Türkis am Pool", "Turquesa en la piscina", "В бирюзовом бассейне"),
  photo("models", "portraits", "A7405329", 1600, 2400, "Hand to the lens", "Hand vor der Linse", "Mano ante el objetivo", "Рука перед объективом"),
  photo("models", "portraits", "A7407787", 1600, 2400, "Between sets", "Zwischen den Sätzen", "Entre series", "Между подходами"),
  photo("models", "portraits", "A7404962", 1600, 2400, "At the garage", "In der Werkstatt", "En el taller", "В мастерской"),
  photo("models", "portraits", "A7408084", 1600, 2400, "Window light", "Licht am Fenster", "Luz de ventana", "Свет из окна"),
  photo("models", "portraits", "A7407866", 1600, 2400, "Green in the foreground", "Grün im Vordergrund", "Verde en primer plano", "Зелень на переднем плане"),
  photo("models", "portraits", "A7406024", 1600, 2400, "Last light at the window", "Letztes Licht am Fenster", "Última luz en la ventana", "Последний свет у окна"),

  photo("artists", "events", "A7402862-Enhanced-NR", 1600, 2400, "Red at the decks", "DJ-Pult in Rot", "Rojo en la cabina", "За пультом в красном свете"),
  photo("artists", "events", "A7408150-Verbessert-RR", 1600, 2400, "A blurred reflection", "Eine unscharfe Spiegelung", "Un reflejo difuso", "Размытое отражение"),
  photo("artists", "events", "A7402782-Enhanced-NR", 1600, 2400, "Behind the decks", "Hinter dem DJ-Pult", "Tras la mesa de mezclas", "За диджейским пультом"),
  photo("artists", "events", "A7408874-Verbessert-RR", 1600, 2400, "Caught in a blue beam", "Im blauen Lichtstrahl", "Bajo un haz azul", "В луче синего света"),
  photo("artists", "events", "A7400881-Enhanced-NR", 1600, 2400, "Purple after dark", "Violett bei Nacht", "Violeta de noche", "Ночной фиолетовый свет"),
  photo("artists", "events", "A7400890-Enhanced-NR", 1600, 2400, "Green and magenta", "Grün und Magenta", "Verde y magenta", "Зелёный и пурпурный"),
  photo("artists", "events", "A7406793", 1600, 2400, "A shaft of light", "Ein Lichtstrahl", "Un haz de luz", "Луч света"),

  photo("artists", "events", "A7402756-Enhanced-NR", 1600, 1067, "Orange stage lights", "Bühne in Orange", "Escenario en naranja", "Сцена в оранжевом свете"),

  photo("weddings", "weddings", "A7406805", 1600, 2400, "Arthur & Maria"),
  photo("weddings", "weddings", "A7405919", 1600, 2400, "Down the aisle", "Im Mittelgang", "Camino al altar", "У алтаря"),
  photo("weddings", "weddings", "A7406091", 1600, 1067, "A smile between vows", "Ein Lächeln am Hochzeitstag", "Una sonrisa de boda", "Улыбка в день свадьбы"),
  photo("weddings", "weddings", "A7406213", 1600, 1067, "Bouquet in red", "Brautstrauß in Rot", "Ramo en rojo", "Красный свадебный букет"),
  photo("weddings", "weddings", "A7406838", 1600, 2400, "On the garden path", "Auf dem Gartenweg", "En el sendero del jardín", "На садовой дорожке"),
  photo("weddings", "weddings", "A7406132", 1600, 2400, "Sunlight through leaves", "Sonnenlicht im Laub", "Sol entre las hojas", "Солнечный свет сквозь листву"),
  photo("weddings", "weddings", "A7406955", 1600, 1067, "Under the trees", "Unter den Bäumen", "Bajo los árboles", "Под деревьями"),
  photo("weddings", "weddings", "A7407004", 1600, 2400, "The sunflowers", "Die Sonnenblumen", "Los girasoles", "Подсолнухи"),
  photo("weddings", "weddings", "A7407005", 1600, 2400, "Wedding vows", "Das Eheversprechen", "Los votos", "Свадебные клятвы"),

  { ...photo("weddings", "weddings", "A7406175", 1600, 1067, "Lia & Joshua"), src: "/Photography/weddings/Joshi Lia webp/A7406175.webp" },

  photo("abstract", "creative", "elektrisch", 1600, 2400, "Elektrisch"),
  photo("abstract", "creative", "Archangel Michael", 1600, 2845, "Archangel Michael"),
  photo("abstract", "creative", "cosmiclucid Banner", 1600, 900, "Cosmic Lucid"),
  photo("abstract", "creative", "Elements portrait 1", 2632, 3509, "Elemental portrait", "Porträt der Elemente", "Retrato elemental", "Портрет стихий"),
  photo("abstract", "creative", "BTC Cover", 1600, 1600, "BTC Cover"),
  photo("abstract", "creative", "the elements 16-9", 1600, 2844, "The Elements"),

  photo("events", "events", "A7402756-Enhanced-NR", 1600, 1067, "Orange stage lights", "Bühne in Orange", "Escenario en naranja", "Сцена в оранжевом свете"),
  photo("events", "events", "A7402767-Enhanced-NR", 1600, 1067, "Hands in the spotlight", "Hände im Rampenlicht", "Manos bajo los focos", "Руки в свете прожекторов"),
  photo("events", "brands", "A7403441-Enhanced-NR", 1600, 1067, "In front of the neon wall", "Vor der Neonwand", "Ante la pared de neón", "У неоновой стены"),
  photo("events", "brands", "A7403434", 1600, 1067, "Through the gold lattice", "Durch das goldene Gitter", "A través de la celosía dorada", "Сквозь золотую решётку"),

  photo("companies", "brands", "A7408292", 1600, 1067, "Red against concrete", "Rot vor Beton", "Rojo sobre hormigón", "Красный на фоне бетона"),
  photo("companies", "brands", "A7403431", 1600, 1067, "Stage in violet", "Bühne in Violett", "Escenario en violeta", "Фиолетовая сцена"),
  photo("companies", "brands", "A7408579", 1600, 1067, "Taxi in autumn light", "Taxi im Herbstlicht", "Taxi a la luz de otoño", "Такси в осеннем свете"),
  photo("companies", "brands", "A7405653", 1600, 2400, "At the counter", "Am Tresen", "En el mostrador", "У прилавка"),
  photo("companies", "brands", "A7403408", 1600, 1067, "A wall of neon", "Eine Wand aus Neon", "Un muro de neón", "Стена из неона"),
  photo("companies", "brands", "A7408326", 1600, 1067, "Red jacket, blue sky", "Rote Jacke, blauer Himmel", "Chaqueta roja, cielo azul", "Красная куртка, синее небо"),
];
