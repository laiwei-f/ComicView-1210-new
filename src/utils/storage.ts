import { FilterPreset, MangaUserOverride, ReaderSettings } from '../types/manga';

const KEYS = {
  OVERRIDES: 'mangafilterpro_overrides_v1',
  PRESETS: 'mangafilterpro_presets_v1',
  READER_SETTINGS: 'mangafilterpro_reader_v1',
  TAURI_PATHS: 'mangafilterpro_tauri_paths_v1',
  SHOW_DEMO: 'mangafilterpro_show_demo_v1',
};

export const DEFAULT_READER_SETTINGS: ReaderSettings = {
  readingMode: 'single',
  direction: 'rtl',
  fitMode: 'height',
  zoom: 100,
  coverOffset: true,
  bgColor: 'pitch',
};

export function loadOverrides(): Record<string, MangaUserOverride> {
  try {
    const raw = localStorage.getItem(KEYS.OVERRIDES);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveOverride(id: string, patch: MangaUserOverride): Record<string, MangaUserOverride> {
  const all = loadOverrides();
  all[id] = { ...(all[id] || {}), ...patch };
  try {
    localStorage.setItem(KEYS.OVERRIDES, JSON.stringify(all));
  } catch {
    // ignore storage quota errors
  }
  return all;
}

export function loadCustomPresets(): FilterPreset[] {
  try {
    const raw = localStorage.getItem(KEYS.PRESETS);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveCustomPresets(presets: FilterPreset[]): void {
  try {
    localStorage.setItem(KEYS.PRESETS, JSON.stringify(presets));
  } catch {
    // ignore
  }
}

export function loadReaderSettings(): ReaderSettings {
  try {
    const raw = localStorage.getItem(KEYS.READER_SETTINGS);
    return raw ? { ...DEFAULT_READER_SETTINGS, ...JSON.parse(raw) } : DEFAULT_READER_SETTINGS;
  } catch {
    return DEFAULT_READER_SETTINGS;
  }
}

export function saveReaderSettings(settings: ReaderSettings): void {
  try {
    localStorage.setItem(KEYS.READER_SETTINGS, JSON.stringify(settings));
  } catch {
    // ignore
  }
}

export function loadTauriSavedPaths(): string[] {
  try {
    const raw = localStorage.getItem(KEYS.TAURI_PATHS);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveTauriSavedPaths(paths: string[]): void {
  try {
    localStorage.setItem(KEYS.TAURI_PATHS, JSON.stringify(Array.from(new Set(paths))));
  } catch {
    // ignore
  }
}

export function loadShowDemo(): boolean {
  try {
    const raw = localStorage.getItem(KEYS.SHOW_DEMO);
    return raw === null ? true : raw === 'true';
  } catch {
    return true;
  }
}

export function saveShowDemo(show: boolean): void {
  try {
    localStorage.setItem(KEYS.SHOW_DEMO, String(show));
  } catch {
    // ignore
  }
}
