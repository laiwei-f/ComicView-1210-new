import JSZip from 'jszip';
import { MangaItem, MangaPageDescriptor, StoredMangaRecord } from '../types/manga';
import { loadCoverWebpUrl, persistCoverWebp } from './dataStore';
import { allocateAddedOrder, DEFAULT_LIBRARY_ID } from './storage';
import { convertImageToWebp, sanitizeCoverFileName } from './webpCover';

const IMAGE_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif', 'bmp']);
const ARCHIVE_EXTENSIONS = new Set(['zip', 'cbz']);
const IMPORT_CONCURRENCY = 4;

export type ImportProgressCallback = (done: number, total: number, currentName: string) => void;

const naturalCollator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

export function compareNatural(a: string, b: string): number {
  return naturalCollator.compare(a, b);
}

export function isTauriEnv(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export function getExtension(filename: string): string {
  const idx = filename.lastIndexOf('.');
  if (idx <= 0) return '';
  return filename.slice(idx + 1).toLowerCase();
}

export function isImageFileName(name: string): boolean {
  const base = name.split('/').pop() || name;
  if (base.startsWith('.') || name.includes('__MACOSX')) return false;
  return IMAGE_EXTENSIONS.has(getExtension(base));
}

export function isArchiveFileName(name: string): boolean {
  const base = name.split('/').pop() || name;
  if (base.startsWith('.')) return false;
  return ARCHIVE_EXTENSIONS.has(getExtension(base));
}

async function runWithConcurrency<T, R>(
  items: T[],
  limit: number,
  worker: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  if (items.length === 0) return [];
  const results = new Array<R>(items.length);
  let nextIdx = 0;

  const runner = async () => {
    while (true) {
      const idx = nextIdx++;
      if (idx >= items.length) break;
      results[idx] = await worker(items[idx], idx);
    }
  };

  const workers = Array.from({ length: Math.min(limit, items.length) }, () => runner());
  await Promise.all(workers);
  return results;
}

const COVER_GRADIENTS = [
  'linear-gradient(155deg, #4b1d2f 0%, #240f19 55%, #120c14 100%)',
  'linear-gradient(155deg, #4a1c6b 0%, #22103b 55%, #110c1c 100%)',
  'linear-gradient(155deg, #5d291b 0%, #2b140e 55%, #120c0c 100%)',
  'linear-gradient(155deg, #752d14 0%, #37160b 55%, #140d0b 100%)',
  'linear-gradient(155deg, #164962 0%, #0d2536 55%, #0b111a 100%)',
  'linear-gradient(155deg, #1c4c40 0%, #0f2924 55%, #0b1313 100%)',
  'linear-gradient(155deg, #2d386b 0%, #161d38 55%, #0c0f19 100%)',
];

function hashCode(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const num = ((h >>> 0) % 900000) + 100000;
  return `#${num}`;
}

function pickGradient(seed: string): string {
  let sum = 0;
  for (let i = 0; i < seed.length; i++) {
    sum += seed.charCodeAt(i);
  }
  return COVER_GRADIENTS[sum % COVER_GRADIENTS.length];
}

export function parseMangaMetadataFromName(rawName: string, sourceType: 'folder' | 'archive') {
  const cleanName = rawName.replace(/\.(zip|cbz)$/i, '').trim();

  let author = '本地画师';
  let title = cleanName;
  const bracketMatch = cleanName.match(/^(\([^)]+\)\s*)?\[([^\]]+)\]\s*(.+)$/);
  if (bracketMatch) {
    author = bracketMatch[2].trim();
    title = bracketMatch[3].trim();
  }

  let language = 'CHINESE';
  if (/english|eng|\[en\]/i.test(cleanName)) language = 'ENGLISH';
  else if (/japanese|raw|jp|\[jp\]|日本語/i.test(cleanName)) language = 'JAPANESE';
  else if (/中文|汉化|翻译|中国|简|繁|chs|cht/i.test(cleanName)) language = 'CHINESE';

  const inferredTags: string[] = [sourceType === 'archive' ? '压缩包漫画' : '本地文件夹'];
  const keywordTags: Array<[RegExp, string]> = [
    [/单行本|合集|tankobon/i, '单行本'],
    [/短篇|oneshot/i, '短篇集'],
    [/全彩|color/i, '全彩'],
    [/校园|学园|school/i, '校园日常'],
    [/纯爱|恋爱|告白/i, '纯爱甜宠'],
    [/科幻|机甲|赛博|sci-fi/i, '科幻机甲'],
    [/奇幻|魔法|异世界/i, '奇幻冒险'],
    [/悬疑|推理|侦探/i, '悬疑推理'],
    [/治愈|日常|温泉|旅行/i, '治愈系'],
    [/DL版|数字版/i, '高清重置'],
  ];

  for (const [regex, tag] of keywordTags) {
    if (regex.test(cleanName) && !inferredTags.includes(tag)) {
      inferredTags.push(tag);
    }
  }

  return { title, author, language, tags: inferredTags };
}

function guessMimeType(name: string): string {
  const ext = getExtension(name);
  switch (ext) {
    case 'png':
      return 'image/png';
    case 'webp':
      return 'image/webp';
    case 'gif':
      return 'image/gif';
    case 'avif':
      return 'image/avif';
    case 'bmp':
      return 'image/bmp';
    default:
      return 'image/jpeg';
  }
}

async function generateAndPersistWebpCover(
  itemId: string,
  firstPageSource: Blob | string
): Promise<{ coverUrl: string; coverFileName?: string; coverWebpBytes?: Uint8Array }> {
  const converted = await convertImageToWebp(firstPageSource, 0.65);
  if (converted) {
    const coverFileName = sanitizeCoverFileName(itemId);
    await persistCoverWebp(coverFileName, converted.bytes);
    return {
      coverUrl: converted.objectUrl,
      coverFileName,
      coverWebpBytes: converted.bytes,
    };
  }
  const fallbackUrl = typeof firstPageSource === 'string' ? firstPageSource : URL.createObjectURL(firstPageSource);
  return { coverUrl: fallbackUrl };
}

