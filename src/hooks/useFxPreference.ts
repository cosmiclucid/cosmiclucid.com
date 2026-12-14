import { useState, useLayoutEffect } from 'react';
import { monitorFxQuality } from './fxQuality';
import { readIntensity, readPreference, STORAGE_KEY, type FxPreference } from './fxSettings';
export type { FxPreference } from './fxSettings';

const AUTO_KEY = 'louislucid-fx-auto';

export function useFxPreference() {
  const [preference, setPreferenceState] = useState<FxPreference>(readPreference);
  const [intensity, setIntensityState] = useState(readIntensity);
  const [automatic, setAutomaticState] = useState(() => {
    try { return localStorage.getItem(AUTO_KEY) !== 'off'; } catch { return true; }
  });
  const light = preference === 'off' || intensity <= 50;
  useLayoutEffect(() => monitorFxQuality(automatic, light), [automatic, light]);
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
  const setAutomatic = (next: boolean) => {
    setAutomaticState(next);
    try { localStorage.setItem(AUTO_KEY, next ? 'on' : 'off'); } catch {}
  };

  return { preference, setPreference, intensity, setIntensity, automatic, setAutomatic };
}
