import { ProductionPlanets } from '../components/PlanetNavigation';
import { useClientEnv } from '../hooks/useClientEnv';

export default function Production({ intensity = 1 }: { intensity?: number }) {
  const { prefersReducedMotion } = useClientEnv();
  return <ProductionPlanets intensity={prefersReducedMotion ? 0 : intensity} />;
}
