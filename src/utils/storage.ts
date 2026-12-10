import { AppBackgroundTheme, FilterPreset, GalleryLibrary, MangaUserOverride, ReaderSettings } from '../types/manga';

export const DEFAULT_LIBRARY_ID = 'lib_default';

export const DEFAULT_LIBRARY: GalleryLibrary = {
  id: DEFAULT_LIBRARY_ID,
  name: '默认画廊库',
  createdAt: 1700000000000,
};

const KEYS = {
  OVERRIDES: 'mangafilterpro_overrides_v2',
  PRESETS: 'mangafilterpro_presets_v1',
  READER_SETTINGS: 'mangafilterpro_reader_v3',
  SHOW_DEMO: 'mangafilterpro_show_demo_v1',
  DELETED_IDS: 'mangafilterpro_deleted_ids_v1',
  APP_THEME: 'mangafilterpro_theme_v2',
  CARD_WIDTH: 'mangafilterpro_card_width_v1',
  GALLERY_PAGE_SIZE: 'mangafilterpro_page_size_v1',
  NEXT_ADDED_ORDER: 'mangafilterpro_next_order_v1',
  LIBRARIES: 'mangafilterpro_libraries_v1',
  ACTIVE_LIBRARY_ID: 'mangafilterpro_active_library_v1',
};

export const DEFAULT_READER_SETTINGS: ReaderSettings = {
  readingMode: 'single',
  direction: 'rtl',
  fitMode: 'contain',
  zoom: 100,
  webtoonWidth: 860,
  doublePageGap: 0,
  autoStitchSpread: true,
  coverOffset: true,
  bgColor: 'dark',
};

