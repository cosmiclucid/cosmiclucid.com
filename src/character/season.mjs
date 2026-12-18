// Pick once per document so the preload and all subsequent actors agree.
export function isChristmas(date) {
  return date.getMonth() === 11 || (date.getMonth() === 0 && date.getDate() <= 6);
}

export const christmas = isChristmas(new Date());
export const activeRig = christmas
  ? {packed:'xmas/LUCID-lite.bin', raw:'xmas/LUCID.glb'}
  : {packed:'LUCID-v12-lite.bin', raw:'LUCID-v12.glb'};
