import { useState, useLayoutEffect } from 'react';
import { monitorFxQuality } from './fxQuality';
import { readIntensity, readPreference, STORAGE_KEY, type FxPreference } from './fxSettings';
export type { FxPreference } from './fxSettings';

export function useFxPreference() {
  const [preference, setPreferenceState] = useState<FxPreference>(readPreference);
  const [intensity, setIntensityState] = useState(readIntensity);
  const ceiling = preference === 'off' || intensity <= 40 ? 'low' : intensity < 80 ? 'balanced' : 'high';
  useLayoutEffect(() => monitorFxQuality(ceiling), [ceiling]);
  useLayoutEffect(() => {
    document.documentElement.style.setProperty('--fx-level', preference === 'on' ? String(intensity / 100) : '0');
  }, [intensity, preference]);

  const setIntensity = (value: number) => {
    const next = Math.min(100, Math.max(0, value));
    setIntensityState(next);
    try { localStorage.setItem('louislucid-fx-intensity', String(next)); } catch {}
  };
  const setPreference = (next: FxPreference) => {
    setPreferenceState(next);
    try { localStorage.setItem(STORAGE_KEY, next); } catch {}
  };
  return { preference, setPreference, intensity, setIntensity };
}
