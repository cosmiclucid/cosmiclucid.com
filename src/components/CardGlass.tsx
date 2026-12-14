import { useMemo } from 'react';
import '../styles/card-glass.css';

// Neutral centre, inward sampling at the rim. One map stretches to every card.
function refractionMap() {
  const canvas = document.createElement('canvas');
  const n = canvas.width = canvas.height = 192;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  const pixels = ctx.createImageData(n,n);
  for (let i=0; i<n*n; i++) {
    const x = (i%n+.5)*2/n-1;
    const y = (Math.floor(i/n)+.5)*2/n-1;
    const t = Math.max(0,(Math.max(Math.abs(x),Math.abs(y))-.35)/.65);
    const power = (t*t*(3-2*t))**2;
    pixels.data[i*4] = 128-127*x*power;
    pixels.data[i*4+1] = 128-127*y*power;
    pixels.data[i*4+3] = 255;
  }
  ctx.putImageData(pixels,0,0);
  return canvas.toDataURL();
}

export function CardGlass() {
  const map = useMemo(refractionMap,[]);
  return <svg width="0" height="0" style={{position:'absolute'}} aria-hidden="true">
    <defs>
      <filter id="lucid-card-lens" x="0%" y="0%" width="100%" height="100%" colorInterpolationFilters="sRGB">
        <feImage href={map} preserveAspectRatio="none" result="rim"/>
        <feGaussianBlur in="SourceGraphic" stdDeviation="3" edgeMode="duplicate" result="scene"/>
        <feDisplacementMap in="scene" in2="rim" xChannelSelector="R" yChannelSelector="G" scale="42" result="base"/>
        <feDisplacementMap in="scene" in2="rim" xChannelSelector="R" yChannelSelector="G" scale="59" result="outer"/>
        <feDisplacementMap in="scene" in2="rim" xChannelSelector="R" yChannelSelector="G" scale="25" result="inner"/>
        {/* Tint only differences between neighbouring samples, as in marketingGlass. */}
        <feColorMatrix in="base" values="-1 0 0 0 1  0 -1 0 0 1  0 0 -1 0 1  0 0 0 1 0" result="negative"/>
        <feComposite in="outer" in2="negative" operator="arithmetic" k2="1" k3="1" k4="-1" result="blueDelta"/>
        <feColorMatrix in="blueDelta" values=".024 .047 .009 0 0  .08 .16 .03 0 0  .299 .587 .114 0 0  0 0 0 0 1" result="blue"/>
        <feComposite in="inner" in2="negative" operator="arithmetic" k2="1" k3="1" k4="-1" result="pinkDelta"/>
        <feColorMatrix in="pinkDelta" values=".299 .587 .114 0 0  .012 .023 .005 0 0  .2 .4 .08 0 0  0 0 0 0 1" result="pink"/>
        <feBlend in="base" in2="blue" mode="screen" result="lit"/>
        <feBlend in="lit" in2="pink" mode="screen"/>
      </filter>
    </defs>
  </svg>;
}
