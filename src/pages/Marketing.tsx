import { SolarJourney } from '../components/SolarJourney';

export default function Marketing({ intensity = 1 }: { intensity?: number }) {
  return <div className="marketing-page relative z-10 min-h-screen text-white">
    <SolarJourney intensity={intensity} />
  </div>;
}
