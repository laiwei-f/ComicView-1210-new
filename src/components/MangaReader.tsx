import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Columns2,
  Eye,
  FlipHorizontal2,
  FlipVertical2,
  FolderOpen,
  GalleryThumbnails,
  Link2,
  Maximize2,
  Minimize2,
  Moon,
  NotebookPen,
  RotateCcw,
  RotateCw,
  Rows3,
  Scan,
  Settings2,
  Sparkles,
  Square,
  Sun,
  Trash2,
  Unlink2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { MangaItem, MangaPageDescriptor, PageBookmark, ReaderBg, ReaderSettings } from '../types/manga';
import { detectSeamContinuity } from '../utils/spreadDetector';
import { getNextThemeId, getThemeConfig } from '../utils/themes';

interface MangaReaderProps {
  item: MangaItem;
  settings: ReaderSettings;
  manualStitches?: Record<number, boolean>;
  pageBookmarks?: Record<number, PageBookmark>;
  onUpdateSettings: (next: ReaderSettings) => void;
  onUpdateManualStitches?: (id: string, next: Record<number, boolean>) => void;
  onUpdatePageBookmarks?: (id: string, next: Record<number, PageBookmark>) => void;
  onSaveAsDefaultSettings?: (settings: ReaderSettings) => void;
  onProgressChange: (id: string, pageIndex: number, isCompleted: boolean) => void;
  onOpenLocalFolder?: (item: MangaItem) => void;
  onClose: () => void;
}