// ============================================================================
// Fast Browser ZIP Central-Directory Indexer (reads only header bytes + 1st cover)
// Eliminates loading hundreds of MB per archive into RAM during gallery import!
// ============================================================================

interface FastZipEntry {
  name: string;
  method: number;
  compSize: number;
  uncompSize: number;
  localOffset: number;
}

const utf8FatalDecoder = new TextDecoder('utf-8', { fatal: true });
const utf8LenientDecoder = new TextDecoder('utf-8');
let gbkDecoder: TextDecoder | null = null;
try {
  gbkDecoder = new TextDecoder('gb18030');
} catch {
  gbkDecoder = null;
}

function decodeZipFilename(bytes: Uint8Array, isUtf8Flag: boolean): string {
  if (isUtf8Flag) return utf8LenientDecoder.decode(bytes);
  try {
    return utf8FatalDecoder.decode(bytes);
  } catch {
    if (gbkDecoder) {
      try {
        return gbkDecoder.decode(bytes);
      } catch {
        // ignore
      }
    }
    return utf8LenientDecoder.decode(bytes);
  }
}

async function tryParseFastZipEntries(file: File): Promise<FastZipEntry[] | null> {
  if (file.size < 22) return null;

  const tailLen = Math.min(file.size, 65557);
  const tailBuf = await file.slice(file.size - tailLen, file.size).arrayBuffer();
  const tailBytes = new Uint8Array(tailBuf);
  const tailView = new DataView(tailBuf);

  let eocdPos = -1;
  for (let i = tailBytes.length - 22; i >= 0; i--) {
    if (
      tailBytes[i] === 0x50 &&
      tailBytes[i + 1] === 0x4b &&
      tailBytes[i + 2] === 0x05 &&
      tailBytes[i + 3] === 0x06
    ) {
      const commentLen = tailView.getUint16(i + 20, true);
      if (i + 22 + commentLen === tailBytes.length) {
        eocdPos = i;
        break;
      }
    }
  }

  if (eocdPos < 0) return null;

  const diskNum = tailView.getUint16(eocdPos + 4, true);
  const cdDisk = tailView.getUint16(eocdPos + 6, true);
  const entryCount = tailView.getUint16(eocdPos + 10, true);
  const cdSize = tailView.getUint32(eocdPos + 12, true);
  const cdOffset = tailView.getUint32(eocdPos + 16, true);

  // Bail out to JSZip for multi-disk or Zip64 archives
  if (
    diskNum !== 0 ||
    cdDisk !== 0 ||
    entryCount === 0xffff ||
    cdSize === 0xffffffff ||
    cdOffset === 0xffffffff ||
    cdOffset + cdSize > file.size
  ) {
    return null;
  }

  const cdBuf = await file.slice(cdOffset, cdOffset + cdSize).arrayBuffer();
  const cdBytes = new Uint8Array(cdBuf);
  const cdView = new DataView(cdBuf);

  const entries: FastZipEntry[] = [];
  let pos = 0;

  while (pos + 46 <= cdBytes.length) {
    if (cdView.getUint32(pos, true) !== 0x02014b50) break;

    const flags = cdView.getUint16(pos + 8, true);
    const method = cdView.getUint16(pos + 10, true);
    const compSize = cdView.getUint32(pos + 20, true);
    const uncompSize = cdView.getUint32(pos + 24, true);
    const nameLen = cdView.getUint16(pos + 28, true);
    const extraLen = cdView.getUint16(pos + 30, true);
    const commentLen = cdView.getUint16(pos + 32, true);
    const localOffset = cdView.getUint32(pos + 42, true);

    if (pos + 46 + nameLen > cdBytes.length) break;

    const nameBytes = cdBytes.subarray(pos + 46, pos + 46 + nameLen);
    const name = decodeZipFilename(nameBytes, (flags & 0x0800) !== 0);
    const isDir = name.endsWith('/');

    if (!isDir && isImageFileName(name)) {
      if (
        (flags & 0x0001) !== 0 || // encrypted
        compSize === 0xffffffff ||
        uncompSize === 0xffffffff ||
        localOffset === 0xffffffff
      ) {
        return null; // fallback to JSZip
      }
      entries.push({ name, method, compSize, uncompSize, localOffset });
    }

    pos += 46 + nameLen + extraLen + commentLen;
  }

  entries.sort((a, b) => compareNatural(a.name, b.name));
  return entries;
}

async function extractFastZipEntryBlob(file: File, entry: FastZipEntry): Promise<Blob | null> {
  if (entry.method !== 0 && (entry.method !== 8 || typeof DecompressionStream === 'undefined')) {
    return null;
  }
  const lfhBuf = await file.slice(entry.localOffset, entry.localOffset + 30).arrayBuffer();
  if (lfhBuf.byteLength < 30) return null;
  const lfhView = new DataView(lfhBuf);
  if (lfhView.getUint32(0, true) !== 0x04034b50) return null;

  const lfhNameLen = lfhView.getUint16(26, true);
  const lfhExtraLen = lfhView.getUint16(28, true);
  const dataStart = entry.localOffset + 30 + lfhNameLen + lfhExtraLen;
  const compSlice = file.slice(dataStart, dataStart + entry.compSize);
  const mime = guessMimeType(entry.name);

  if (entry.method === 0) {
    return new Blob([compSlice], { type: mime });
  }

  try {
    const decompressedStream = compSlice.stream().pipeThrough(new DecompressionStream('deflate-raw'));
    const rawBlob = await new Response(decompressedStream).blob();
    return new Blob([rawBlob], { type: mime });
  } catch {
    return null;
  }
}

interface IndexedArchivePage {
  sortKey: string;
  displayName: string;
  loadBlob: () => Promise<Blob>;
  loadUrl: () => Promise<string>;
}

