import { useLayoutEffect, useState } from 'react';

export type PhotoOrbitArrival = {
  x: number;
  y: number;
  diameter: number;
  neighbours?: Map<string, DOMRect>;
  focus?: Map<string, {opacity:number; blur:number}>;
  keyboard?: boolean;
  surface?: HTMLCanvasElement;
};

let sequence = 0;
let pending: { token: string; camera: PhotoOrbitArrival } | undefined;

export function preparePhotoOrbitArrival(camera: PhotoOrbitArrival) {
  const token = 'photo-flight-' + ++sequence;
  pending = { token, camera };
  return token;
}

// Store only the token in browser history. The canvas and departure camera
// belong to this trip and should never replay on Back, Forward or reload.
export function usePhotoOrbitArrival(token: unknown) {
  const [arrival] = useState(() => pending && pending.token === token ? pending.camera : undefined);
  useLayoutEffect(() => {
    if (pending?.token === token) pending = undefined;
  }, [token]);
  return arrival;
}
