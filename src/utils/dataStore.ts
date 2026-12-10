import JSZip from 'jszip';
import { GalleryLibrary, MangaItem, PortableSettingsBundle, StoredMangaRecord } from '../types/manga';
import { isTauriEnv } from './localScanner';
import { DEFAULT_LIBRARY, DEFAULT_LIBRARY_ID } from './storage';
import { sanitizeCoverFileName } from './webpCover';

const DB_NAME = 'MangaFilterProDataStore';
const DB_VERSION = 1;
const STORE_RECORDS = 'records';
const STORE_COVERS = 'covers';

let cachedDbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (cachedDbPromise) return cachedDbPromise;
  cachedDbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_RECORDS)) {
        db.createObjectStore(STORE_RECORDS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_COVERS)) {
        db.createObjectStore(STORE_COVERS);
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onclose = () => {
        cachedDbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      cachedDbPromise = null;
      reject(req.error);
    };
  });
  return cachedDbPromise;
}

export function toStoredRecord(item: MangaItem): StoredMangaRecord {
  return {
    id: item.id,
    libraryId: item.libraryId || DEFAULT_LIBRARY_ID,
    code: item.code,
    title: item.title,
    author: item.author,
    language: item.language,
    pageCount: item.pageCount,
    rating: item.rating,
    likes: item.likes,
    tags: item.tags,
    addedAt: item.addedAt,
    addedOrder: item.addedOrder,
    lastReadPage: item.lastReadPage,
    isCompleted: item.isCompleted,
    isFavorite: item.isFavorite,
    sourceType: item.sourceType,
    sourcePath: item.sourcePath,
    coverGradient: item.coverGradient,
    coverFileName: item.coverFileName || (item.coverWebpBytes ? sanitizeCoverFileName(item.id) : undefined),
  };
}

export async function ensureDataWorkspace(): Promise<void> {
  if (!isTauriEnv()) return;
  try {
    const { invoke } = await import('@tauri-apps/api/core');
    await invoke('ensure_data_dirs');
  } catch (err) {
    console.error('Failed ensuring Tauri data directories:', err);
  }
}

export async function persistLibraryRecords(
  items: MangaItem[],
  libraries: GalleryLibrary[],
  activeLibraryId: string,
  settings?: PortableSettingsBundle
): Promise<void> {
  const records = items.map(toStoredRecord);

  // In Tauri portable exe mode, persist 100% strictly to <exe_dir>/data*/manga_library.json
  // and NEVER touch WebView2's shared IndexedDB so each exe version stays completely isolated.
  if (isTauriEnv()) {
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      await invoke('save_manga_data_json', {
        recordsJson: JSON.stringify(
          {
            version: 3,
            updatedAt: Date.now(),
            activeLibraryId,
            libraries,
            settings,
            items: records,
          },
          null,
          2
        ),
      });
    } catch (err) {
      console.error('Tauri save_manga_data_json failed:', err);
    }
    return;
  }

  // Browser IndexedDB persistence
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_RECORDS, 'readwrite');
      const store = tx.objectStore(STORE_RECORDS);
      store.clear();
      for (const rec of records) {
        store.put(rec);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.error('IndexedDB persist records error:', err);
  }
}

export async function loadPersistedLibraryState(): Promise<{
  records: StoredMangaRecord[];
  libraries?: GalleryLibrary[];
  activeLibraryId?: string;
  settings?: Partial<PortableSettingsBundle>;
}> {
  if (isTauriEnv()) {
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      const jsonStr = await invoke<string | null>('load_manga_data_json');
      if (jsonStr) {
        const parsed = JSON.parse(jsonStr);
        if (Array.isArray(parsed)) {
          return { records: parsed.map((r) => ({ ...r, libraryId: r.libraryId || DEFAULT_LIBRARY_ID })) };
        }
        if (parsed && Array.isArray(parsed.items)) {
          return {
            records: parsed.items.map((r: StoredMangaRecord) => ({
              ...r,
              libraryId: r.libraryId || DEFAULT_LIBRARY_ID,
            })),
            libraries: Array.isArray(parsed.libraries) && parsed.libraries.length > 0 ? parsed.libraries : undefined,
            activeLibraryId: typeof parsed.activeLibraryId === 'string' ? parsed.activeLibraryId : undefined,
            settings: parsed.settings && typeof parsed.settings === 'object' ? parsed.settings : undefined,
          };
        }
      }
    } catch (err) {
      console.error('Tauri load_manga_data_json failed:', err);
    }
    return { records: [] };
  }

  try {
    const db = await openDb();
    const rows = await new Promise<StoredMangaRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_RECORDS, 'readonly');
      const req = tx.objectStore(STORE_RECORDS).getAll();
      req.onsuccess = () => resolve((req.result as StoredMangaRecord[]) || []);
      req.onerror = () => reject(req.error);
    });
    return {
      records: rows.map((r) => ({ ...r, libraryId: r.libraryId || DEFAULT_LIBRARY_ID })),
    };
  } catch {
    return { records: [] };
  }
}

export async function persistCoverWebp(coverFileName: string, bytes: Uint8Array): Promise<void> {
  if (isTauriEnv()) {
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      await invoke('save_cover_webp', {
        coverFilename: coverFileName,
        webpBytes: Array.from(bytes),
      });
    } catch (err) {
      console.error('Tauri save_cover_webp failed:', err);
    }
    return;
  }

  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_COVERS, 'readwrite');
      tx.objectStore(STORE_COVERS).put(bytes, coverFileName);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.error('IndexedDB cover save error:', err);
  }
}