async function indexArchiveFilePages(
  file: File,
  prefixPath: string,
  urlCache: Map<string, string>
): Promise<IndexedArchivePage[]> {
  const fastEntries = await tryParseFastZipEntries(file);

  if (fastEntries !== null) {
    if (fastEntries.length === 0) return [];

    let jszipFallbackPromise: Promise<JSZip> | null = null;
    const getFallbackZip = () => {
      if (!jszipFallbackPromise) jszipFallbackPromise = JSZip.loadAsync(file);
      return jszipFallbackPromise;
    };

    const extractFastEntry = async (entry: FastZipEntry): Promise<Blob> => {
      const fastBlob = await extractFastZipEntryBlob(file, entry);
      if (fastBlob) return fastBlob;
      const zip = await getFallbackZip();
      const blob = await zip.files[entry.name].async('blob');
      return blob.type ? blob : new Blob([blob], { type: guessMimeType(entry.name) });
    };

    return fastEntries.map((entry) => {
      const cacheKey = `${prefixPath}::${entry.name}`;
      const baseName = entry.name.split('/').pop() || entry.name;
      return {
        sortKey: prefixPath ? `${prefixPath}/${entry.name}` : entry.name,
        displayName: baseName,
        loadBlob: () => extractFastEntry(entry),
        loadUrl: async () => {
          const existing = urlCache.get(cacheKey);
          if (existing) return existing;
          const typedBlob = await extractFastEntry(entry);
          const url = URL.createObjectURL(typedBlob);
          urlCache.set(cacheKey, url);
          return url;
        },
      };
    });
  }

  const zip = await JSZip.loadAsync(file);
  const imageEntries = Object.keys(zip.files)
    .filter((path) => !zip.files[path].dir && isImageFileName(path))
    .sort(compareNatural);

  if (imageEntries.length === 0) return [];

  const extractZipEntry = async (entryName: string): Promise<Blob> => {
    const blob = await zip.files[entryName].async('blob');
    return blob.type ? blob : new Blob([blob], { type: guessMimeType(entryName) });
  };

  return imageEntries.map((entryName) => {
    const cacheKey = `${prefixPath}::${entryName}`;
    const baseName = entryName.split('/').pop() || entryName;
    return {
      sortKey: prefixPath ? `${prefixPath}/${entryName}` : entryName,
      displayName: baseName,
      loadBlob: () => extractZipEntry(entryName),
      loadUrl: async () => {
        const existing = urlCache.get(cacheKey);
        if (existing) return existing;
        const typedBlob = await extractZipEntry(entryName);
        const url = URL.createObjectURL(typedBlob);
        urlCache.set(cacheKey, url);
        return url;
      },
    };
  });
}

export async function createMangaFromArchiveFile(
  file: File,
  relativePath?: string,
  libraryId = DEFAULT_LIBRARY_ID
): Promise<MangaItem | null> {
  try {
    const fullPath = relativePath || file.name;
    const itemId = `local_archive_${libraryId}_${fullPath}_${file.size}`;
    const parsed = parseMangaMetadataFromName(file.name, 'archive');
    const urlCache = new Map<string, string>();

    // Attempt super-fast File.slice() Central Directory read first
    const fastEntries = await tryParseFastZipEntries(file);

    if (fastEntries !== null) {
      if (fastEntries.length === 0) return null;

      let jszipFallbackPromise: Promise<JSZip> | null = null;
      const getFallbackZip = () => {
        if (!jszipFallbackPromise) jszipFallbackPromise = JSZip.loadAsync(file);
        return jszipFallbackPromise;
      };

      const extractFastEntry = async (entry: FastZipEntry): Promise<Blob> => {
        const fastBlob = await extractFastZipEntryBlob(file, entry);
        if (fastBlob) return fastBlob;
        const zip = await getFallbackZip();
        const blob = await zip.files[entry.name].async('blob');
        return blob.type ? blob : new Blob([blob], { type: guessMimeType(entry.name) });
      };

      const loadFastUrl = async (entry: FastZipEntry): Promise<string> => {
        const existing = urlCache.get(entry.name);
        if (existing) return existing;
        const typedBlob = await extractFastEntry(entry);
        const url = URL.createObjectURL(typedBlob);
        urlCache.set(entry.name, url);
        return url;
      };

      const firstBlob = await extractFastEntry(fastEntries[0]);
      const webpCover = await generateAndPersistWebpCover(itemId, firstBlob);

      return {
        id: itemId,
        libraryId,
        code: hashCode(fullPath + file.size),
        title: parsed.title,
        author: parsed.author,
        language: parsed.language,
        pageCount: fastEntries.length,
        rating: 4.85,
        likes: 1200 + ((fastEntries.length * 37) % 8500),
        tags: parsed.tags,
        addedAt: Date.now(),
        addedOrder: allocateAddedOrder(),
        lastReadPage: 0,
        isCompleted: false,
        isFavorite: false,
        sourceType: 'archive',
        sourcePath: fullPath,
        coverGradient: pickGradient(fullPath),
        coverUrl: webpCover.coverUrl,
        coverFileName: webpCover.coverFileName,
        coverWebpBytes: webpCover.coverWebpBytes,
        loadCoverUrl: async () => webpCover.coverUrl,
        loadPages: async (): Promise<MangaPageDescriptor[]> =>
          fastEntries.map((entry, idx) => ({
            index: idx,
            name: entry.name.split('/').pop() || entry.name,
            loadUrl: () => loadFastUrl(entry),
          })),
      };
    }

    // Fallback: full JSZip parse for Zip64 / encrypted / non-standard ZIPs
    const zip = await JSZip.loadAsync(file);
    const imageEntries = Object.keys(zip.files)
      .filter((path) => !zip.files[path].dir && isImageFileName(path))
      .sort(compareNatural);

    if (imageEntries.length === 0) return null;

    const loadEntryUrl = async (entryName: string): Promise<string> => {
      const existing = urlCache.get(entryName);
      if (existing) return existing;
      const blob = await zip.files[entryName].async('blob');
      const typedBlob = blob.type ? blob : new Blob([blob], { type: guessMimeType(entryName) });
      const url = URL.createObjectURL(typedBlob);
      urlCache.set(entryName, url);
      return url;
    };

    const firstBlob = await zip.files[imageEntries[0]].async('blob');
    const typedFirst = firstBlob.type ? firstBlob : new Blob([firstBlob], { type: guessMimeType(imageEntries[0]) });
    const webpCover = await generateAndPersistWebpCover(itemId, typedFirst);

    return {
      id: itemId,
      libraryId,
      code: hashCode(fullPath + file.size),
      title: parsed.title,
      author: parsed.author,
      language: parsed.language,
      pageCount: imageEntries.length,
      rating: 4.85,
      likes: 1200 + ((imageEntries.length * 37) % 8500),
      tags: parsed.tags,
      addedAt: Date.now(),
      addedOrder: allocateAddedOrder(),
      lastReadPage: 0,
      isCompleted: false,
      isFavorite: false,
      sourceType: 'archive',
      sourcePath: fullPath,
      coverGradient: pickGradient(fullPath),
      coverUrl: webpCover.coverUrl,
      coverFileName: webpCover.coverFileName,
      coverWebpBytes: webpCover.coverWebpBytes,
      loadCoverUrl: async () => webpCover.coverUrl,
      loadPages: async (): Promise<MangaPageDescriptor[]> =>
        imageEntries.map((entryName, idx) => ({
          index: idx,
          name: entryName.split('/').pop() || entryName,
          loadUrl: () => loadEntryUrl(entryName),
        })),
    };
  } catch (err) {
    console.error('Failed to parse archive:', file.name, err);
    return null;
  }
}

