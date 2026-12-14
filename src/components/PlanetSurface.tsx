import { useEffect, useRef } from 'react';
import { attachPlanet, type PlanetOptions, type PlanetWorld } from './planetRenderer';

type Props = PlanetOptions & { world: PlanetWorld };

export function PlanetSurface({ world, intensity, approaching = false }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const surface = useRef<ReturnType<typeof attachPlanet>>(undefined);

  useEffect(() => {
    if (!ref.current) return;
    surface.current = attachPlanet(ref.current, world);
    return () => {
      surface.current?.dispose();
      surface.current = undefined;
    };
  }, [world]);

  useEffect(() => {
    surface.current?.update({ intensity, approaching });
  }, [world, intensity, approaching]);

  return <canvas data-surface={world} aria-hidden="true" ref={ref} />;
}
