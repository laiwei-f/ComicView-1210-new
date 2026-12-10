import { AppBackgroundTheme, FilterPreset, MangaUserOverride, ReaderSettings } from '../types/manga';

const KEYS = {
  OVERRIDES: 'mangafilterpro_overrides_v2',
  PRESETS: 'mangafilterpro_presets_v1',
  READER_SETTINGS: 'mangafilterpro_reader_v2',
  TAURI_PATHS: 'mangafilterpro_tauri_paths_v1',
  SHOW_DEMO: 'mangafilterpro_show_demo_v1',
  DELETED_IDS: 'mangafilterpro_deleted_ids_v1',
  APP_THEME: 'mangafilterpro_theme_v1',
  CARD_WIDTH: 'mangafilterpro_card_width_v1',
  NEXT_ADDED_ORDER: 'mangafilterpro_next_order_v1',
};

export const DEFAULT_READER_SETTINGS: ReaderSettings = {
  readingMode: 'single',
  direction: 'rtl',
  fitMode: 'contain',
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
    // ignore quota errors
  }
  return all;
}

export function saveAllOverrides(all: Record<string, MangaUserOverride>): void {
  try {
    localStorage.setItem(KEYS.OVERRIDES, JSON.stringify(all));
  } catch {
    // ignore
  }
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

export function loadDeletedIds(): string[] {
  try {
    const raw = localStorage.getItem(KEYS.DELETED_IDS);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveDeletedIds(ids: string[]): void {
  try {
    localStorage.setItem(KEYS.DELETED_IDS, JSON.stringify(Array.from(new Set(ids))));
  } catch {
    // ignore
  }
}

export function loadAppTheme(): AppBackgroundTheme {
  try {
    const raw = localStorage.getItem(KEYS.APP_THEME);
    if (raw === 'midnight' || raw === 'obsidian' || raw === 'nebula' || raw === 'forest' || raw === 'graphite') {
      return raw;
    }
    return 'midnight';
  } catch {
    return 'midnight';
  }
}

export function saveAppTheme(theme: AppBackgroundTheme): void {
  try {
    localStorage.setItem(KEYS.APP_THEME, theme);
  } catch {
    // ignore
  }
}

export function loadCardWidth(): number {
  try {
    const raw = localStorage.getItem(KEYS.CARD_WIDTH);
    const val = raw ? Number(raw) : 240;
    return Number.isFinite(val) ? Math.min(380, Math.max(170, val)) : 240;
  } catch {
    return 240;
  }
}

export function saveCardWidth(width: number): void {
  try {
    localStorage.setItem(KEYS.CARD_WIDTH, String(width));
  } catch {
    // ignore
  }
}

export function allocateAddedOrder(): number {
  try {
    const current = Number(localStorage.getItem(KEYS.NEXT_ADDED_ORDER) || '1000');
    const next = (Number.isFinite(current) ? current : 1000) + 1;
    localStorage.setItem(KEYS.NEXT_ADDED_ORDER, String(next));
    return next;
  } catch {
    return Date.now();
  }
}

export function clearAllLocalStorageData(): void {
  try {
    Object.values(KEYS).forEach((k) => localStorage.removeItem(k));
  } catch {
    // ignore
  }
}