export async function createMangaFromImageFiles(
  folderName: string,
  folderPath: string,
  files: Array<{ name: string; getFile: () => Promise<File> }>,
  libraryId = DEFAULT_LIBRARY_ID
): Promise<MangaItem | null> {
  const sorted = [...files].sort((a, b) => compareNatural(a.name, b.name));
  if (sorted.length === 0) return null;

  const itemId = `local_folder_${libraryId}_${folderPath}_${sorted.length}`;
  const parsed = parseMangaMetadataFromName(folderName, 'folder');
  const urlCache = new Map<number, string>();

  const loadByIndex = async (idx: number): Promise<string> => {
    const cached = urlCache.get(idx);
    if (cached) return cached;
    const f = await sorted[idx].getFile();
    const url = URL.createObjectURL(f);
    urlCache.set(idx, url);
    return url;
  };

  const firstFile = await sorted[0].getFile();
  const webpCover = await generateAndPersistWebpCover(itemId, firstFile);

  return {
    id: itemId,
    libraryId,
    code: hashCode(folderPath),
    title: parsed.title,
    author: parsed.author,
    language: parsed.language,
    pageCount: sorted.length,
    rating: 4.88,
    likes: 1500 + ((sorted.length * 53) % 9500),
    tags: parsed.tags,
    addedAt: Date.now(),
    addedOrder: allocateAddedOrder(),
    lastReadPage: 0,
    isCompleted: false,
    isFavorite: false,
    sourceType: 'folder',
    sourcePath: folderPath,
    coverGradient: pickGradient(folderPath),
    coverUrl: webpCover.coverUrl,
    coverFileName: webpCover.coverFileName,
    coverWebpBytes: webpCover.coverWebpBytes,
    loadCoverUrl: async () => webpCover.coverUrl,
    loadPages: async (): Promise<MangaPageDescriptor[]> =>
      sorted.map((item, idx) => ({
        index: idx,
        name: item.name,
        loadUrl: () => loadByIndex(idx),
      })),
  };
}

export async function scanDirectoryHandle(
  dirHandle: FileSystemDirectoryHandle,
  libraryId = DEFAULT_LIBRARY_ID,
  onProgress?: ImportProgressCallback
): Promise<MangaItem[]> {
  type Task =
    | { kind: 'folder'; name: string; path: string; images: Array<{ name: string; getFile: () => Promise<File> }> }
    | { kind: 'archive'; name: string; path: string; handle: FileSystemFileHandle };

  const tasks: Task[] = [];

  async function walk(handle: FileSystemDirectoryHandle, currentPath: string) {
    const directImages: Array<{ name: string; getFile: () => Promise<File> }> = [];
    const subDirs: Array<{ name: string; handle: FileSystemDirectoryHandle }> = [];
    const archives: Array<{ name: string; handle: FileSystemFileHandle }> = [];

    for await (const entry of handle.values()) {
      if (entry.kind === 'file') {
        if (isImageFileName(entry.name)) {
          directImages.push({
            name: entry.name,
            getFile: () => (entry as FileSystemFileHandle).getFile(),
          });
        } else if (isArchiveFileName(entry.name)) {
          archives.push({ name: entry.name, handle: entry as FileSystemFileHandle });
        }
      } else if (entry.kind === 'directory' && !entry.name.startsWith('.') && entry.name !== '__MACOSX') {
        subDirs.push({ name: entry.name, handle: entry as FileSystemDirectoryHandle });
      }
    }

    if (directImages.length > 0) {
      tasks.push({ kind: 'folder', name: handle.name, path: currentPath, images: directImages });
    }

    for (const arch of archives) {
      tasks.push({
        kind: 'archive',
        name: arch.name,
        path: `${currentPath}/${arch.name}`,
        handle: arch.handle,
      });
    }

    for (const sub of subDirs.sort((a, b) => compareNatural(a.name, b.name))) {
      await walk(sub.handle, `${currentPath}/${sub.name}`);
    }
  }

  await walk(dirHandle, dirHandle.name);

  let done = 0;
  const total = tasks.length;
  onProgress?.(0, total, tasks[0]?.name || '');

  const results = await runWithConcurrency(tasks, IMPORT_CONCURRENCY, async (task) => {
    const res =
      task.kind === 'folder'
        ? await createMangaFromImageFiles(task.name, task.path, task.images, libraryId)
        : await createMangaFromArchiveFile(await task.handle.getFile(), task.path, libraryId);
    done += 1;
    onProgress?.(done, total, task.name);
    return res;
  });

  return results.filter((item): item is MangaItem => item !== null);
}

