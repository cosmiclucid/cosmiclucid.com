export type FxPreference = 'on' | 'off';

export const STORAGE_KEY = 'louislucid-fx-mode';

export function readPreference(): FxPreference {
  if (typeof window === 'undefined') return 'on';

  let stored;
  try { stored = window.localStorage.getItem(STORAGE_KEY); } catch { return 'on'; }
  return stored === 'off' ? 'off' : 'on';
}

export function readIntensity(): number {
  const preset = typeof matchMedia !== "undefined" && matchMedia("(pointer: coarse), (max-width: 760px)").matches ? 65 : 100;
  try {
    const stored = localStorage.getItem('louislucid-fx-intensity');
    const value = stored === null ? preset : Number(stored);
    return Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : preset;
  } catch {
    return preset;
  }
}