export const MangaReader: React.FC<MangaReaderProps> = ({
  item,
  settings,
  manualStitches,
  pageBookmarks,
  onUpdateSettings,
  onUpdateManualStitches,
  onUpdatePageBookmarks,
  onSaveAsDefaultSettings,
  onProgressChange,
  onOpenLocalFolder,
  onClose,
}) => {
  const [pages, setPages] = useState<MangaPageDescriptor[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [currentPage, setCurrentPage] = useState(
    Math.max(0, Math.min(item.lastReadPage || 0, Math.max(0, item.pageCount - 1)))
  );
  const [resolvedUrls, setResolvedUrls] = useState<Record<number, string>>({});
  const [pageDims, setPageDims] = useState<Record<number, { width: number; height: number }>>({});
  const [stitchResults, setStitchResults] = useState<Record<string, boolean>>({});
  const [localManualStitches, setLocalManualStitches] = useState<Record<number, boolean>>({});
  const [localPageBookmarks, setLocalPageBookmarks] = useState<Record<number, PageBookmark>>({});
  const [spreadBrightnessMap, setSpreadBrightnessMap] = useState<Record<string, number>>({});
  const [rotation, setRotation] = useState<0 | 90 | 180 | 270>(0);
  const [flipH, setFlipH] = useState(false);
  const [flipV, setFlipV] = useState(false);
  const [viewportSize, setViewportSize] = useState<{ width: number; height: number }>({
    width: typeof window !== 'undefined' ? window.innerWidth : 1280,
    height: typeof window !== 'undefined' ? window.innerHeight - 110 : 720,
  });
  const [showHud, setShowHud] = useState(true);
  const [showThumbs, setShowThumbs] = useState(false);
  const [showSettingsMenu, setShowSettingsMenu] = useState(false);
  const [showBookmarkPanel, setShowBookmarkPanel] = useState(false);
  const [noteDraft, setNoteDraft] = useState('');
  const [noteSavedFlash, setNoteSavedFlash] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const noteInputRef = useRef<HTMLTextAreaElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const progressTrackRef = useRef<HTMLDivElement | null>(null);
  const webtoonRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const decodedImgsRef = useRef<Record<number, HTMLImageElement>>({});
  const loadingIndicesRef = useRef<Set<number>>(new Set());
  const pagesRef = useRef<MangaPageDescriptor[]>([]);
  const resolvedUrlsRef = useRef<Record<number, string>>({});
  const pageDimsRef = useRef<Record<number, { width: number; height: number }>>({});
  const lastReadySpreadRef = useRef<number[]>([]);
  const itemLoadPagesRef = useRef(item.loadPages);
  const itemLastReadPageRef = useRef(item.lastReadPage);
  const itemPageCountRef = useRef(item.pageCount);
  const wheelLockRef = useRef<number>(0);
  const programmaticScrollUntilRef = useRef<number>(0);
  const hasScrolledInitialWebtoonRef = useRef(false);

  itemLoadPagesRef.current = item.loadPages;
  itemLastReadPageRef.current = item.lastReadPage;
  itemPageCountRef.current = item.pageCount;
  pagesRef.current = pages;
  resolvedUrlsRef.current = resolvedUrls;
  pageDimsRef.current = pageDims;

  useEffect(() => {
    let cancelled = false;
    const initialPage = Math.max(
      0,
      Math.min(itemLastReadPageRef.current || 0, Math.max(0, itemPageCountRef.current - 1))
    );
    setCurrentPage(initialPage);
    setLoadingList(true);
    setPageDims({});
    setResolvedUrls({});
    setStitchResults({});
    setLocalManualStitches({});
    setLocalPageBookmarks({});
    setSpreadBrightnessMap({});
    setRotation(0);
    setFlipH(false);
    setFlipV(false);
    setShowBookmarkPanel(false);
    pagesRef.current = [];
    resolvedUrlsRef.current = {};
    pageDimsRef.current = {};
    lastReadySpreadRef.current = [];
    decodedImgsRef.current = {};
    loadingIndicesRef.current.clear();
    hasScrolledInitialWebtoonRef.current = false;
    itemLoadPagesRef
      .current()
      .then((list) => {
        if (!cancelled) {
          pagesRef.current = list;
          setPages(list);
          setLoadingList(false);
        }
      })
      .catch((err) => {
        console.error('Failed loading pages:', err);
        if (!cancelled) setLoadingList(false);
      });
    return () => {
      cancelled = true;
    };
  }, [item.id]);

  // Dynamically measure actual display viewport whenever window, fullscreen, HUD, or thumb strip changes
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;

    const updateSize = () => {
      const nextW = el.clientWidth;
      const nextH = el.clientHeight;
      setViewportSize((prev) =>
        prev.width === nextW && prev.height === nextH ? prev : { width: nextW, height: nextH }
      );
    };

    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    window.addEventListener('resize', updateSize);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', updateSize);
    };
  }, [showHud, showThumbs, isFullscreen, settings.readingMode]);

  const decodeSinglePage = useCallback(async (idx: number) => {
    const list = pagesRef.current;
    if (
      idx < 0 ||
      idx >= list.length ||
      resolvedUrlsRef.current[idx] ||
      loadingIndicesRef.current.has(idx)
    ) {
      return;
    }

    loadingIndicesRef.current.add(idx);
    try {
      const url = await list[idx].loadUrl();
      let natW = 0;
      let natH = 0;
      await new Promise<void>((resolve) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = async () => {
          try {
            if (typeof img.decode === 'function') {
              await img.decode();
            }
          } catch {
            // decode() may reject for SVG/data URLs in some engines; onload is sufficient
          }
          decodedImgsRef.current[idx] = img;
          natW = img.naturalWidth;
          natH = img.naturalHeight;
          resolve();
        };
        img.onerror = () => resolve();
        img.src = url;
      });

      if (pagesRef.current !== list) return;

      if (natW > 0 && natH > 0) {
        pageDimsRef.current = { ...pageDimsRef.current, [idx]: { width: natW, height: natH } };
        setPageDims((prev) => (prev[idx] ? prev : { ...prev, [idx]: { width: natW, height: natH } }));
      }
      resolvedUrlsRef.current = { ...resolvedUrlsRef.current, [idx]: url };
      setResolvedUrls((prev) => (prev[idx] ? prev : { ...prev, [idx]: url }));
    } catch (err) {
      console.error('Page decode error:', idx, err);
    } finally {
      loadingIndicesRef.current.delete(idx);
    }
  }, []);

  const ensurePagesLoaded = useCallback(
    async (priorityIndices: number[], backgroundIndices: number[] = []) => {
      const list = pagesRef.current;
      const filterTargets = (indices: number[]) =>
        Array.from(new Set(indices)).filter(
          (idx) =>
            idx >= 0 &&
            idx < list.length &&
            !resolvedUrlsRef.current[idx] &&
            !loadingIndicesRef.current.has(idx)
        );

      const priorityTargets = filterTargets(priorityIndices);
      if (priorityTargets.length > 0) {
        await Promise.all(priorityTargets.map((idx) => decodeSinglePage(idx)));
      }

      const bgTargets = filterTargets(backgroundIndices);
      if (bgTargets.length > 0) {
        for (let i = 0; i < bgTargets.length; i += 2) {
          if (pagesRef.current !== list) break;
          const chunk = bgTargets.slice(i, i + 2);
          await Promise.all(chunk.map((idx) => decodeSinglePage(idx)));
        }
      }
    },
    [decodeSinglePage]
  );

  useEffect(() => {
    if (pages.length === 0) return;
    if (settings.readingMode === 'webtoon') {
      const priority = [currentPage, currentPage + 1];
      const bg: number[] = [];
      for (let i = Math.max(0, currentPage - 3); i <= Math.min(pages.length - 1, currentPage + 10); i++) {
        if (i !== currentPage && i !== currentPage + 1) bg.push(i);
      }
      ensurePagesLoaded(priority, bg);
    } else {
      const hasManualNext = (manualStitches ?? localManualStitches)[currentPage] === true;
      const priority =
        settings.readingMode === 'double' || settings.autoStitchSpread || hasManualNext
          ? [currentPage, currentPage + 1]
          : [currentPage];
      const bg = [
        currentPage + 1,
        currentPage + 2,
        currentPage - 1,
        currentPage + 3,
        currentPage + 4,
        currentPage - 2,
      ];
      ensurePagesLoaded(priority, bg);
    }
  }, [
    currentPage,
    pages,
    settings.readingMode,
    settings.autoStitchSpread,
    manualStitches,
    localManualStitches,
    ensurePagesLoaded,
  ]);

  // Background seam continuity inspection for single-page auto-stitching (including upcoming pages)
  useEffect(() => {
    if (settings.readingMode !== 'single' || !settings.autoStitchSpread || pages.length < 2) {
      return;
    }

    let cancelled = false;

    const loadImg = (idx: number, url: string): Promise<HTMLImageElement | null> => {
      const cached = decodedImgsRef.current[idx];
      if (cached && cached.src === url && cached.complete && cached.naturalWidth > 0) {
        return Promise.resolve(cached);
      }
      return new Promise((resolve) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          decodedImgsRef.current[idx] = img;
          resolve(img);
        };
        img.onerror = () => resolve(null);
        img.src = url;
      });
    };

    const candidateStarts = [
      currentPage,
      currentPage + 1,
      currentPage + 2,
      currentPage - 2,
      currentPage - 1,
    ].filter((idx) => idx >= 0 && idx + 1 < pages.length);

    (async () => {
      for (const startIdx of candidateStarts) {
        if (cancelled) return;
        const key = `${settings.direction}:${startIdx}`;
        if (stitchResults[key] !== undefined) continue;

        const u1 = resolvedUrls[startIdx];
        const u2 = resolvedUrls[startIdx + 1];
        if (!u1 || !u2) continue;

        const [img1, img2] = await Promise.all([loadImg(startIdx, u1), loadImg(startIdx + 1, u2)]);
        if (cancelled || !img1 || !img2) continue;

        const isMatch = detectSeamContinuity(img1, img2, settings.direction);
        if (cancelled) return;
        setStitchResults((prev) => (prev[key] !== undefined ? prev : { ...prev, [key]: isMatch }));
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    pages.length,
    resolvedUrls,
    currentPage,
    settings.readingMode,
    settings.autoStitchSpread,
    settings.direction,
    stitchResults,
  ]);



  // Initial scroll restoration when entering webtoon mode
  useEffect(() => {
    if (settings.readingMode !== 'webtoon' || loadingList || pages.length === 0) return;
    if (hasScrolledInitialWebtoonRef.current) return;
    hasScrolledInitialWebtoonRef.current = true;
    if (currentPage > 0 && webtoonRefs.current[currentPage]) {
      programmaticScrollUntilRef.current = Date.now() + 500;
      requestAnimationFrame(() => {
        webtoonRefs.current[currentPage]?.scrollIntoView({ behavior: 'auto', block: 'start' });
      });
    }
  }, [settings.readingMode, loadingList, pages.length, currentPage]);

  // Track continuous scroll position in webtoon mode to keep bottom LTR progress bar synced
  useEffect(() => {
    if (settings.readingMode !== 'webtoon') return;
    const viewport = viewportRef.current;
    if (!viewport || pages.length === 0) return;

    let rafId = 0;
    const detectVisiblePage = () => {
      rafId = 0;
      if (Date.now() < programmaticScrollUntilRef.current) return;

      const { scrollTop, clientHeight, scrollHeight } = viewport;
      if (scrollTop + clientHeight >= scrollHeight - 24) {
        setCurrentPage(pages.length - 1);
        return;
      }

      const probeY = scrollTop + clientHeight * 0.35;
      let bestIndex = 0;
      let bestDist = Infinity;

      for (let i = 0; i < pages.length; i++) {
        const el = webtoonRefs.current[i];
        if (!el) continue;
        const top = el.offsetTop;
        const bottom = top + el.offsetHeight;
        if (probeY >= top && probeY <= bottom) {
          bestIndex = i;
          bestDist = 0;
          break;
        }
        const dist = Math.min(Math.abs(probeY - top), Math.abs(probeY - bottom));
        if (dist < bestDist) {
          bestDist = dist;
          bestIndex = i;
        }
      }

      setCurrentPage((prev) => (prev !== bestIndex ? bestIndex : prev));
    };

    const handleScroll = () => {
      if (!rafId) {
        rafId = requestAnimationFrame(detectVisiblePage);
      }
    };

    viewport.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      viewport.removeEventListener('scroll', handleScroll);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [settings.readingMode, pages.length]);

  const effectiveManualStitches = manualStitches ?? localManualStitches;

  const isStitchedAt = useCallback(
    (startIdx: number): boolean => {
      if (settings.readingMode !== 'single') return false;
      if (startIdx < 0 || startIdx + 1 >= pages.length) return false;
      const manualOverride = effectiveManualStitches[startIdx];
      if (manualOverride !== undefined) return manualOverride;
      if (!settings.autoStitchSpread) return false;
      return Boolean(stitchResults[`${settings.direction}:${startIdx}`]);
    },
    [
      settings.readingMode,
      settings.autoStitchSpread,
      settings.direction,
      pages.length,
      effectiveManualStitches,
      stitchResults,
    ]
  );

  const isCurrentStitched = useMemo(() => isStitchedAt(currentPage), [isStitchedAt, currentPage]);

  const isManualStitchedCurrent = useMemo(() => {
    if (settings.readingMode !== 'single' || currentPage + 1 >= pages.length) return false;
    return effectiveManualStitches[currentPage] === true;
  }, [settings.readingMode, currentPage, pages.length, effectiveManualStitches]);

  const isAutoStitchedCurrent = isCurrentStitched && !isManualStitchedCurrent;

  const spreadIndices = useMemo(() => {
    if (pages.length === 0) return [];
    if (settings.readingMode === 'single') {
      if (isCurrentStitched && currentPage + 1 < pages.length) {
        const pair = [currentPage, currentPage + 1];
        return settings.direction === 'rtl' ? [...pair].reverse() : pair;
      }
      return [currentPage];
    }
    if (settings.coverOffset && currentPage === 0) return [0];
    const pair = [currentPage];
    if (currentPage + 1 < pages.length) pair.push(currentPage + 1);
    return settings.direction === 'rtl' ? [...pair].reverse() : pair;
  }, [pages.length, settings.readingMode, settings.coverOffset, settings.direction, currentPage, isCurrentStitched]);

  const isTargetSpreadReady = useMemo(
    () => spreadIndices.length > 0 && spreadIndices.every((idx) => Boolean(resolvedUrls[idx])),
    [spreadIndices, resolvedUrls]
  );

  if (isTargetSpreadReady) {
    lastReadySpreadRef.current = spreadIndices;
  }

  const activeSpread = useMemo(() => {
    if (isTargetSpreadReady) return spreadIndices;
    const prev = lastReadySpreadRef.current;
    if (prev.length > 0 && prev.every((idx) => Boolean(resolvedUrls[idx]))) {
      return prev;
    }
    return [];
  }, [isTargetSpreadReady, spreadIndices, resolvedUrls]);

  // Automatic scan color/luminance balancing between spread halves (activeSpread[0] is always left, activeSpread[1] is always right)
  useEffect(() => {
    if (activeSpread.length !== 2) return;
    const [idxA, idxB] = activeSpread;
    const key = `${idxA}-${idxB}`;
    if (spreadBrightnessMap[key] !== undefined) return;

    const imgA = decodedImgsRef.current[idxA];
    const imgB = decodedImgsRef.current[idxB];
    if (!imgA || !imgB || !imgA.complete || !imgB.complete || !imgA.naturalWidth || !imgB.naturalWidth) {
      return;
    }

    try {
      const canvas = document.createElement('canvas');
      canvas.width = 2;
      canvas.height = 64;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;

      const wA = imgA.naturalWidth;
      const hA = imgA.naturalHeight;
      const wB = imgB.naturalWidth;
      const hB = imgB.naturalHeight;

      const sxA = Math.max(0, wA - 2);
      const sxB = 0;

      const syA = Math.round(hA * 0.1);
      const shA = Math.round(hA * 0.8);
      const syB = Math.round(hB * 0.1);
      const shB = Math.round(hB * 0.8);

      ctx.clearRect(0, 0, 2, 64);
      ctx.drawImage(imgA, sxA, syA, 2, shA, 0, 0, 1, 64);
      ctx.drawImage(imgB, sxB, syB, 2, shB, 1, 0, 1, 64);

      const data = ctx.getImageData(0, 0, 2, 64).data;
      let sumA = 0;
      let sumB = 0;
      let count = 0;

      for (let y = 0; y < 64; y++) {
        const offA = y * 8;
        const offB = offA + 4;
        const lA = 0.299 * data[offA] + 0.587 * data[offA + 1] + 0.114 * data[offA + 2];
        const lB = 0.299 * data[offB] + 0.587 * data[offB + 1] + 0.114 * data[offB + 2];
        if (lA > 15 && lA < 245 && lB > 15 && lB < 245) {
          sumA += lA;
          sumB += lB;
          count++;
        }
      }

      if (count > 16 && sumB > 0) {
        const avgA = sumA / count;
        const avgB = sumB / count;
        let ratio = avgA / avgB;
        ratio = Math.max(0.92, Math.min(1.08, ratio));
        if (Math.abs(ratio - 1) > 0.012) {
          setSpreadBrightnessMap((prev) => ({ ...prev, [key]: ratio }));
        } else {
          setSpreadBrightnessMap((prev) => ({ ...prev, [key]: 1 }));
        }
      } else {
        setSpreadBrightnessMap((prev) => ({ ...prev, [key]: 1 }));
      }
    } catch {
      setSpreadBrightnessMap((prev) => ({ ...prev, [key]: 1 }));
    }
  }, [activeSpread, settings.direction, spreadBrightnessMap]);

  // Keep active spread + adjacent pre-decoded pages mounted in the DOM so flipping has zero mount/GPU flicker
  const renderPoolIndices = useMemo(() => {
    if (settings.readingMode === 'webtoon') return [];
    const set = new Set<number>();
    for (const idx of activeSpread) {
      if (resolvedUrls[idx]) set.add(idx);
    }
    for (let offset = -2; offset <= 4; offset++) {
      const idx = currentPage + offset;
      if (idx >= 0 && idx < pages.length && resolvedUrls[idx]) {
        set.add(idx);
      }
    }
    return Array.from(set).sort((a, b) => a - b);
  }, [settings.readingMode, activeSpread, currentPage, pages.length, resolvedUrls]);

  // Reset scroll to top when switching pages in zoomed/width-fit non-webtoon mode
  useEffect(() => {
    if (settings.readingMode === 'webtoon') return;
    const el = viewportRef.current;
    if (!el) return;
    if (el.scrollTop !== 0 || el.scrollLeft !== 0) {
      el.scrollTop = 0;
      el.scrollLeft = 0;
    }
  }, [currentPage, settings.readingMode]);

  // Report reading progress & completion whenever current page changes
  useEffect(() => {
    const total = pages.length || item.pageCount;
    if (total <= 0) return;
    const reachesLastPage = currentPage >= total - 1 || spreadIndices.includes(total - 1);
    onProgressChange(item.id, currentPage, Boolean(item.isCompleted || reachesLastPage));
  }, [
    item.id,
    item.pageCount,
    item.isCompleted,
    pages.length,
    currentPage,
    spreadIndices,
    onProgressChange,
  ]);

  const stepSize = useMemo(() => {
    if (settings.readingMode === 'single') {
      return isCurrentStitched ? 2 : 1;
    }
    if (settings.readingMode !== 'double') return 1;
    if (settings.coverOffset && currentPage === 0) return 1;
    return 2;
  }, [settings.readingMode, settings.coverOffset, currentPage, isCurrentStitched]);

  const toggleManualStitch = useCallback(() => {
    if (settings.readingMode !== 'single' || currentPage + 1 >= pages.length) return;
    const nextVal = !isCurrentStitched;
    const nextMap = { ...effectiveManualStitches, [currentPage]: nextVal };
    if (onUpdateManualStitches) {
      onUpdateManualStitches(item.id, nextMap);
    } else {
      setLocalManualStitches(nextMap);
    }
    if (nextVal) {
      ensurePagesLoaded([currentPage, currentPage + 1], []);
    }
  }, [
    settings.readingMode,
    currentPage,
    pages.length,
    isCurrentStitched,
    effectiveManualStitches,
    onUpdateManualStitches,
    item.id,
    ensurePagesLoaded,
  ]);

  const hasManualStitchOverrides = Object.keys(effectiveManualStitches).length > 0;

  const resetManualStitches = useCallback(() => {
    if (onUpdateManualStitches) {
      onUpdateManualStitches(item.id, {});
    } else {
      setLocalManualStitches({});
    }
  }, [onUpdateManualStitches, item.id]);

  const rotateClockwise = useCallback(() => {
    setRotation((prev) => (((prev + 90) % 360) as 0 | 90 | 180 | 270));
  }, []);

  const rotateCounterClockwise = useCallback(() => {
    setRotation((prev) => (((prev + 270) % 360) as 0 | 90 | 180 | 270));
  }, []);

  const resetTransform = useCallback(() => {
    setRotation(0);
    setFlipH(false);
    setFlipV(false);
  }, []);

  const effectiveBookmarks = pageBookmarks ?? localPageBookmarks;

  const commitPageBookmarks = useCallback(
    (next: Record<number, PageBookmark>) => {
      if (onUpdatePageBookmarks) {
        onUpdatePageBookmarks(item.id, next);
      } else {
        setLocalPageBookmarks(next);
      }
    },
    [onUpdatePageBookmarks, item.id]
  );

  const currentBookmark = effectiveBookmarks[currentPage];
  const sortedBookmarks = useMemo(
    () =>
      Object.values(effectiveBookmarks).sort((a, b) => a.pageIndex - b.pageIndex),
    [effectiveBookmarks]
  );

  // Sync draft note input whenever active page or stored note changes
  useEffect(() => {
    setNoteDraft(effectiveBookmarks[currentPage]?.note || '');
    setNoteSavedFlash(false);
  }, [currentPage, effectiveBookmarks]);

  const toggleCurrentBookmark = useCallback(() => {
    const existing = effectiveBookmarks[currentPage];
    if (existing) {
      if (existing.note && existing.note.trim().length > 0) {
        setShowBookmarkPanel(true);
        window.setTimeout(() => noteInputRef.current?.focus(), 40);
        return;
      }
      const next = { ...effectiveBookmarks };
      delete next[currentPage];
      commitPageBookmarks(next);
    } else {
      const now = Date.now();
      commitPageBookmarks({
        ...effectiveBookmarks,
        [currentPage]: {
          pageIndex: currentPage,
          note: '',
          createdAt: now,
          updatedAt: now,
        },
      });
    }
  }, [effectiveBookmarks, currentPage, commitPageBookmarks]);

  const saveCurrentNote = useCallback(() => {
    const trimmed = noteDraft.trim();
    const existing = effectiveBookmarks[currentPage];
    const now = Date.now();
    if (!trimmed && !existing) {
      return;
    }
    commitPageBookmarks({
      ...effectiveBookmarks,
      [currentPage]: {
        pageIndex: currentPage,
        note: trimmed,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      },
    });
    setNoteSavedFlash(true);
    window.setTimeout(() => setNoteSavedFlash(false), 1600);
  }, [noteDraft, effectiveBookmarks, currentPage, commitPageBookmarks]);

  const removeBookmarkAt = useCallback(
    (pageIdx: number) => {
      if (!effectiveBookmarks[pageIdx]) return;
      const next = { ...effectiveBookmarks };
      delete next[pageIdx];
      commitPageBookmarks(next);
      if (pageIdx === currentPage) {
        setNoteDraft('');
      }
    },
    [effectiveBookmarks, commitPageBookmarks, currentPage]
  );

  const goToPage = useCallback(
    (target: number) => {
      const clamped = Math.max(0, Math.min(target, Math.max(0, pages.length - 1)));
      setCurrentPage(clamped);
      if (settings.readingMode === 'webtoon' && webtoonRefs.current[clamped]) {
        programmaticScrollUntilRef.current = Date.now() + 650;
        webtoonRefs.current[clamped]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    },
    [pages.length, settings.readingMode]
  );

  const goNext = useCallback(() => {
    if (pages.length === 0) return;
    goToPage(currentPage + stepSize);
  }, [currentPage, stepSize, pages.length, goToPage]);

  const goPrev = useCallback(() => {
    if (pages.length === 0) return;
    if (settings.readingMode === 'single') {
      const prevOne = currentPage - 1;
      if (prevOne >= 1 && isStitchedAt(prevOne - 1)) {
        goToPage(prevOne - 1);
        return;
      }
      goToPage(prevOne);
      return;
    }
    if (settings.readingMode === 'double' && settings.coverOffset && currentPage === 1) {
      goToPage(0);
      return;
    }
    goToPage(currentPage - (settings.readingMode === 'double' ? 2 : 1));
  }, [
    currentPage,
    settings.readingMode,
    settings.coverOffset,
    isStitchedAt,
    pages.length,
    goToPage,
  ]);

  const handleFitScreen = useCallback(() => {
    if (settings.readingMode === 'webtoon') {
      const adaptiveW = Math.min(1400, Math.max(420, Math.round(viewportSize.width * 0.84)));
      onUpdateSettings({
        ...settings,
        fitMode: 'contain',
        zoom: 100,
        webtoonWidth: adaptiveW,
      });
    } else {
      onUpdateSettings({
        ...settings,
        fitMode: 'contain',
        zoom: 100,
      });
    }
  }, [settings, onUpdateSettings, viewportSize.width]);

  const toggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement && containerRef.current) {
      containerRef.current.requestFullscreen?.().catch(() => {});
    } else if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Mouse wheel page turning (single/double mode) & Ctrl+Wheel zoom
  const handleViewportWheel = useCallback(
    (e: React.WheelEvent<HTMLDivElement>) => {
      if (e.ctrlKey) {
        e.preventDefault();
        const delta = e.deltaY < 0 ? 10 : -10;
        if (settings.readingMode === 'webtoon') {
          const nextW = Math.min(1600, Math.max(360, settings.webtoonWidth + delta * 6));
          onUpdateSettings({ ...settings, webtoonWidth: nextW });
        } else {
          onUpdateSettings({
            ...settings,
            zoom: Math.min(250, Math.max(40, settings.zoom + delta)),
          });
        }
        return;
      }

      if (settings.readingMode === 'webtoon') return;

      const el = viewportRef.current;
      const hasVerticalScroll = el ? el.scrollHeight > el.clientHeight + 6 : false;
      if (hasVerticalScroll && el) {
        const atTop = el.scrollTop <= 2;
        const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 2;
        if ((e.deltaY < 0 && !atTop) || (e.deltaY > 0 && !atBottom)) {
          return;
        }
      }

      if (Math.abs(e.deltaY) < 4) return;

      const now = Date.now();
      if (now - wheelLockRef.current < 150) return;
      wheelLockRef.current = now;

      if (e.deltaY > 0) {
        goNext();
      } else {
        goPrev();
      }
    },
    [settings, onUpdateSettings, goNext, goPrev]
  );

  // Keyboard navigation & transform/stitch/bookmark shortcuts
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        if (e.key === 'Escape' && showBookmarkPanel) {
          setShowBookmarkPanel(false);
          target.blur();
        }
        return;
      }
      if (e.key === 'Escape') {
        if (showBookmarkPanel) {
          setShowBookmarkPanel(false);
        } else if (document.fullscreenElement) {
          document.exitFullscreen?.().catch(() => {});
        } else {
          onClose();
        }
        return;
      }
      if (e.key === 'f' || e.key === 'F') {
        toggleFullscreen();
        return;
      }
      if (e.key === 'r') {
        rotateClockwise();
        return;
      }
      if (e.key === 'R') {
        if (e.shiftKey) {
          rotateCounterClockwise();
        } else {
          rotateClockwise();
        }
        return;
      }
      if (e.key === 'm' || e.key === 'M') {
        setFlipH((v) => !v);
        return;
      }
      if (e.key === 's' || e.key === 'S') {
        toggleManualStitch();
        return;
      }
      if (e.key === 'b' || e.key === 'B') {
        toggleCurrentBookmark();
        return;
      }
      if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        setShowBookmarkPanel((prev) => {
          const next = !prev;
          if (next) {
            window.setTimeout(() => noteInputRef.current?.focus(), 40);
          }
          return next;
        });
        return;
      }
      const keyIsRtl = settings.readingMode !== 'webtoon' && settings.direction === 'rtl';
      if (e.key === 'ArrowRight') {
        keyIsRtl ? goPrev() : goNext();
      } else if (e.key === 'ArrowLeft') {
        keyIsRtl ? goNext() : goPrev();
      } else if (e.key === ' ' || e.key === 'PageDown') {
        if (settings.readingMode !== 'webtoon') {
          e.preventDefault();
          goNext();
        }
      } else if (e.key === 'PageUp') {
        if (settings.readingMode !== 'webtoon') {
          e.preventDefault();
          goPrev();
        }
      }
    };

    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [
    goNext,
    goPrev,
    onClose,
    settings.direction,
    settings.readingMode,
    toggleFullscreen,
    rotateClockwise,
    rotateCounterClockwise,
    toggleManualStitch,
    toggleCurrentBookmark,
    showBookmarkPanel,
  ]);

  // Webtoon progress bar MUST progress strictly Left -> Right; Single/Double obeys reading direction
  const barIsRtl = settings.readingMode !== 'webtoon' && settings.direction === 'rtl';

  const handleScrubPointer = useCallback(
    (clientX: number) => {
      if (!progressTrackRef.current || pages.length <= 1) return;
      const rect = progressTrackRef.current.getBoundingClientRect();
      const rawRatio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
      const ratio = barIsRtl ? 1 - rawRatio : rawRatio;
      const targetIndex = Math.round(ratio * (pages.length - 1));
      goToPage(targetIndex);
    },
    [pages.length, barIsRtl, goToPage]
  );

  const bgClass: Record<ReaderBg, string> = {
    dark: 'bg-[#07090F]',
    paper: 'bg-[#F4EFE4]',
    mist: 'bg-[#E3E7EE]',
  };

  const activeDoubleGap = isCurrentStitched
    ? 0
    : settings.readingMode === 'double' && spreadIndices.length > 1
    ? Math.max(0, settings.doublePageGap ?? 0)
    : 0;

  const isRotated90or270 = rotation === 90 || rotation === 270;
  const hasPageTransform = rotation !== 0 || flipH || flipV;
  const pageTransformCss = useMemo(() => {
    if (!hasPageTransform) return undefined;
    const parts: string[] = [];
    if (flipH) parts.push('scaleX(-1)');
    if (flipV) parts.push('scaleY(-1)');
    if (rotation !== 0) parts.push(`rotate(${rotation}deg)`);
    return parts.join(' ');
  }, [hasPageTransform, flipH, flipV, rotation]);

  // Compute dynamic display dimensions (pre-transform) accounting for 90/270 deg viewport swap
  const getDynamicPageDims = useCallback(
    (idx: number): { width: number; height: number } | null => {
      const dims = pageDims[idx];
      if (!dims) return null;

      const availW = Math.max(160, viewportSize.width);
      const availH = Math.max(160, viewportSize.height);
      const effAvailW = isRotated90or270 ? availH : availW;
      const effAvailH = isRotated90or270 ? availW : availH;
      const effFitMode = isRotated90or270
        ? settings.fitMode === 'height'
          ? 'width'
          : settings.fitMode === 'width'
          ? 'height'
          : settings.fitMode
        : settings.fitMode;

      const isDoubleSpread = spreadIndices.length > 1;
      const maxSlotW = isDoubleSpread
        ? Math.max(80, Math.floor((effAvailW - activeDoubleGap) / 2))
        : effAvailW;
      const zoomFactor = settings.zoom / 100;

      const { width: natW, height: natH } = dims;
      let baseScale = 1;

      if (effFitMode === 'contain') {
        baseScale = Math.min(maxSlotW / natW, effAvailH / natH);
      } else if (effFitMode === 'height') {
        baseScale = effAvailH / natH;
      } else if (effFitMode === 'width') {
        baseScale = maxSlotW / natW;
      } else {
        baseScale = 1;
      }

      const finalScale = baseScale * zoomFactor;
      return {
        width: Math.max(40, Math.floor(natW * finalScale)),
        height: Math.max(40, Math.floor(natH * finalScale)),
      };
    },
    [viewportSize, settings.fitMode, settings.zoom, spreadIndices.length, activeDoubleGap, pageDims, isRotated90or270]
  );

  const getDynamicPageStyle = useCallback(
    (idx: number): React.CSSProperties => {
      const computed = getDynamicPageDims(idx);
      if (computed) {
        return {
          width: `${computed.width}px`,
          height: `${computed.height}px`,
          maxWidth: 'none',
          maxHeight: 'none',
        };
      }

      const availW = Math.max(160, viewportSize.width);
      const availH = Math.max(160, viewportSize.height);
      const effAvailW = isRotated90or270 ? availH : availW;
      const effAvailH = isRotated90or270 ? availW : availH;
      const isDoubleSpread = spreadIndices.length > 1;
      const maxSlotW = isDoubleSpread
        ? Math.max(80, Math.floor((effAvailW - activeDoubleGap) / 2))
        : effAvailW;
      const zoomFactor = settings.zoom / 100;

      if (settings.fitMode === 'contain' || settings.fitMode === 'height') {
        return {
          maxWidth: `${Math.floor(maxSlotW * zoomFactor)}px`,
          maxHeight: `${Math.floor(effAvailH * zoomFactor)}px`,
          width: 'auto',
          height: 'auto',
          objectFit: 'contain',
        };
      }
      if (settings.fitMode === 'width') {
        return {
          width: `${Math.floor(maxSlotW * zoomFactor)}px`,
          height: 'auto',
        };
      }
      return { width: 'auto', height: 'auto', maxWidth: 'none' };
    },
    [getDynamicPageDims, viewportSize, settings.fitMode, settings.zoom, spreadIndices.length, activeDoubleGap, isRotated90or270]
  );

  const handleImageLoad = useCallback((idx: number, e: React.SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget;
    decodedImgsRef.current[idx] = img;
    const natW = img.naturalWidth;
    const natH = img.naturalHeight;
    if (!natW || !natH) return;
    setPageDims((prev) => {
      const existing = prev[idx];
      if (existing && existing.width === natW && existing.height === natH) return prev;
      return { ...prev, [idx]: { width: natW, height: natH } };
    });
  }, []);

  const totalCount = pages.length || item.pageCount;
  const effectiveDisplayPage = isCurrentStitched ? Math.min(totalCount - 1, currentPage + 1) : currentPage;
  const atEnd = currentPage >= pages.length - 1 || spreadIndices.includes(pages.length - 1);
  const progressRatio = totalCount > 1 ? effectiveDisplayPage / (totalCount - 1) : 1;
  const progressPct = Math.round(progressRatio * 100);
  const pageCounterText = isCurrentStitched
    ? `${currentPage + 1}-${currentPage + 2} / ${totalCount}`
    : `${currentPage + 1} / ${totalCount}`;
  const isRtl = settings.direction === 'rtl';
  const activeBgMeta = getThemeConfig(settings.bgColor);
  const webtoonDisplayWidth = Math.round(
    Math.min(viewportSize.width, Math.max(320, settings.webtoonWidth * (settings.zoom / 100)))
  );

  return (
    <div
      ref={containerRef}
      className={`fixed inset-0 z-50 flex flex-col ${bgClass[settings.bgColor] || bgClass.dark} select-none transition-colors duration-150`}
    >
      {/* Floating Restore HUD Button when HUD is hidden */}
      {!showHud && (
        <button
          type="button"
          onClick={() => setShowHud(true)}
          title="显示阅读器工具栏"
          className="fixed right-4 top-4 z-40 inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-black/70 backdrop-blur-md px-3 py-1.5 text-xs text-slate-200 hover:bg-[#5B46F6] hover:text-white transition-colors shadow-lg"
        >
          <Eye className="h-3.5 w-3.5" />
          显示工具栏
        </button>
      )}

      {/* Top Reader Bar (collapses completely when showHud is false so screen expands cleanly) */}
      {showHud && (
        <header className="z-30 flex items-center justify-between gap-3 border-b border-white/10 bg-[#0B0E18]/92 backdrop-blur-md px-4 py-2.5">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/10 whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="h-4 w-4" />
              返回画廊
            </button>
            {item.sourceType !== 'demo' && onOpenLocalFolder && (
              <button
                type="button"
                onClick={() => onOpenLocalFolder(item)}
                title={`打开漫画所在本地文件夹 (${item.sourcePath})`}
                className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-amber-300 hover:bg-white/10 whitespace-nowrap shrink-0"
              >
                <FolderOpen className="h-3.5 w-3.5" />
                <span className="hidden xl:inline">所在文件夹</span>
              </button>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="truncate text-sm font-semibold text-white">{item.title}</h2>
                {isManualStitchedCurrent ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded bg-amber-500/20 border border-amber-400/40 px-1.5 py-0.5 text-[10px] font-medium text-amber-200">
                    <Link2 className="h-2.5 w-2.5" />
                    手动拼页
                  </span>
                ) : isAutoStitchedCurrent ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded bg-[#5B46F6]/30 border border-[#6E5BFF]/50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-200">
                    <Sparkles className="h-2.5 w-2.5" />
                    自动拼页
                  </span>
                ) : null}
                {(item.isCompleted || atEnd) && (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-medium text-emerald-300">
                    <CheckCircle2 className="h-3 w-3" />
                    已看完
                  </span>
                )}
              </div>
              <p className="truncate text-xs text-slate-400">
                {item.author} · <span className="font-mono-tabular">{pageCounterText}</span> ·{' '}
                {settings.readingMode === 'webtoon' ? '条漫滚动' : '滚轮可翻页'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Reading Mode Buttons */}
            <div className="hidden md:flex items-center rounded-lg border border-white/10 bg-[#14192A] p-0.5">
              <button
                type="button"
                onClick={() => onUpdateSettings({ ...settings, readingMode: 'single' })}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                  settings.readingMode === 'single' ? 'bg-[#5B46F6] text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                <Square className="h-3.5 w-3.5" />
                单页
              </button>
              <button
                type="button"
                onClick={() => onUpdateSettings({ ...settings, readingMode: 'double' })}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                  settings.readingMode === 'double' ? 'bg-[#5B46F6] text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                <Columns2 className="h-3.5 w-3.5" />
                双页
              </button>
              <button
                type="button"
                onClick={() => onUpdateSettings({ ...settings, readingMode: 'webtoon' })}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                  settings.readingMode === 'webtoon' ? 'bg-[#5B46F6] text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                <Rows3 className="h-3.5 w-3.5" />
                条漫
              </button>
            </div>

            {/* Webtoon Custom Width Slider OR Direction Toggle + Auto-Stitch / Double Gap */}
            {settings.readingMode === 'webtoon' ? (
              <div className="hidden lg:flex items-center gap-2 rounded-lg border border-white/10 bg-[#14192A] px-2.5 py-1">
                <span className="text-[11px] text-slate-400 whitespace-nowrap">页面宽度</span>
                <input
                  type="range"
                  min={380}
                  max={1600}
                  step={20}
                  value={settings.webtoonWidth}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      webtoonWidth: Number(e.target.value),
                      zoom: 100,
                    })
                  }
                  className="h-1.5 w-24 cursor-pointer accent-[#5B46F6]"
                  title="自定义条漫页面宽度"
                />
                <span className="w-12 text-right font-mono-tabular text-[11px] font-medium text-slate-200">
                  {settings.webtoonWidth}px
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({
                      ...settings,
                      direction: settings.direction === 'rtl' ? 'ltr' : 'rtl',
                    })
                  }
                  className="inline-flex items-center rounded-lg border border-white/10 bg-[#14192A] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-[#1D243B] whitespace-nowrap"
                  title="切换翻页方向与进度条递增方向"
                >
                  {isRtl ? '右翻 ←' : '左翻 →'}
                </button>

                {settings.readingMode === 'single' && (
                  <div className="hidden lg:flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSettings({
                          ...settings,
                          autoStitchSpread: !settings.autoStitchSpread,
                        })
                      }
                      title="单页模式下自动识别相邻跨页并无缝拼接显示（兼容低画质与裁切缺边）"
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                        settings.autoStitchSpread
                          ? 'border-[#5B46F6] bg-[#5B46F6]/25 text-indigo-200'
                          : 'border-white/10 bg-[#14192A] text-slate-300 hover:bg-[#1D243B]'
                      }`}
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      自动拼页
                    </button>
                    <button
                      type="button"
                      onClick={toggleManualStitch}
                      disabled={!isCurrentStitched && currentPage + 1 >= pages.length}
                      title={
                        isCurrentStitched
                          ? '拆开当前拼接的跨页为单页 (快捷键 S)'
                          : '手动将当前页与下一页拼合为跨页 (快捷键 S)'
                      }
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap disabled:opacity-35 ${
                        isCurrentStitched
                          ? 'border-amber-400/50 bg-amber-500/20 text-amber-200 hover:bg-amber-500/30'
                          : 'border-white/10 bg-[#14192A] text-slate-300 hover:bg-[#1D243B]'
                      }`}
                    >
                      {isCurrentStitched ? (
                        <>
                          <Unlink2 className="h-3.5 w-3.5" />
                          拆开拼页
                        </>
                      ) : (
                        <>
                          <Link2 className="h-3.5 w-3.5" />
                          拼合下页
                        </>
                      )}
                    </button>
                  </div>
                )}

                {settings.readingMode === 'double' && (
                  <div className="hidden lg:flex items-center gap-2 rounded-lg border border-white/10 bg-[#14192A] px-2.5 py-1">
                    <span className="text-[11px] text-slate-400 whitespace-nowrap">双页缝隙</span>
                    <input
                      type="range"
                      min={0}
                      max={48}
                      step={2}
                      value={settings.doublePageGap}
                      onChange={(e) =>
                        onUpdateSettings({
                          ...settings,
                          doublePageGap: Number(e.target.value),
                        })
                      }
                      className="h-1.5 w-20 cursor-pointer accent-[#5B46F6]"
                      title="自定义双页模式下两页之间的缝隙（最小为 0）"
                    />
                    <span className="w-9 text-right font-mono-tabular text-[11px] font-medium text-slate-200">
                      {settings.doublePageGap}px
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Zoom Controls + Dynamic Fit Screen ("适应画面") */}
            <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#14192A] px-1.5 py-1">
              <button
                type="button"
                onClick={() => onUpdateSettings({ ...settings, zoom: Math.max(40, settings.zoom - 15) })}
                className="rounded p-1 text-slate-300 hover:bg-white/10 hover:text-white"
                title="缩小"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <span className="w-10 text-center font-mono-tabular text-xs text-slate-200">{settings.zoom}%</span>
              <button
                type="button"
                onClick={() => onUpdateSettings({ ...settings, zoom: Math.min(250, settings.zoom + 15) })}
                className="rounded p-1 text-slate-300 hover:bg-white/10 hover:text-white"
                title="放大"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
              <span className="mx-0.5 h-3.5 w-px bg-white/15" />
              <button
                type="button"
                onClick={handleFitScreen}
                title="随当前实际显示窗口动态适应画面"
                className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                  settings.fitMode === 'contain' && settings.zoom === 100
                    ? 'bg-[#5B46F6] text-white'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Scan className="h-3 w-3" />
                适应画面
              </button>
            </div>

            {/* Rotate & Mirror Quick Controls */}
            <div className="hidden xl:flex items-center gap-0.5 rounded-lg border border-white/10 bg-[#14192A] px-1 py-1">
              <button
                type="button"
                onClick={rotateClockwise}
                title={`顺时针旋转 90° (快捷键 R，当前 ${rotation}°)`}
                className={`inline-flex items-center gap-1 rounded px-1.5 py-1 text-[11px] font-medium ${
                  rotation !== 0
                    ? 'bg-[#5B46F6]/30 text-indigo-200'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <RotateCw className="h-3.5 w-3.5" />
                {rotation !== 0 && <span className="font-mono-tabular">{rotation}°</span>}
              </button>
              <button
                type="button"
                onClick={() => setFlipH((v) => !v)}
                title="水平镜像翻转 (快捷键 M)"
                className={`rounded p-1 ${
                  flipH ? 'bg-[#5B46F6]/30 text-indigo-200' : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <FlipHorizontal2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setFlipV((v) => !v)}
                title="垂直镜像翻转"
                className={`rounded p-1 ${
                  flipV ? 'bg-[#5B46F6]/30 text-indigo-200' : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <FlipVertical2 className="h-3.5 w-3.5" />
              </button>
              {hasPageTransform && (
                <button
                  type="button"
                  onClick={resetTransform}
                  title="重置旋转与镜像"
                  className="rounded px-1.5 py-0.5 text-[10px] font-medium text-amber-300 hover:bg-white/10"
                >
                  重置
                </button>
              )}
            </div>

            {/* Bookmark & Notes Quick Controls */}
            <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#14192A] px-1 py-1">
              <button
                type="button"
                onClick={toggleCurrentBookmark}
                title={
                  currentBookmark
                    ? currentBookmark.note
                      ? '查看/编辑当前页书签与笔记 (快捷键 B)'
                      : '取消当前页书签 (快捷键 B)'
                    : '为当前页添加书签 (快捷键 B)'
                }
                className={`inline-flex items-center gap-1 rounded px-1.5 py-1 text-xs font-medium ${
                  currentBookmark
                    ? 'bg-amber-500/25 text-amber-300'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                {currentBookmark ? (
                  <BookmarkCheck className="h-3.5 w-3.5 fill-amber-400/30" />
                ) : (
                  <Bookmark className="h-3.5 w-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowBookmarkPanel((v) => !v);
                }}
                title="打开当前页笔记与书签列表 (快捷键 N)"
                className={`inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium whitespace-nowrap ${
                  showBookmarkPanel
                    ? 'bg-[#5B46F6] text-white'
                    : 'text-slate-200 hover:bg-white/10 hover:text-white'
                }`}
              >
                <NotebookPen className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">笔记</span>
                {sortedBookmarks.length > 0 && (
                  <span className="rounded bg-amber-500/25 px-1 font-mono-tabular text-[10px] text-amber-200">
                    {sortedBookmarks.length}
                  </span>
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowThumbs((v) => !v)}
              className={`hidden sm:inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap ${
                showThumbs
                  ? 'border-[#5B46F6] bg-[#5B46F6]/25 text-indigo-200'
                  : 'border-white/10 bg-[#14192A] text-slate-200 hover:bg-[#1D243B]'
              }`}
            >
              <GalleryThumbnails className="h-3.5 w-3.5" />
              页面目录
            </button>

            {/* Single-click cycle reader background (暗夜黑 -> 暖纸白 -> 柔雾灰) */}
            <button
              type="button"
              onClick={() =>
                onUpdateSettings({
                  ...settings,
                  bgColor: getNextThemeId(settings.bgColor),
                })
              }
              title={`当前背景：${activeBgMeta.name}（点击切换）`}
              className="rounded-lg border border-white/10 bg-[#14192A] p-1.5 text-slate-200 hover:bg-[#1D243B]"
            >
              {settings.bgColor === 'dark' ? (
                <Moon className="h-4 w-4" />
              ) : settings.bgColor === 'paper' ? (
                <Sun className="h-4 w-4 text-amber-300" />
              ) : (
                <Cloud className="h-4 w-4 text-slate-300" />
              )}
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setShowSettingsMenu((v) => !v)}
                className="rounded-lg border border-white/10 bg-[#14192A] p-1.5 text-slate-200 hover:bg-[#1D243B]"
                title="阅读器设置"
              >
                <Settings2 className="h-4 w-4" />
              </button>

              {showSettingsMenu && (
                <div className="absolute right-0 top-11 z-40 w-72 rounded-xl border border-[#28314A] bg-[#121624] p-4 shadow-2xl space-y-3.5">
                  <div>
                    <span className="block text-xs font-medium text-slate-400">阅读模式</span>
                    <div className="mt-1.5 grid grid-cols-3 gap-1">
                      {(['single', 'double', 'webtoon'] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => onUpdateSettings({ ...settings, readingMode: m })}
                          className={`rounded py-1 text-xs font-medium ${
                            settings.readingMode === m ? 'bg-[#5B46F6] text-white' : 'bg-[#1B2235] text-slate-300'
                          }`}
                        >
                          {m === 'single' ? '单页' : m === 'double' ? '双页' : '条漫'}
                        </button>
                      ))}
                    </div>
                  </div>

                  {settings.readingMode === 'webtoon' ? (
                    <div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-400">条漫页面宽度</span>
                        <span className="font-mono-tabular text-indigo-300">{settings.webtoonWidth}px</span>
                      </div>
                      <input
                        type="range"
                        min={380}
                        max={1600}
                        step={20}
                        value={settings.webtoonWidth}
                        onChange={(e) =>
                          onUpdateSettings({
                            ...settings,
                            webtoonWidth: Number(e.target.value),
                            zoom: 100,
                          })
                        }
                        className="mt-2 h-1.5 w-full cursor-pointer accent-[#5B46F6]"
                      />
                      <div className="mt-2 grid grid-cols-4 gap-1">
                        {[
                          [640, '窄屏'],
                          [860, '标准'],
                          [1120, '宽屏'],
                          [Math.min(1600, Math.max(420, Math.round(viewportSize.width - 32))), '铺满'],
                        ].map(([w, label]) => (
                          <button
                            key={String(label)}
                            type="button"
                            onClick={() =>
                              onUpdateSettings({ ...settings, webtoonWidth: Number(w), zoom: 100 })
                            }
                            className="rounded bg-[#1B2235] py-1 text-[11px] text-slate-300 hover:bg-[#27304A]"
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div>
                      <span className="block text-xs font-medium text-slate-400">页面适配方式</span>
                      <div className="mt-1.5 grid grid-cols-2 gap-1">
                        {(
                          [
                            ['contain', '适应画面'],
                            ['height', '适应高度'],
                            ['width', '适应宽度'],
                            ['original', '原始尺寸'],
                          ] as const
                        ).map(([f, label]) => (
                          <button
                            key={f}
                            type="button"
                            onClick={() => onUpdateSettings({ ...settings, fitMode: f })}
                            className={`rounded py-1 text-xs font-medium ${
                              settings.fitMode === f ? 'bg-[#5B46F6] text-white' : 'bg-[#1B2235] text-slate-300'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div>
                    <span className="block text-xs font-medium text-slate-400">阅读画布背景</span>
                    <div className="mt-1.5 grid grid-cols-3 gap-1">
                      {(
                        [
                          ['dark', '暗夜黑'],
                          ['paper', '暖纸白'],
                          ['mist', '柔雾灰'],
                        ] as const
                      ).map(([bg, label]) => (
                        <button
                          key={bg}
                          type="button"
                          onClick={() => onUpdateSettings({ ...settings, bgColor: bg })}
                          className={`rounded py-1 text-xs font-medium ${
                            settings.bgColor === bg ? 'bg-[#5B46F6] text-white' : 'bg-[#1B2235] text-slate-300'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-slate-400">画面旋转与镜像</span>
                      {hasPageTransform && (
                        <button
                          type="button"
                          onClick={resetTransform}
                          className="text-[11px] text-amber-300 hover:underline"
                        >
                          重置变换
                        </button>
                      )}
                    </div>
                    <div className="mt-1.5 grid grid-cols-4 gap-1">
                      <button
                        type="button"
                        onClick={rotateCounterClockwise}
                        title="逆时针旋转 90° (Shift+R)"
                        className="inline-flex items-center justify-center gap-1 rounded bg-[#1B2235] py-1.5 text-[11px] text-slate-300 hover:bg-[#27304A]"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        -90°
                      </button>
                      <button
                        type="button"
                        onClick={rotateClockwise}
                        title="顺时针旋转 90° (R)"
                        className={`inline-flex items-center justify-center gap-1 rounded py-1.5 text-[11px] ${
                          rotation !== 0 ? 'bg-[#5B46F6] text-white' : 'bg-[#1B2235] text-slate-300 hover:bg-[#27304A]'
                        }`}
                      >
                        <RotateCw className="h-3.5 w-3.5" />
                        {rotation === 0 ? '+90°' : `${rotation}°`}
                      </button>
                      <button
                        type="button"
                        onClick={() => setFlipH((v) => !v)}
                        title="水平镜像 (M)"
                        className={`inline-flex items-center justify-center gap-1 rounded py-1.5 text-[11px] ${
                          flipH ? 'bg-[#5B46F6] text-white' : 'bg-[#1B2235] text-slate-300 hover:bg-[#27304A]'
                        }`}
                      >
                        <FlipHorizontal2 className="h-3.5 w-3.5" />
                        水平
                      </button>
                      <button
                        type="button"
                        onClick={() => setFlipV((v) => !v)}
                        title="垂直镜像"
                        className={`inline-flex items-center justify-center gap-1 rounded py-1.5 text-[11px] ${
                          flipV ? 'bg-[#5B46F6] text-white' : 'bg-[#1B2235] text-slate-300 hover:bg-[#27304A]'
                        }`}
                      >
                        <FlipVertical2 className="h-3.5 w-3.5" />
                        垂直
                      </button>
                    </div>
                  </div>

                  {settings.readingMode === 'single' && (
                    <div className="space-y-2 pt-2 border-t border-white/10">
                      <label className="flex items-center justify-between gap-2 text-xs text-slate-300 cursor-pointer">
                        <span>单页自动拼接跨页</span>
                        <input
                          type="checkbox"
                          checked={settings.autoStitchSpread}
                          onChange={(e) =>
                            onUpdateSettings({ ...settings, autoStitchSpread: e.target.checked })
                          }
                          className="accent-[#5B46F6]"
                        />
                      </label>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={toggleManualStitch}
                          disabled={!isCurrentStitched && currentPage + 1 >= pages.length}
                          className={`flex-1 inline-flex items-center justify-center gap-1 rounded py-1.5 text-[11px] font-medium disabled:opacity-35 ${
                            isCurrentStitched
                              ? 'bg-amber-500/20 text-amber-200 border border-amber-400/40'
                              : 'bg-[#1B2235] text-slate-200 hover:bg-[#27304A]'
                          }`}
                        >
                          {isCurrentStitched ? (
                            <>
                              <Unlink2 className="h-3.5 w-3.5" />
                              拆开当前页 (S)
                            </>
                          ) : (
                            <>
                              <Link2 className="h-3.5 w-3.5" />
                              手动拼合下页 (S)
                            </>
                          )}
                        </button>
                        {hasManualStitchOverrides && (
                          <button
                            type="button"
                            onClick={resetManualStitches}
                            title="清空本作所有手动拼页修正记录"
                            className="rounded bg-[#1B2235] px-2 py-1.5 text-[11px] text-slate-400 hover:bg-[#27304A] hover:text-white"
                          >
                            重置拼页
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {settings.readingMode === 'double' && (
                    <div className="space-y-2.5 pt-1 border-t border-white/10">
                      <div>
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-slate-400">双页缝隙</span>
                          <span className="font-mono-tabular text-indigo-300">{settings.doublePageGap}px</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={48}
                          step={2}
                          value={settings.doublePageGap}
                          onChange={(e) =>
                            onUpdateSettings({
                              ...settings,
                              doublePageGap: Number(e.target.value),
                            })
                          }
                          className="mt-1.5 h-1.5 w-full cursor-pointer accent-[#5B46F6]"
                        />
                        <div className="mt-1.5 grid grid-cols-4 gap-1">
                          {[0, 6, 12, 24].map((g) => (
                            <button
                              key={g}
                              type="button"
                              onClick={() => onUpdateSettings({ ...settings, doublePageGap: g })}
                              className={`rounded py-1 font-mono-tabular text-[11px] ${
                                settings.doublePageGap === g
                                  ? 'bg-[#5B46F6] text-white'
                                  : 'bg-[#1B2235] text-slate-300 hover:bg-[#27304A]'
                              }`}
                            >
                              {g === 0 ? '0px无缝' : `${g}px`}
                            </button>
                          ))}
                        </div>
                      </div>

                      <label className="flex items-center justify-between text-xs text-slate-300">
                        <span>封面单独成页</span>
                        <input
                          type="checkbox"
                          checked={settings.coverOffset}
                          onChange={(e) => onUpdateSettings({ ...settings, coverOffset: e.target.checked })}
                          className="accent-[#5B46F6]"
                        />
                      </label>
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
                    <span className="text-[11px] text-slate-400">本作设置已独立记住</span>
                    {onSaveAsDefaultSettings && (
                      <button
                        type="button"
                        onClick={() => onSaveAsDefaultSettings(settings)}
                        className="rounded-md bg-[#1B2235] px-2 py-1 text-[11px] font-medium text-indigo-300 hover:bg-[#5B46F6] hover:text-white"
                      >
                        设为全局默认
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={toggleFullscreen}
              className="rounded-lg border border-white/10 bg-[#14192A] p-1.5 text-slate-200 hover:bg-[#1D243B]"
              title="全屏阅读 (F)"
            >
              {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </button>
          </div>
        </header>
      )}

      {/* Main Reader Viewport */}
      <div
        ref={viewportRef}
        onWheel={handleViewportWheel}
        className={`relative flex-1 ${
          settings.readingMode !== 'webtoon' && settings.fitMode === 'contain' && settings.zoom <= 100
            ? 'overflow-hidden'
            : 'overflow-auto'
        }`}
      >
        {loadingList ? (
          <div className="flex h-full items-center justify-center text-sm text-slate-400">
            正在解析漫画页面队列...
          </div>
        ) : pages.length === 0 ? (
          <div className="flex h-full items-center justify-center text-sm text-slate-400">
            未检测到可读取的图像页面（如果是浏览器刷新后残留记录，请重新拖放或导入文件夹/压缩包）
          </div>
        ) : settings.readingMode === 'webtoon' ? (
          <div
            className="mx-auto flex flex-col items-center gap-0 p-0"
            style={{ width: `${webtoonDisplayWidth}px`, maxWidth: '100%' }}
            onClick={() => setShowHud((v) => !v)}
          >
            {pages.map((p) => {
              const url = resolvedUrls[p.index];
              const dims = pageDims[p.index];
              const rotatedSlotH =
                isRotated90or270 && dims
                  ? Math.max(40, Math.round(webtoonDisplayWidth * (dims.width / dims.height)))
                  : null;
              return (
                <div
                  key={p.index}
                  ref={(el) => {
                    webtoonRefs.current[p.index] = el;
                  }}
                  className="flex w-full justify-center m-0 p-0"
                >
                  {url ? (
                    rotatedSlotH !== null ? (
                      <div
                        style={{ width: `${webtoonDisplayWidth}px`, height: `${rotatedSlotH}px` }}
                        className="flex items-center justify-center overflow-hidden m-0 p-0"
                      >
                        <img
                          src={url}
                          alt={p.name}
                          referrerPolicy="no-referrer"
                          decoding="sync"
                          draggable={false}
                          onLoad={(e) => handleImageLoad(p.index, e)}
                          style={{
                            width: `${rotatedSlotH}px`,
                            height: `${webtoonDisplayWidth}px`,
                            maxWidth: 'none',
                            maxHeight: 'none',
                            transform: pageTransformCss,
                          }}
                          className="block shrink-0 m-0 p-0 select-none"
                        />
                      </div>
                    ) : (
                      <img
                        src={url}
                        alt={p.name}
                        referrerPolicy="no-referrer"
                        decoding="sync"
                        draggable={false}
                        onLoad={(e) => handleImageLoad(p.index, e)}
                        style={pageTransformCss ? { transform: pageTransformCss } : undefined}
                        className="block w-full h-auto m-0 p-0 select-none"
                      />
                    )
                  ) : (
                    <div
                      style={
                        dims
                          ? {
                              aspectRatio: isRotated90or270
                                ? `${dims.height} / ${dims.width}`
                                : `${dims.width} / ${dims.height}`,
                            }
                          : undefined
                      }
                      className={`flex w-full items-center justify-center border-y border-white/10 bg-white/5 text-xs text-slate-400 ${
                        dims ? '' : 'h-96'
                      }`}
                    >
                      正在加载第 {p.index + 1} 页...
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="relative flex min-h-full min-w-full w-fit items-center justify-center p-0">
            {/* Subtle non-blocking decoding pill when jumping to an uncached page */}
            {!isTargetSpreadReady && activeSpread.length > 0 && (
              <div className="pointer-events-none fixed left-1/2 top-16 z-20 -translate-x-1/2 rounded-full border border-white/15 bg-black/75 px-3 py-1 text-[11px] font-medium text-slate-200 backdrop-blur-md shadow-lg">
                正在解码第 {currentPage + 1} 页...
              </div>
            )}

            {/* Click Left Zone */}
            <button
              type="button"
              aria-label={isRtl ? '下一页' : '上一页'}
              onClick={() => (isRtl ? goNext() : goPrev())}
              className="reader-nav-zone fixed inset-y-16 left-0 z-10 w-1/4 cursor-pointer opacity-0 hover:opacity-100 flex items-center justify-start pl-4 transition-opacity pointer-events-auto"
            >
              <span className="rounded-full bg-black/60 p-2.5 text-white backdrop-blur-sm">
                <ChevronLeft className="h-6 w-6" />
              </span>
            </button>

            {/* Center Manga Spread / Page — kept-alive GPU-warmed pool for zero-flicker page flips */}
            {(() => {
              const spreadKey = activeSpread.length === 2 ? `${activeSpread[0]}-${activeSpread[1]}` : '';
              let rawSpreadW = 0;
              let rawSpreadH = 0;
              let allSpreadDimsKnown = activeSpread.length > 0;

              for (let i = 0; i < activeSpread.length; i++) {
                const d = getDynamicPageDims(activeSpread[i]);
                if (!d) {
                  allSpreadDimsKnown = false;
                  break;
                }
                rawSpreadW += d.width;
                if (d.height > rawSpreadH) rawSpreadH = d.height;
              }
              if (allSpreadDimsKnown && activeSpread.length > 1) {
                rawSpreadW += activeDoubleGap * (activeSpread.length - 1);
              }

              const stageBoxStyle: React.CSSProperties | undefined =
                hasPageTransform && allSpreadDimsKnown
                  ? {
                      width: `${isRotated90or270 ? rawSpreadH : rawSpreadW}px`,
                      height: `${isRotated90or270 ? rawSpreadW : rawSpreadH}px`,
                    }
                  : undefined;

              return (
                <>
                  <div
                    onClick={() => setShowHud((v) => !v)}
                    style={stageBoxStyle}
                    className="z-0 flex items-center justify-center shrink-0"
                  >
                    <div
                      className="flex items-center justify-center shrink-0"
                      style={{
                        gap: `${activeDoubleGap}px`,
                        ...(pageTransformCss
                          ? { transform: pageTransformCss, transformOrigin: 'center center' }
                          : {}),
                      }}
                    >
                      {activeSpread.length === 0 ? (
                        <div className="flex h-[70vh] w-[50vh] items-center justify-center rounded-lg border border-white/10 bg-white/5 text-xs text-slate-400">
                          正在解码第 {currentPage + 1} 页...
                        </div>
                      ) : (
                        activeSpread.map((idx, posInSpread) => {
                          const url = resolvedUrls[idx];
                          if (!url) return null;
                          const brightnessRatio =
                            posInSpread === 1 && spreadKey && spreadBrightnessMap[spreadKey]
                              ? spreadBrightnessMap[spreadKey]
                              : 1;
                          const dynStyle = getDynamicPageStyle(idx);

                          return (
                            <img
                              key={idx}
                              src={url}
                              alt={`Page ${idx + 1}`}
                              referrerPolicy="no-referrer"
                              decoding="sync"
                              draggable={false}
                              onLoad={(e) => handleImageLoad(idx, e)}
                              style={{
                                ...dynStyle,
                                ...(brightnessRatio !== 1 ? { filter: `brightness(${brightnessRatio})` } : {}),
                              }}
                              className={`block shrink-0 select-none ${spreadIndices.length > 1 ? '' : 'shadow-2xl'}`}
                            />
                          );
                        })
                      )}
                    </div>
                  </div>

                  {/* Offscreen GPU-warmed pool for adjacent pre-decoded pages */}
                  {renderPoolIndices
                    .filter((idx) => !activeSpread.includes(idx))
                    .map((idx) => {
                      const url = resolvedUrls[idx];
                      if (!url) return null;
                      return (
                        <img
                          key={`pool-${idx}`}
                          src={url}
                          alt=""
                          aria-hidden
                          referrerPolicy="no-referrer"
                          decoding="sync"
                          draggable={false}
                          onLoad={(e) => handleImageLoad(idx, e)}
                          style={{
                            ...getDynamicPageStyle(idx),
                            position: 'fixed',
                            left: 0,
                            top: 0,
                            opacity: 0,
                            pointerEvents: 'none',
                            zIndex: -1,
                          }}
                          className="block shrink-0 select-none"
                        />
                      );
                    })}
                </>
              );
            })()}

            {/* Click Right Zone */}
            <button
              type="button"
              aria-label={isRtl ? '上一页' : '下一页'}
              onClick={() => (isRtl ? goPrev() : goNext())}
              className="reader-nav-zone fixed inset-y-16 right-0 z-10 w-1/4 cursor-pointer opacity-0 hover:opacity-100 flex items-center justify-end pr-4 transition-opacity pointer-events-auto"
            >
              <span className="rounded-full bg-black/60 p-2.5 text-white backdrop-blur-sm">
                <ChevronRight className="h-6 w-6" />
              </span>
            </button>
          </div>
        )}
      </div>

      {/* Bookmarks & Page Notes Side Drawer */}
      {showBookmarkPanel && (
        <aside
          onClick={(e) => e.stopPropagation()}
          className="fixed right-3 top-16 bottom-16 z-40 flex w-80 sm:w-96 flex-col overflow-hidden rounded-xl border border-[#28314A] bg-[#101422]/95 backdrop-blur-xl shadow-2xl"
        >
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
            <div className="flex items-center gap-2">
              <NotebookPen className="h-4 w-4 text-amber-300" />
              <span className="text-sm font-semibold text-white">书签与页内笔记</span>
              <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono-tabular text-[11px] text-slate-300">
                {sortedBookmarks.length}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowBookmarkPanel(false)}
              className="rounded-md p-1 text-slate-400 hover:bg-white/10 hover:text-white"
              title="关闭 (Esc)"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Current Page Editor */}
          <div className="border-b border-white/10 bg-[#151A2B]/80 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-mono-tabular text-xs font-semibold text-indigo-200">
                当前页：P{currentPage + 1}
              </span>
              <button
                type="button"
                onClick={() => {
                  if (currentBookmark) {
                    removeBookmarkAt(currentPage);
                  } else {
                    toggleCurrentBookmark();
                  }
                }}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium ${
                  currentBookmark
                    ? 'bg-amber-500/20 text-amber-200 border border-amber-400/40'
                    : 'bg-[#1F263D] text-slate-200 hover:bg-[#2A3352]'
                }`}
              >
                {currentBookmark ? (
                  <>
                    <BookmarkCheck className="h-3.5 w-3.5" />
                    已加书签
                  </>
                ) : (
                  <>
                    <Bookmark className="h-3.5 w-3.5" />
                    添加书签 (B)
                  </>
                )}
              </button>
            </div>

            <textarea
              ref={noteInputRef}
              rows={3}
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                  e.preventDefault();
                  saveCurrentNote();
                }
              }}
              placeholder={`为第 ${currentPage + 1} 页添加笔记、台词摘录或吐槽… (Ctrl+Enter 保存)`}
              className="w-full resize-none rounded-lg border border-white/10 bg-[#0B0E18] px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-[#5B46F6] focus:outline-none"
            />

            <div className="flex items-center justify-between gap-2">
              {currentBookmark ? (
                <button
                  type="button"
                  onClick={() => removeBookmarkAt(currentPage)}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] text-rose-300 hover:bg-rose-500/15"
                >
                  <Trash2 className="h-3 w-3" />
                  删除本页书签
                </button>
              ) : (
                <span className="text-[11px] text-slate-500">保存笔记将自动标记此页</span>
              )}
              <button
                type="button"
                onClick={saveCurrentNote}
                disabled={!noteDraft.trim() && !currentBookmark}
                className="inline-flex items-center gap-1 rounded-md bg-[#5B46F6] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#6D59FF] disabled:opacity-40"
              >
                {noteSavedFlash ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    已保存
                  </>
                ) : (
                  '保存笔记'
                )}
              </button>
            </div>
          </div>

          {/* All Bookmarks & Notes List */}
          <div className="flex-1 overflow-y-auto p-3 space-y-2">
            {sortedBookmarks.length === 0 ? (
              <div className="flex h-36 flex-col items-center justify-center text-center text-xs text-slate-500 space-y-1">
                <Bookmark className="h-6 w-6 text-slate-600" />
                <p>暂无书签或笔记</p>
                <p className="text-[11px]">按 B 快速标记当前页，或按 N 记录笔记</p>
              </div>
            ) : (
              sortedBookmarks.map((bm) => {
                const isActive = bm.pageIndex === currentPage;
                return (
                  <div
                    key={bm.pageIndex}
                    onClick={() => goToPage(bm.pageIndex)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        goToPage(bm.pageIndex);
                      }
                    }}
                    className={`group rounded-lg border p-2.5 cursor-pointer transition-colors ${
                      isActive
                        ? 'border-[#5B46F6] bg-[#5B46F6]/15'
                        : 'border-white/10 bg-[#151A2A]/70 hover:border-white/25 hover:bg-[#1B2236]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <BookmarkCheck className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                        <span className="font-mono-tabular text-xs font-semibold text-white">
                          P{bm.pageIndex + 1}
                        </span>
                        {isActive && (
                          <span className="rounded bg-[#5B46F6]/30 px-1.5 py-0.5 text-[10px] text-indigo-200">
                            当前页
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeBookmarkAt(bm.pageIndex);
                        }}
                        title="删除"
                        className="rounded p-1 text-slate-500 opacity-70 hover:bg-rose-500/20 hover:text-rose-300 group-hover:opacity-100"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                    {bm.note && bm.note.trim().length > 0 ? (
                      <p className="mt-1.5 whitespace-pre-wrap break-words text-xs leading-relaxed text-slate-300">
                        {bm.note}
                      </p>
                    ) : (
                      <p className="mt-1 text-[11px] italic text-slate-500">仅书签标记（点击跳转）</p>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </aside>
      )}

      {/* Optional Page Directory Strip */}
      {showHud && showThumbs && pages.length > 0 && (
        <div className="z-30 border-t border-white/10 bg-[#0B0E18]/95 px-4 py-2.5">
          <div className={`flex gap-2 overflow-x-auto pb-1 ${barIsRtl ? 'flex-row-reverse' : ''}`}>
            {pages.map((p) => {
              const active = p.index === currentPage;
              const hasBm = Boolean(effectiveBookmarks[p.index]);
              return (
                <button
                  key={p.index}
                  type="button"
                  onClick={() => goToPage(p.index)}
                  className={`relative shrink-0 rounded-md border px-2.5 py-1.5 font-mono-tabular text-xs transition-colors ${
                    active
                      ? 'border-[#5B46F6] bg-[#5B46F6] text-white'
                      : hasBm
                      ? 'border-amber-400/50 bg-amber-500/15 text-amber-200 hover:border-amber-300'
                      : 'border-white/10 bg-[#151A2A] text-slate-300 hover:border-white/30'
                  }`}
                >
                  P{p.index + 1}
                  {hasBm && (
                    <span className="ml-1 inline-block h-1.5 w-1.5 rounded-full bg-amber-300 align-middle" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Bottom Scrubber Bar (Webtoon mode is always Left-to-Right; Single/Double follows reading direction) */}
      {showHud && (
        <footer className="z-30 flex items-center gap-3 border-t border-white/10 bg-[#0B0E18]/92 backdrop-blur-md px-4 py-2.5">
          {barIsRtl ? (
            <button
              type="button"
              onClick={goNext}
              disabled={atEnd}
              className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-xs text-slate-200 hover:bg-white/10 disabled:opacity-35 whitespace-nowrap"
            >
              ← 下一页
            </button>
          ) : (
            <button
              type="button"
              onClick={goPrev}
              disabled={currentPage <= 0}
              className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-xs text-slate-200 hover:bg-white/10 disabled:opacity-35 whitespace-nowrap"
            >
              ← 上一页
            </button>
          )}

          <span className="font-mono-tabular text-[11px] text-slate-400 whitespace-nowrap">
            {barIsRtl ? `终点 P${totalCount}` : 'P1'}
          </span>

          {/* Custom Visual Scrubbing Track */}
          <div
            ref={progressTrackRef}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              handleScrubPointer(e.clientX);
            }}
            onPointerMove={(e) => {
              if (e.buttons === 1) handleScrubPointer(e.clientX);
            }}
            className="relative flex h-6 flex-1 cursor-pointer items-center"
            title={
              settings.readingMode === 'webtoon'
                ? '条漫阅读进度条（从左向右递增）'
                : barIsRtl
                ? '右翻递增进度条（从右向左推进）'
                : '左翻递增进度条（从左向右推进）'
            }
          >
            <div className="relative h-2 w-full overflow-hidden rounded-full bg-white/15">
              <div
                className={`absolute inset-y-0 rounded-full bg-[#6C56FF] transition-all duration-100 ${
                  barIsRtl ? 'right-0' : 'left-0'
                }`}
                style={{ width: `${Math.max(2, progressPct)}%` }}
              />
            </div>
            {/* Bookmark tick markers on progress bar */}
            {totalCount > 1 &&
              sortedBookmarks.map((bm) => {
                const bmPct = Math.min(100, Math.max(0, (bm.pageIndex / (totalCount - 1)) * 100));
                return (
                  <span
                    key={`bm-dot-${bm.pageIndex}`}
                    title={`书签 P${bm.pageIndex + 1}${bm.note ? `: ${bm.note}` : ''}`}
                    className="pointer-events-none absolute top-1/2 h-2.5 w-1 -translate-y-1/2 rounded-full bg-amber-300/90"
                    style={
                      barIsRtl
                        ? { right: `calc(${bmPct}% - 2px)` }
                        : { left: `calc(${bmPct}% - 2px)` }
                    }
                  />
                );
              })}
            <div
              className="pointer-events-none absolute top-1/2 h-4 w-4 -translate-y-1/2 rounded-full border-2 border-white bg-[#6C56FF] shadow"
              style={
                barIsRtl
                  ? { right: `calc(${progressPct}% - 8px)` }
                  : { left: `calc(${progressPct}% - 8px)` }
              }
            />
          </div>

          <span className="font-mono-tabular text-[11px] text-slate-400 whitespace-nowrap">
            {barIsRtl ? '起点 P1' : `P${totalCount}`}
          </span>

          <span className="font-mono-tabular text-xs font-semibold text-slate-200 whitespace-nowrap">
            {pageCounterText}
          </span>

          {barIsRtl ? (
            <button
              type="button"
              onClick={goPrev}
              disabled={currentPage <= 0}
              className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-xs text-slate-200 hover:bg-white/10 disabled:opacity-35 whitespace-nowrap"
            >
              上一页 →
            </button>
          ) : (
            <button
              type="button"
              onClick={goNext}
              disabled={atEnd}
              className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-xs text-slate-200 hover:bg-white/10 disabled:opacity-35 whitespace-nowrap"
            >
              下一页 →
            </button>
          )}
        </footer>
      )}
    </div>
  );
};