export async function scanBrowserFileList(
  fileList: FileList,
  libraryId = DEFAULT_LIBRARY_ID,
  onProgress?: ImportProgressCallback
): Promise<MangaItem[]> {
  const archiveTasks: Array<{ file: File; rel: string }> = [];
  const folderBuckets = new Map<string, Array<{ name: string; getFile: () => Promise<File> }>>();

  for (let i = 0; i < fileList.length; i++) {
    const file = fileList[i];
    const rel = file.webkitRelativePath || file.name;

    if (isArchiveFileName(file.name)) {
      archiveTasks.push({ file, rel });
      continue;
    }

    if (isImageFileName(file.name)) {
      const parts = rel.split('/');
      const folderPath = parts.length > 1 ? parts.slice(0, -1).join('/') : '本地导入漫画';
      const bucket = folderBuckets.get(folderPath) || [];
      bucket.push({ name: file.name, getFile: async () => file });
      folderBuckets.set(folderPath, bucket);
    }
  }

  const folderTasks = Array.from(folderBuckets.entries()).map(([folderPath, files]) => ({
    folderName: folderPath.split('/').pop() || folderPath,
    folderPath,
    files,
  }));

  const total = archiveTasks.length + folderTasks.length;
  let done = 0;
  onProgress?.(0, total, archiveTasks[0]?.file.name || folderTasks[0]?.folderName || '');

  const [archResults, folderResults] = await Promise.all([
    runWithConcurrency(archiveTasks, IMPORT_CONCURRENCY, async (t) => {
      const item = await createMangaFromArchiveFile(t.file, t.rel, libraryId);
      done += 1;
      onProgress?.(done, total, t.file.name);
      return item;
    }),
    runWithConcurrency(folderTasks, IMPORT_CONCURRENCY, async (t) => {
      const item = await createMangaFromImageFiles(t.folderName, t.folderPath, t.files, libraryId);
      done += 1;
      onProgress?.(done, total, t.folderName);
      return item;
    }),
  ]);

  return [...archResults, ...folderResults].filter((item): item is MangaItem => item !== null);
}

export async function scanDroppedItems(
  dataTransfer: DataTransfer,
  libraryId = DEFAULT_LIBRARY_ID,
  onProgress?: ImportProgressCallback
): Promise<MangaItem[]> {
  const entries: FileSystemEntry[] = [];

  if (dataTransfer.items && dataTransfer.items.length > 0) {
    for (let i = 0; i < dataTransfer.items.length; i++) {
      const item = dataTransfer.items[i];
      const entry = item.webkitGetAsEntry?.();
      if (entry) entries.push(entry);
    }
  }

  if (entries.length === 0 && dataTransfer.files.length > 0) {
    return scanBrowserFileList(dataTransfer.files, libraryId, onProgress);
  }

  async function readEntryFile(fileEntry: FileSystemFileEntry): Promise<File> {
    return new Promise((resolve, reject) => fileEntry.file(resolve, reject));
  }

  async function readAllDirEntries(dirEntry: FileSystemDirectoryEntry): Promise<FileSystemEntry[]> {
    const reader = dirEntry.createReader();
    const all: FileSystemEntry[] = [];
    const readBatch = (): Promise<FileSystemEntry[]> =>
      new Promise((resolve, reject) => reader.readEntries(resolve, reject));
    while (true) {
      const batch = await readBatch();
      if (batch.length === 0) break;
      all.push(...batch);
    }
    return all;
  }

  type DropTask =
    | { kind: 'archive'; name: string; path: string; fileEntry: FileSystemFileEntry }
    | { kind: 'folder'; name: string; path: string; images: Array<{ name: string; getFile: () => Promise<File> }> };

  const tasks: DropTask[] = [];

  async function traverse(entry: FileSystemEntry, currentPath: string) {
    if (entry.isFile) {
      if (isArchiveFileName(entry.name)) {
        tasks.push({
          kind: 'archive',
          name: entry.name,
          path: currentPath,
          fileEntry: entry as FileSystemFileEntry,
        });
      }
      return;
    }

    if (entry.isDirectory) {
      if (entry.name.startsWith('.') || entry.name === '__MACOSX') return;
      const children = await readAllDirEntries(entry as FileSystemDirectoryEntry);
      const directImages: Array<{ name: string; getFile: () => Promise<File> }> = [];
      const childDirs: FileSystemEntry[] = [];

      for (const child of children) {
        if (child.isFile) {
          if (isImageFileName(child.name)) {
            directImages.push({
              name: child.name,
              getFile: () => readEntryFile(child as FileSystemFileEntry),
            });
          } else if (isArchiveFileName(child.name)) {
            tasks.push({
              kind: 'archive',
              name: child.name,
              path: `${currentPath}/${child.name}`,
              fileEntry: child as FileSystemFileEntry,
            });
          }
        } else if (child.isDirectory) {
          childDirs.push(child);
        }
      }

      if (directImages.length > 0) {
        tasks.push({ kind: 'folder', name: entry.name, path: currentPath, images: directImages });
      }

      for (const dir of childDirs) {
        await traverse(dir, `${currentPath}/${dir.name}`);
      }
    }
  }

  const looseImages: Array<{ name: string; getFile: () => Promise<File> }> = [];
  for (const entry of entries) {
    if (entry.isFile && isImageFileName(entry.name)) {
      const f = await readEntryFile(entry as FileSystemFileEntry);
      looseImages.push({ name: f.name, getFile: async () => f });
    } else {
      await traverse(entry, entry.name);
    }
  }

  if (looseImages.length > 0) {
    tasks.push({
      kind: 'folder',
      name: '拖放导入图片集',
      path: `dropped_${Date.now()}`,
      images: looseImages,
    });
  }

  let done = 0;
  const total = tasks.length;
  onProgress?.(0, total, tasks[0]?.name || '');

  const results = await runWithConcurrency(tasks, IMPORT_CONCURRENCY, async (task) => {
    const res =
      task.kind === 'folder'
        ? await createMangaFromImageFiles(task.name, task.path, task.images, libraryId)
        : await createMangaFromArchiveFile(await readEntryFile(task.fileEntry), task.path, libraryId);
    done += 1;
    onProgress?.(done, total, task.name);
    return res;
  });

  return results.filter((item): item is MangaItem => item !== null);
}

