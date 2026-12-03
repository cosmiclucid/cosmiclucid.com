import { useState, useEffect } from 'react';

export type FxPreference = 'on' | 'off';

const STORAGE_KEY = 'louislucid-fx-mode';

function readPreference(): FxPreference {
  if (typeof window === 'undefined') return 'on';

  let stored;
  try { stored = window.localStorage.getItem(STORAGE_KEY); } catch { return 'on'; }
  return stored === 'off' ? 'off' : 'on';
}

export function useFxPreference() {
  const [preference, setPreferenceState] = useState<FxPreference>(readPreference);

  const [intensity, setIntensityState] = useState(() => { try { const stored = localStorage.getItem('louislucid-fx-intensity'); const value = stored === null ? 100 : Number(stored); return Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 100; } catch { return 100; } });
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