export async function loadCoverWebpUrl(coverFileName: string): Promise<string | undefined> {
  if (isTauriEnv()) {
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      const rawBytes = await invoke<ArrayBuffer>('read_cover_webp', {
        coverFilename: coverFileName,
      });
      if (rawBytes && rawBytes.byteLength > 0) {
        const blob = new Blob([rawBytes], { type: 'image/webp' });
        return URL.createObjectURL(blob);
      }
    } catch {
      // cover not found in this exe's data/covers directory
    }
    return undefined;
  }

  try {
    const db = await openDb();
    const bytes = await new Promise<Uint8Array | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_COVERS, 'readonly');
      const req = tx.objectStore(STORE_COVERS).get(coverFileName);
      req.onsuccess = () => resolve(req.result as Uint8Array | undefined);
      req.onerror = () => reject(req.error);
    });
    if (bytes && bytes.byteLength > 0) {
      const copy = new Uint8Array(bytes.byteLength);
      copy.set(bytes);
      const blob = new Blob([copy.buffer], { type: 'image/webp' });
      return URL.createObjectURL(blob);
    }
  } catch {
    // ignore
  }
  return undefined;
}

export async function removePersistedCovers(coverFileNames: string[]): Promise<void> {
  if (coverFileNames.length === 0) return;

  if (isTauriEnv()) {
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      for (const name of coverFileNames) {
        await invoke('delete_cover_webp', { coverFilename: name });
      }
    } catch {
      // ignore
    }
    return;
  }

  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_COVERS, 'readwrite');
      const store = tx.objectStore(STORE_COVERS);
      for (const name of coverFileNames) {
        store.delete(name);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}

export async function clearAllDataStore(): Promise<void> {
  if (isTauriEnv()) {
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      await invoke('clear_all_data_dir');
    } catch (err) {
      console.error('Tauri clear_all_data_dir failed:', err);
    }
    return;
  }

  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([STORE_RECORDS, STORE_COVERS], 'readwrite');
      tx.objectStore(STORE_RECORDS).clear();
      tx.objectStore(STORE_COVERS).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}

async function readCoverBytesForExport(item: MangaItem): Promise<Uint8Array | null> {
  if (item.coverWebpBytes && item.coverWebpBytes.byteLength > 0) {
    return item.coverWebpBytes;
  }

  const coverName = item.coverFileName || sanitizeCoverFileName(item.id);
  if (isTauriEnv()) {
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      const buf = await invoke<ArrayBuffer>('read_cover_webp', { coverFilename: coverName });
      if (buf && buf.byteLength > 0) return new Uint8Array(buf);
    } catch {
      // ignore
    }
    return null;
  }

  try {
    const db = await openDb();
    const bytes = await new Promise<Uint8Array | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_COVERS, 'readonly');
      const req = tx.objectStore(STORE_COVERS).get(coverName);
      req.onsuccess = () => resolve(req.result as Uint8Array | undefined);
      req.onerror = () => reject(req.error);
    });
    if (bytes && bytes.byteLength > 0) return bytes;
  } catch {
    // ignore
  }

  if (item.coverUrl) {
    try {
      const res = await fetch(item.coverUrl);
      const buf = await res.arrayBuffer();
      return new Uint8Array(buf);
    } catch {
      // ignore
    }
  }

  return null;
}

export async function exportJsonAndCoversZip(
  items: MangaItem[],
  libraries: GalleryLibrary[] = [DEFAULT_LIBRARY],
  settings?: PortableSettingsBundle
): Promise<number> {
  const zip = new JSZip();
  const dataFolder = zip.folder('data');
  const coversFolder = dataFolder?.folder('covers');

  const records: StoredMangaRecord[] = [];
  let exportedCovers = 0;

  for (const item of items) {
    const coverName = item.coverFileName || sanitizeCoverFileName(item.id);
    const rec = toStoredRecord(item);
    const bytes = await readCoverBytesForExport(item);
    if (bytes && bytes.byteLength > 0 && coversFolder) {
      coversFolder.file(coverName, bytes);
      rec.coverFileName = coverName;
      exportedCovers++;
    }
    records.push(rec);
  }

  dataFolder?.file(
    'manga_library.json',
    JSON.stringify(
      {
        version: 3,
        exportedAt: new Date().toISOString(),
        totalItems: records.length,
        libraries,
        settings,
        items: records,
      },
      null,
      2
    )
  );

  const blob = await zip.generateAsync({ type: 'blob' });
  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const fileName = `MangaFilterPro-data-${stamp}.zip`;

  if (isTauriEnv()) {
    try {
      const { save } = await import('@tauri-apps/plugin-dialog');
      const { invoke } = await import('@tauri-apps/api/core');
      const destPath = await save({
        title: '导出 JSON 与 WebP 封面包',
        defaultPath: fileName,
        filters: [{ name: 'ZIP 压缩包', extensions: ['zip'] }],
      });
      if (destPath) {
        const arr = new Uint8Array(await blob.arrayBuffer());
        await invoke('write_export_zip', {
          destPath,
          zipBytes: Array.from(arr),
        });
        return exportedCovers;
      }
      return -1;
    } catch (err) {
      console.error('Tauri save export dialog failed, falling back to browser download:', err);
    }
  }

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return exportedCovers;
}