interface TauriDiscoveredEntry {
  id: string;
  titleRaw: string;
  sourceType: 'folder' | 'archive';
  sourcePath: string;
  pageEntries: string[];
  modifiedMs: number;
}

async function fetchTauriPageBlob(
  sourceType: 'folder' | 'archive',
  basePath: string,
  entryPath: string
): Promise<Blob> {
  const { invoke } = await import('@tauri-apps/api/core');
  const rawBytes = await invoke<ArrayBuffer>('read_manga_page', {
    sourceType,
    basePath,
    entryPath,
  });
  return new Blob([rawBytes], { type: guessMimeType(entryPath) });
}

async function loadTauriPageBlobUrl(
  sourceType: 'folder' | 'archive',
  basePath: string,
  entryPath: string,
  cache: Map<string, string>
): Promise<string> {
  const key = `${basePath}::${entryPath}`;
  const cached = cache.get(key);
  if (cached) return cached;

  const blob = await fetchTauriPageBlob(sourceType, basePath, entryPath);
  const url = URL.createObjectURL(blob);
  cache.set(key, url);
  return url;
}

async function buildTauriMangaItemsFromEntries(
  allEntries: TauriDiscoveredEntry[],
  libraryId: string,
  onProgress?: ImportProgressCallback
): Promise<MangaItem[]> {
  const urlCache = new Map<string, string>();
  const validEntries = allEntries.filter((e) => e.pageEntries.length > 0);
  const total = validEntries.length;
  let done = 0;
  onProgress?.(0, total, validEntries[0]?.titleRaw || '');

  const items = await runWithConcurrency(validEntries, IMPORT_CONCURRENCY, async (entry) => {
    const sortedPages = [...entry.pageEntries].sort((a, b) =>
      compareNatural(a.replace(/::/g, '/'), b.replace(/::/g, '/'))
    );
    const itemId = `tauri_${libraryId}_${entry.id}`;
    const parsed = parseMangaMetadataFromName(entry.titleRaw, entry.sourceType);
    const hasNestedArchive = entry.sourceType === 'folder' && sortedPages.some((p) => p.includes('::'));
    const tags =
      hasNestedArchive && !parsed.tags.includes('压缩包漫画')
        ? [...parsed.tags, '压缩包漫画']
        : parsed.tags;
    const firstBlob = await fetchTauriPageBlob(entry.sourceType, entry.sourcePath, sortedPages[0]);
    const webpCover = await generateAndPersistWebpCover(itemId, firstBlob);

    done += 1;
    onProgress?.(done, total, parsed.title);

    return {
      id: itemId,
      libraryId,
      code: hashCode(entry.sourcePath),
      title: parsed.title,
      author: parsed.author,
      language: parsed.language,
      pageCount: sortedPages.length,
      rating: 4.88,
      likes: 1400 + ((sortedPages.length * 41) % 9000),
      tags,
      addedAt: Date.now(),
      addedOrder: allocateAddedOrder(),
      lastReadPage: 0,
      isCompleted: false,
      isFavorite: false,
      sourceType: entry.sourceType,
      sourcePath: entry.sourcePath,
      coverGradient: pickGradient(entry.sourcePath),
      coverUrl: webpCover.coverUrl,
      coverFileName: webpCover.coverFileName,
      coverWebpBytes: webpCover.coverWebpBytes,
      loadCoverUrl: async () => webpCover.coverUrl,
      loadPages: async (): Promise<MangaPageDescriptor[]> =>
        sortedPages.map((pageEntry, idx) => ({
          index: idx,
          name: pageEntry.split(/::|[\\/]/).pop() || pageEntry,
          loadUrl: () => loadTauriPageBlobUrl(entry.sourceType, entry.sourcePath, pageEntry, urlCache),
        })),
    } satisfies MangaItem;
  });

  return items;
}

export async function scanTauriPaths(
  paths: string[],
  libraryId = DEFAULT_LIBRARY_ID,
  onProgress?: ImportProgressCallback
): Promise<MangaItem[]> {
  const { invoke } = await import('@tauri-apps/api/core');

  const entryBatches = await runWithConcurrency(paths, IMPORT_CONCURRENCY, async (targetPath) => {
    try {
      return await invoke<TauriDiscoveredEntry[]>('scan_manga_path', { path: targetPath });
    } catch (err) {
      console.error('Tauri scan failed for path:', targetPath, err);
      return [] as TauriDiscoveredEntry[];
    }
  });

  return buildTauriMangaItemsFromEntries(entryBatches.flat(), libraryId, onProgress);
}

export async function scanTauriFoldersAsCards(
  paths: string[],
  libraryId = DEFAULT_LIBRARY_ID,
  onProgress?: ImportProgressCallback
): Promise<MangaItem[]> {
  const { invoke } = await import('@tauri-apps/api/core');

  const entries = await runWithConcurrency(paths, IMPORT_CONCURRENCY, async (targetPath) => {
    try {
      return await invoke<TauriDiscoveredEntry | null>('scan_folder_as_single_card', { path: targetPath });
    } catch (err) {
      console.error('Tauri folder-as-card scan failed:', targetPath, err);
      return null;
    }
  });

  const valid = entries.filter((e): e is TauriDiscoveredEntry => e !== null);
  return buildTauriMangaItemsFromEntries(valid, libraryId, onProgress);
}