function isDesktopTauri(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

let memoryOrderCounter = 1000;

export function getCurrentAddedOrderSeed(): number {
  if (isDesktopTauri()) return memoryOrderCounter;
  try {
    const val = Number(localStorage.getItem(KEYS.NEXT_ADDED_ORDER) || '1000');
    return Number.isFinite(val) ? val : 1000;
  } catch {
    return memoryOrderCounter;
  }
}

export function setAddedOrderSeed(seed: number): void {
  if (!Number.isFinite(seed)) return;
  memoryOrderCounter = Math.max(memoryOrderCounter, seed);
  if (isDesktopTauri()) return;
  try {
    localStorage.setItem(KEYS.NEXT_ADDED_ORDER, String(memoryOrderCounter));
  } catch {
    // ignore
  }
}

export function loadLibraries(): GalleryLibrary[] {
  if (isDesktopTauri()) return [DEFAULT_LIBRARY];
  try {
    const raw = localStorage.getItem(KEYS.LIBRARIES);
    if (!raw) return [DEFAULT_LIBRARY];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    return [DEFAULT_LIBRARY];
  } catch {
    return [DEFAULT_LIBRARY];
  }
}

export function saveLibraries(libraries: GalleryLibrary[]): void {
  if (isDesktopTauri()) return;
  try {
    localStorage.setItem(KEYS.LIBRARIES, JSON.stringify(libraries));
  } catch {
    // ignore
  }
}

export function loadActiveLibraryId(): string {
  if (isDesktopTauri()) return DEFAULT_LIBRARY_ID;
  try {
    return localStorage.getItem(KEYS.ACTIVE_LIBRARY_ID) || DEFAULT_LIBRARY_ID;
  } catch {
    return DEFAULT_LIBRARY_ID;
  }
}

export function saveActiveLibraryId(id: string): void {
  if (isDesktopTauri()) return;
  try {
    localStorage.setItem(KEYS.ACTIVE_LIBRARY_ID, id);
  } catch {
    // ignore
  }
}

export function loadOverrides(): Record<string, MangaUserOverride> {
  if (isDesktopTauri()) return {};
  try {
    const raw = localStorage.getItem(KEYS.OVERRIDES);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveOverride(
  id: string,
  patch: MangaUserOverride,
  currentOverrides?: Record<string, MangaUserOverride>
): Record<string, MangaUserOverride> {
  const base = currentOverrides ?? loadOverrides();
  const nextAll = { ...base, [id]: { ...(base[id] || {}), ...patch } };
  if (!isDesktopTauri()) {
    try {
      localStorage.setItem(KEYS.OVERRIDES, JSON.stringify(nextAll));
    } catch {
      // ignore quota errors
    }
  }
  return nextAll;
}

export function saveAllOverrides(all: Record<string, MangaUserOverride>): void {
  if (isDesktopTauri()) return;
  try {
    localStorage.setItem(KEYS.OVERRIDES, JSON.stringify(all));
  } catch {
    // ignore
  }
}

export function loadCustomPresets(): FilterPreset[] {
  if (isDesktopTauri()) return [];
  try {
    const raw = localStorage.getItem(KEYS.PRESETS);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveCustomPresets(presets: FilterPreset[]): void {
  if (isDesktopTauri()) return;
  try {
    localStorage.setItem(KEYS.PRESETS, JSON.stringify(presets));
  } catch {
    // ignore
  }
}

export function normalizeReaderSettings(parsed: Partial<ReaderSettings> | null | undefined): ReaderSettings {
  if (!parsed) return DEFAULT_READER_SETTINGS;
  const bg =
    parsed.bgColor === 'dark' || parsed.bgColor === 'paper' || parsed.bgColor === 'mist'
      ? parsed.bgColor
      : 'dark';
  const rawW = Number(parsed.webtoonWidth);
  const webtoonWidth = Number.isFinite(rawW)
    ? Math.min(1600, Math.max(360, rawW))
    : DEFAULT_READER_SETTINGS.webtoonWidth;
  const rawGap = Number(parsed.doublePageGap);
  const doublePageGap = Number.isFinite(rawGap)
    ? Math.min(64, Math.max(0, rawGap))
    : DEFAULT_READER_SETTINGS.doublePageGap;
  const autoStitchSpread =
    typeof parsed.autoStitchSpread === 'boolean'
      ? parsed.autoStitchSpread
      : DEFAULT_READER_SETTINGS.autoStitchSpread;
  return {
    ...DEFAULT_READER_SETTINGS,
    ...parsed,
    bgColor: bg,
    webtoonWidth,
    doublePageGap,
    autoStitchSpread,
  };
}

export function loadReaderSettings(): ReaderSettings {
  if (isDesktopTauri()) return DEFAULT_READER_SETTINGS;
  try {
    const raw = localStorage.getItem(KEYS.READER_SETTINGS);
    if (!raw) return DEFAULT_READER_SETTINGS;
    return normalizeReaderSettings(JSON.parse(raw));
  } catch {
    return DEFAULT_READER_SETTINGS;
  }
}

export function saveReaderSettings(settings: ReaderSettings): void {
  if (isDesktopTauri()) return;
  try {
    localStorage.setItem(KEYS.READER_SETTINGS, JSON.stringify(settings));
  } catch {
    // ignore
  }
}

export function loadShowDemo(): boolean {
  if (isDesktopTauri()) return true;
  try {
    const raw = localStorage.getItem(KEYS.SHOW_DEMO);
    return raw === null ? true : raw === 'true';
  } catch {
    return true;
  }
}

export function saveShowDemo(show: boolean): void {
  if (isDesktopTauri()) return;
  try {
    localStorage.setItem(KEYS.SHOW_DEMO, String(show));
  } catch {
    // ignore
  }
}

export function loadDeletedIds(): string[] {
  if (isDesktopTauri()) return [];
  try {
    const raw = localStorage.getItem(KEYS.DELETED_IDS);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveDeletedIds(ids: string[]): void {
  if (isDesktopTauri()) return;
  try {
    localStorage.setItem(KEYS.DELETED_IDS, JSON.stringify(Array.from(new Set(ids))));
  } catch {
    // ignore
  }
}

export function loadAppTheme(): AppBackgroundTheme {
  if (isDesktopTauri()) return 'dark';
  try {
    const raw = localStorage.getItem(KEYS.APP_THEME);
    if (raw === 'dark' || raw === 'paper' || raw === 'mist') {
      return raw;
    }
    return 'dark';
  } catch {
    return 'dark';
  }
}

export function saveAppTheme(theme: AppBackgroundTheme): void {
  if (isDesktopTauri()) return;
  try {
    localStorage.setItem(KEYS.APP_THEME, theme);
  } catch {
    // ignore
  }
}

export function loadCardWidth(): number {
  if (isDesktopTauri()) return 240;
  try {
    const raw = localStorage.getItem(KEYS.CARD_WIDTH);
    const val = raw ? Number(raw) : 240;
    return Number.isFinite(val) ? Math.min(380, Math.max(170, val)) : 240;
  } catch {
    return 240;
  }
}

export function saveCardWidth(width: number): void {
  if (isDesktopTauri()) return;
  try {
    localStorage.setItem(KEYS.CARD_WIDTH, String(width));
  } catch {
    // ignore
  }
}

export const DEFAULT_GALLERY_PAGE_SIZE = 24;

export function normalizeGalleryPageSize(raw: number | undefined): number {
  const allowed = [24, 48, 96, 160];
  if (typeof raw === 'number' && allowed.includes(raw)) return raw;
  return DEFAULT_GALLERY_PAGE_SIZE;
}

export function loadGalleryPageSize(): number {
  if (isDesktopTauri()) return DEFAULT_GALLERY_PAGE_SIZE;
  try {
    const raw = localStorage.getItem(KEYS.GALLERY_PAGE_SIZE);
    return normalizeGalleryPageSize(raw ? Number(raw) : undefined);
  } catch {
    return DEFAULT_GALLERY_PAGE_SIZE;
  }
}

export function saveGalleryPageSize(size: number): void {
  if (isDesktopTauri()) return;
  try {
    localStorage.setItem(KEYS.GALLERY_PAGE_SIZE, String(normalizeGalleryPageSize(size)));
  } catch {
    // ignore
  }
}

export function allocateAddedOrder(): number {
  if (isDesktopTauri()) {
    memoryOrderCounter += 1;
    return memoryOrderCounter;
  }
  try {
    const current = Number(localStorage.getItem(KEYS.NEXT_ADDED_ORDER) || String(memoryOrderCounter));
    const next = (Number.isFinite(current) ? current : memoryOrderCounter) + 1;
    memoryOrderCounter = next;
    localStorage.setItem(KEYS.NEXT_ADDED_ORDER, String(next));
    return next;
  } catch {
    return Date.now();
  }
}

export function clearAllLocalStorageData(): void {
  memoryOrderCounter = 1000;
  if (isDesktopTauri()) return;
  try {
    Object.values(KEYS).forEach((k) => localStorage.removeItem(k));
  } catch {
    // ignore
  }
}
