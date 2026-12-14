import { useLocation } from 'react-router-dom';
import { PhotographyOrbit } from '../components/PhotographyOrbit';
import { usePhotoOrbitArrival } from '../components/photoOrbitArrival';

export default function Photography({ intensity = 1 }: { intensity?: number }) {
  const { state } = useLocation();
  const arrival = usePhotoOrbitArrival(state?.photoArrivalToken);
  return <PhotographyOrbit intensity={intensity} arrival={arrival} />;
}