async function createMangaFromMixedFolderCard(
  folderName: string,
  folderPath: string,
  imageEntries: Array<{ relName: string; getFile: () => Promise<File> }>,
  archiveEntries: Array<{ relName: string; getFile: () => Promise<File> }>,
  libraryId: string,
  onProgress?: ImportProgressCallback
): Promise<MangaItem | null> {
  const urlCache = new Map<string, string>();
  const allSources: IndexedArchivePage[] = [];

  for (const img of imageEntries) {
    const baseName = img.relName.split('/').pop() || img.relName;
    allSources.push({
      sortKey: img.relName,
      displayName: baseName,
      loadBlob: () => img.getFile(),
      loadUrl: async () => {
        const cached = urlCache.get(img.relName);
        if (cached) return cached;
        const f = await img.getFile();
        const url = URL.createObjectURL(f);
        urlCache.set(img.relName, url);
        return url;
      },
    });
  }

  const totalSteps = Math.max(1, archiveEntries.length);
  let doneSteps = 0;
  onProgress?.(0, totalSteps, archiveEntries[0]?.relName || folderName);

  if (archiveEntries.length > 0) {
    const batches = await runWithConcurrency(archiveEntries, IMPORT_CONCURRENCY, async (arch) => {
      try {
        const file = await arch.getFile();
        return await indexArchiveFilePages(file, arch.relName, urlCache);
      } catch (err) {
        console.error('Failed indexing nested archive in folder card:', arch.relName, err);
        return [] as IndexedArchivePage[];
      } finally {
        doneSteps += 1;
        onProgress?.(doneSteps, totalSteps, arch.relName);
      }
    });
    for (const batch of batches) {
      allSources.push(...batch);
    }
  }

  allSources.sort((a, b) => compareNatural(a.sortKey, b.sortKey));
  if (allSources.length === 0) return null;

  const itemId = `local_folder_card_${libraryId}_${folderPath}_${allSources.length}`;
  const parsed = parseMangaMetadataFromName(folderName, 'folder');
  const tags =
    archiveEntries.length > 0 && !parsed.tags.includes('压缩包漫画')
      ? [...parsed.tags, '压缩包漫画']
      : parsed.tags;

  const firstBlob = await allSources[0].loadBlob();
  const webpCover = await generateAndPersistWebpCover(itemId, firstBlob);
  onProgress?.(totalSteps, totalSteps, folderName);

  return {
    id: itemId,
    libraryId,
    code: hashCode(folderPath),
    title: parsed.title,
    author: parsed.author,
    language: parsed.language,
    pageCount: allSources.length,
    rating: 4.88,
    likes: 1500 + ((allSources.length * 53) % 9500),
    tags,
    addedAt: Date.now(),
    addedOrder: allocateAddedOrder(),
    lastReadPage: 0,
    isCompleted: false,
    isFavorite: false,
    sourceType: 'folder',
    sourcePath: folderPath,
    coverGradient: pickGradient(folderPath),
    coverUrl: webpCover.coverUrl,
    coverFileName: webpCover.coverFileName,
    coverWebpBytes: webpCover.coverWebpBytes,
    loadCoverUrl: async () => webpCover.coverUrl,
    loadPages: async (): Promise<MangaPageDescriptor[]> =>
      allSources.map((src, idx) => ({
        index: idx,
        name: src.displayName,
        loadUrl: src.loadUrl,
      })),
  };
}

export async function scanDirectoryHandleAsSingleCard(
  dirHandle: FileSystemDirectoryHandle,
  libraryId = DEFAULT_LIBRARY_ID,
  onProgress?: ImportProgressCallback
): Promise<MangaItem[]> {
  const imageEntries: Array<{ relName: string; getFile: () => Promise<File> }> = [];
  const archiveEntries: Array<{ relName: string; getFile: () => Promise<File> }> = [];

  async function walk(handle: FileSystemDirectoryHandle, prefix: string) {
    const subDirs: Array<{ name: string; handle: FileSystemDirectoryHandle }> = [];
    for await (const entry of handle.values()) {
      if (entry.kind === 'file') {
        const relName = prefix ? `${prefix}/${entry.name}` : entry.name;
        if (isImageFileName(entry.name)) {
          imageEntries.push({
            relName,
            getFile: () => (entry as FileSystemFileHandle).getFile(),
          });
        } else if (isArchiveFileName(entry.name)) {
          archiveEntries.push({
            relName,
            getFile: () => (entry as FileSystemFileHandle).getFile(),
          });
        }
      } else if (entry.kind === 'directory' && !entry.name.startsWith('.') && entry.name !== '__MACOSX') {
        subDirs.push({ name: entry.name, handle: entry as FileSystemDirectoryHandle });
      }
    }
    for (const sub of subDirs.sort((a, b) => compareNatural(a.name, b.name))) {
      await walk(sub.handle, prefix ? `${prefix}/${sub.name}` : sub.name);
    }
  }

  onProgress?.(0, 1, dirHandle.name);
  await walk(dirHandle, '');
  if (imageEntries.length === 0 && archiveEntries.length === 0) return [];

  const item = await createMangaFromMixedFolderCard(
    dirHandle.name,
    dirHandle.name,
    imageEntries,
    archiveEntries,
    libraryId,
    onProgress
  );
  return item ? [item] : [];
}

