import { useState, useEffect } from 'react';

import { readIntensity, readPreference, STORAGE_KEY, type FxPreference } from './fxSettings';
export type { FxPreference } from './fxSettings';

export function useFxPreference() {
  const [preference, setPreferenceState] = useState<FxPreference>(readPreference);

  const [intensity, setIntensityState] = useState(readIntensity);
  const setIntensity = (value: number) => { const next = Math.min(100, Math.max(0, value)); setIntensityState(next); try { localStorage.setItem('louislucid-fx-intensity', String(next)); } catch {} };
  useEffect(() => { document.documentElement.style.setProperty('--fx-level', String(intensity / 100)); }, [intensity]);

  const setPreference = (nextPreference: FxPreference) => {
    setPreferenceState(nextPreference);
    try { window.localStorage.setItem(STORAGE_KEY, nextPreference); } catch {}
  };

  return {
    preference,
    setPreference,
    intensity,
    setIntensity,
  };
}
