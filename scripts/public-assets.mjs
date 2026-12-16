import { cpSync } from 'node:fs';
import path from 'node:path';

// Keep source/reference files in public for local work, but don't deploy
// retired versions. The current rig, its GLB fallback and /louis demo stay.
const retired = new Set([
  'oktoberfest',
  'louis/LUCID-v7.glb',
  'louis/LUCID-v10.glb',
  'louis/lucid-flight.glb',
  'louis/anime-louis.glb',
  'lucidverse/pilot-anime.glb',
  'dictation/whisper-tiny',
  'portraits/louis-studio.png',
  'Film/Loop.mp4',
  'lucidverse/goldkugel-scroll.mp4',
  'lucidverse/goldkugel-scroll-4k.mp4',
  'lucidverse/marketing-gold-dive.mp4',
]);

export function copyPublicAssets(source, destination) {
  cpSync(source, destination, {
    recursive: true,
    filter(file) {
      const name = path.basename(file);
      if (name === '.DS_Store' || name.startsWith('._')) return false;
      return !retired.has(path.relative(source, file).split(path.sep).join('/'));
    },
  });
}