export async function scanBrowserFileListAsSingleCard(
  fileList: FileList,
  libraryId = DEFAULT_LIBRARY_ID,
  onProgress?: ImportProgressCallback
): Promise<MangaItem[]> {
  const imageEntries: Array<{ relName: string; getFile: () => Promise<File> }> = [];
  const archiveEntries: Array<{ relName: string; getFile: () => Promise<File> }> = [];
  let rootName = '本地导入文件夹';

  for (let i = 0; i < fileList.length; i++) {
    const file = fileList[i];
    const rel = file.webkitRelativePath || file.name;
    if (rel.includes('/')) {
      const candidateRoot = rel.split('/')[0];
      if (candidateRoot && rootName === '本地导入文件夹') {
        rootName = candidateRoot;
      }
    }
    if (rel.includes('__MACOSX') || file.name.startsWith('.')) continue;
    if (isImageFileName(file.name)) {
      imageEntries.push({ relName: rel, getFile: async () => file });
    } else if (isArchiveFileName(file.name)) {
      archiveEntries.push({ relName: rel, getFile: async () => file });
    }
  }

  if (imageEntries.length === 0 && archiveEntries.length === 0) return [];
  const item = await createMangaFromMixedFolderCard(
    rootName,
    rootName,
    imageEntries,
    archiveEntries,
    libraryId,
    onProgress
  );
  return item ? [item] : [];
}

export async function rehydrateStoredRecords(records: StoredMangaRecord[]): Promise<MangaItem[]> {
  const urlCache = new Map<string, string>();
  const validRecords = records.filter((rec) => rec.sourceType !== 'demo');

  const results = await runWithConcurrency(validRecords, 8, async (rec) => {
    const coverFileName = rec.coverFileName || sanitizeCoverFileName(rec.id);
    const coverUrl = await loadCoverWebpUrl(coverFileName);

    return {
      ...rec,
      libraryId: rec.libraryId || DEFAULT_LIBRARY_ID,
      coverFileName,
      coverUrl,
      loadCoverUrl: async () => coverUrl,
      loadPages: async (): Promise<MangaPageDescriptor[]> => {
        if (!isTauriEnv()) return [];
        try {
          const { invoke } = await import('@tauri-apps/api/core');
          let matched: TauriDiscoveredEntry | null = null;
          if (rec.sourceType === 'folder' && rec.id.includes('_dir_card_')) {
            matched = await invoke<TauriDiscoveredEntry | null>('scan_folder_as_single_card', {
              path: rec.sourcePath,
            });
          } else {
            const entries = await invoke<TauriDiscoveredEntry[]>('scan_manga_path', { path: rec.sourcePath });
            matched = entries.find((e) => e.sourcePath === rec.sourcePath) || entries[0] || null;
            if (!matched && rec.sourceType === 'folder') {
              matched = await invoke<TauriDiscoveredEntry | null>('scan_folder_as_single_card', {
                path: rec.sourcePath,
              });
            }
          }
          if (!matched) return [];
          const sortedPages = [...matched.pageEntries].sort((a, b) =>
            compareNatural(a.replace(/::/g, '/'), b.replace(/::/g, '/'))
          );
          return sortedPages.map((pageEntry, idx) => ({
            index: idx,
            name: pageEntry.split(/::|[\\/]/).pop() || pageEntry,
            loadUrl: () => loadTauriPageBlobUrl(matched!.sourceType, matched!.sourcePath, pageEntry, urlCache),
          }));
        } catch (err) {
          console.error('Failed lazy loading pages for stored record:', rec.sourcePath, err);
          return [];
        }
      },
    } satisfies MangaItem;
  });

  return results;
}

export async function openMangaLocalFolder(item: MangaItem): Promise<{ ok: boolean; message?: string }> {
  if (item.sourceType === 'demo') {
    return { ok: false, message: '示例演示漫画没有对应的本地磁盘文件夹' };
  }
  if (!isTauriEnv()) {
    return {
      ok: false,
      message: `浏览器预览模式受安全限制无法直接打开系统资源管理器（打包 EXE 后可直达：${item.sourcePath}）`,
    };
  }
  try {
    const { invoke } = await import('@tauri-apps/api/core');
    await invoke('open_manga_folder', {
      sourceType: item.sourceType,
      sourcePath: item.sourcePath,
    });
    return { ok: true };
  } catch (err) {
    const msg = typeof err === 'string' ? err : err instanceof Error ? err.message : '打开本地文件夹失败';
    return { ok: false, message: msg };
  }
}

export async function pickTauriFolderAndScan(
  libraryId = DEFAULT_LIBRARY_ID,
  onProgress?: ImportProgressCallback
): Promise<{ paths: string[]; items: MangaItem[] }> {
  const { open } = await import('@tauri-apps/plugin-dialog');
  const selected = await open({
    directory: true,
    multiple: true,
    title: '选择本地漫画文件夹（自动识别子文件夹与压缩包）',
  });
  if (!selected) return { paths: [], items: [] };
  const paths = Array.isArray(selected) ? selected : [selected];
  const items = await scanTauriPaths(paths, libraryId, onProgress);
  return { paths, items };
}

export async function pickTauriFoldersAsCardsAndScan(
  libraryId = DEFAULT_LIBRARY_ID,
  onProgress?: ImportProgressCallback
): Promise<{ paths: string[]; items: MangaItem[] }> {
  const { open } = await import('@tauri-apps/plugin-dialog');
  const selected = await open({
    directory: true,
    multiple: true,
    title: '选择要添加为卡片的文件夹（每个所选文件夹生成 1 张漫画卡片）',
  });
  if (!selected) return { paths: [], items: [] };
  const paths = Array.isArray(selected) ? selected : [selected];
  const items = await scanTauriFoldersAsCards(paths, libraryId, onProgress);
  return { paths, items };
}

export async function pickTauriArchivesAndScan(
  libraryId = DEFAULT_LIBRARY_ID,
  onProgress?: ImportProgressCallback
): Promise<{ paths: string[]; items: MangaItem[] }> {
  const { open } = await import('@tauri-apps/plugin-dialog');
  const selected = await open({
    directory: false,
    multiple: true,
    title: '选择漫画压缩包 (ZIP / CBZ)',
    filters: [{ name: '漫画压缩包', extensions: ['zip', 'cbz'] }],
  });
  if (!selected) return { paths: [], items: [] };
  const paths = Array.isArray(selected) ? selected : [selected];
  const items = await scanTauriPaths(paths, libraryId, onProgress);
  return { paths, items };
}
