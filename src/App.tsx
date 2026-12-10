import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Ban,
  Check,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileArchive,
  Filter,
  Folder,
  FolderPlus,
  FolderTree,
  LayoutGrid,
  List,
  Moon,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Terminal,
  Trash2,
  Upload,
  User,
  X,
} from 'lucide-react';
import { ClearDataModal } from './components/ClearDataModal';
import { MangaCard } from './components/MangaCard';
import { CustomCoverUpdate, MangaEditModal } from './components/MangaEditModal';
import { MangaReader } from './components/MangaReader';
import { TagMatrixView } from './components/TagMatrixView';
import { TagPickerModal } from './components/TagPickerModal';
import { BUILTIN_PRESETS, buildDemoLibrary } from './data/demoLibrary';
import {
  AppBackgroundTheme,
  CompletionFilter,
  FilterLogic,
  FilterPreset,
  GalleryLibrary,
  MangaItem,
  MangaUserOverride,
  PageBookmark,
  PortableSettingsBundle,
  ReaderSettings,
  SortOption,
  TagFilterState,
  ViewMode,
} from './types/manga';
import {
  clearAllDataStore,
  ensureDataWorkspace,
  exportJsonAndCoversZip,
  loadCoverWebpUrl,
  loadPersistedLibraryState,
  persistCoverWebp,
  persistLibraryRecords,
  removePersistedCovers,
} from './utils/dataStore';
import {
  isTauriEnv,
  openMangaLocalFolder,
  pickTauriArchivesAndScan,
  pickTauriFolderAndScan,
  pickTauriFoldersAsCardsAndScan,
  rehydrateStoredRecords,
  scanBrowserFileList,
  scanBrowserFileListAsSingleCard,
  scanDirectoryHandle,
  scanDirectoryHandleAsSingleCard,
  scanDroppedItems,
  scanTauriPaths,
} from './utils/localScanner';
import {
  clearAllLocalStorageData,
  DEFAULT_LIBRARY,
  DEFAULT_LIBRARY_ID,
  getCurrentAddedOrderSeed,
  loadActiveLibraryId,
  loadAppTheme,
  loadCardWidth,
  loadCustomPresets,
  loadDeletedIds,
  loadGalleryPageSize,
  loadLibraries,
  loadOverrides,
  loadReaderSettings,
  loadShowDemo,
  normalizeGalleryPageSize,
  normalizeReaderSettings,
  saveActiveLibraryId,
  saveAllOverrides,
  saveAppTheme,
  saveCardWidth,
  saveCustomPresets,
  saveDeletedIds,
  saveGalleryPageSize,
  saveLibraries,
  saveOverride,
  saveReaderSettings,
  saveShowDemo,
  setAddedOrderSeed,
} from './utils/storage';
import { getNextThemeId, getThemeConfig } from './utils/themes';
import { sanitizeCoverFileName, sanitizeCustomCoverFileName } from './utils/webpCover';

type ActiveTab = 'gallery' | 'matrix';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('gallery');
  const [demoItems] = useState<MangaItem[]>(() => buildDemoLibrary());
  const [localItems, setLocalItems] = useState<MangaItem[]>([]);
  const [libraries, setLibraries] = useState<GalleryLibrary[]>(() => loadLibraries());
  const [activeLibraryId, setActiveLibraryId] = useState<string>(() => loadActiveLibraryId());
  const [showDemo, setShowDemo] = useState<boolean>(() => loadShowDemo());
  const [deletedIds, setDeletedIds] = useState<string[]>(() => loadDeletedIds());

  const [overrides, setOverrides] = useState<Record<string, MangaUserOverride>>(() => loadOverrides());
  const [customCoverUrls, setCustomCoverUrls] = useState<Record<string, string>>({});
  const [customPresets, setCustomPresets] = useState<FilterPreset[]>(() => loadCustomPresets());
  const [readerSettings, setReaderSettings] = useState<ReaderSettings>(() => loadReaderSettings());
  const [appThemeId, setAppThemeId] = useState<AppBackgroundTheme>(() => loadAppTheme());
  const [cardWidth, setCardWidth] = useState<number>(() => loadCardWidth());
  const [galleryPageSize, setGalleryPageSize] = useState<number>(() => loadGalleryPageSize());
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [jumpPageInput, setJumpPageInput] = useState<string>('');

  // New/Rename library inline UI state
  const [isCreatingLib, setIsCreatingLib] = useState(false);
  const [newLibName, setNewLibName] = useState('');
  const [renamingLibId, setRenamingLibId] = useState<string | null>(null);
  const [renameLibName, setRenameLibName] = useState('');

  // Filter & Sort states
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedAuthor, setSelectedAuthor] = useState<string>('ALL');
  const [completionFilter, setCompletionFilter] = useState<CompletionFilter>('all');
  const [logic, setLogic] = useState<FilterLogic>('AND');
  const [tagFilters, setTagFilters] = useState<Record<string, TagFilterState>>({});
  const [activePresetId, setActivePresetId] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<SortOption>('added_desc');
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [showSyntaxBar, setShowSyntaxBar] = useState(false);
  const [syntaxCopied, setSyntaxCopied] = useState(false);

  // Batch Selection & Modals
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [isTagPickerOpen, setIsTagPickerOpen] = useState(false);
  const [isClearModalOpen, setIsClearModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MangaItem | null>(null);
  const [readingItemId, setReadingItemId] = useState<string | null>(null);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [importProgress, setImportProgress] = useState<{
    done: number;
    total: number;
    name: string;
  } | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const folderAsCardInputRef = useRef<HTMLInputElement | null>(null);
  const archiveInputRef = useRef<HTMLInputElement | null>(null);
  const hasHydratedRef = useRef(false);

  const theme = useMemo(() => getThemeConfig(appThemeId), [appThemeId]);

  // Apply theme CSS variables globally on :root so modals and scrollbars follow seamlessly
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--app-canvas', theme.canvasBg);
    root.style.setProperty('--app-surface', theme.surfaceBg);
    root.style.setProperty('--app-elevated', theme.elevatedBg);
    root.style.setProperty('--app-input', theme.inputBg);
    root.style.setProperty('--app-border', theme.borderColor);
    root.style.setProperty('--app-divider', theme.dividerColor);
    root.style.setProperty('--app-text', theme.textPrimary);
    root.style.setProperty('--app-text-secondary', theme.textSecondary);
    root.style.setProperty('--app-text-muted', theme.textMuted);
    root.style.setProperty('--app-card', theme.cardBg);
    root.style.setProperty('--app-chip', theme.chipBg);
    root.style.setProperty('--app-chip-border', theme.chipBorder);
    root.classList.toggle('dark', !theme.isLight);
  }, [theme]);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
  }, []);

  useEffect(() => {
    if (!toastMsg) return;
    const timer = window.setTimeout(() => setToastMsg(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toastMsg]);

  const handleCycleTheme = useCallback(() => {
    setAppThemeId((prev) => {
      const next = getNextThemeId(prev);
      saveAppTheme(next);
      return next;
    });
  }, []);

  const mergeLocalItems = useCallback((incoming: MangaItem[]) => {
    if (incoming.length === 0) return;
    setLocalItems((prev) => {
      const map = new Map<string, MangaItem>();
      for (const item of prev) map.set(item.id, item);
      for (const item of incoming) map.set(item.id, item);
      return Array.from(map.values());
    });
    setDeletedIds((prev) => {
      const incomingSet = new Set(incoming.map((i) => i.id));
      const next = prev.filter((id) => !incomingSet.has(id));
      if (next.length !== prev.length) saveDeletedIds(next);
      return next;
    });
  }, []);

  // Load persisted data/manga_library.json, libraries, isolated settings & WebP covers on startup
  useEffect(() => {
    let cancelled = false;
    (async () => {
      await ensureDataWorkspace();
      const loaded = await loadPersistedLibraryState();
      if (cancelled) return;
      if (loaded.libraries && loaded.libraries.length > 0) {
        setLibraries(loaded.libraries);
        saveLibraries(loaded.libraries);
      }
      if (loaded.activeLibraryId) {
        setActiveLibraryId(loaded.activeLibraryId);
        saveActiveLibraryId(loaded.activeLibraryId);
      }
      if (loaded.settings) {
        const s = loaded.settings;
        if (typeof s.showDemo === 'boolean') setShowDemo(s.showDemo);
        if (Array.isArray(s.deletedIds)) setDeletedIds(s.deletedIds);
        if (s.overrides && typeof s.overrides === 'object') setOverrides(s.overrides);
        if (Array.isArray(s.customPresets)) setCustomPresets(s.customPresets);
        if (s.readerSettings) setReaderSettings(normalizeReaderSettings(s.readerSettings));
        if (s.appTheme === 'dark' || s.appTheme === 'paper' || s.appTheme === 'mist') {
          setAppThemeId(s.appTheme);
        }
        if (typeof s.cardWidth === 'number' && Number.isFinite(s.cardWidth)) {
          setCardWidth(Math.min(380, Math.max(170, s.cardWidth)));
        }
        if (typeof s.galleryPageSize === 'number') {
          setGalleryPageSize(normalizeGalleryPageSize(s.galleryPageSize));
        }
        if (typeof s.nextAddedOrder === 'number') {
          setAddedOrderSeed(s.nextAddedOrder);
        }
      }
      const effectiveOverrides =
        loaded.settings?.overrides && typeof loaded.settings.overrides === 'object'
          ? loaded.settings.overrides
          : loadOverrides();
      const customCoverNames = Array.from(
        new Set(
          Object.values(effectiveOverrides)
            .map((ov) => ov?.customCoverFileName)
            .filter((name): name is string => Boolean(name))
        )
      );
      if (customCoverNames.length > 0) {
        const entries = await Promise.all(
          customCoverNames.map(async (name) => [name, await loadCoverWebpUrl(name)] as const)
        );
        if (!cancelled) {
          const loadedMap: Record<string, string> = {};
          for (const [name, url] of entries) {
            if (url) loadedMap[name] = url;
          }
          if (Object.keys(loadedMap).length > 0) {
            setCustomCoverUrls((prev) => ({ ...loadedMap, ...prev }));
          }
        }
      }
      if (loaded.records.length > 0) {
        const maxOrder = loaded.records.reduce(
          (max, rec) => (typeof rec.addedOrder === 'number' && rec.addedOrder > max ? rec.addedOrder : max),
          1000
        );
        setAddedOrderSeed(maxOrder);
        const rehydrated = await rehydrateStoredRecords(loaded.records);
        if (!cancelled && rehydrated.length > 0) {
          setLocalItems(rehydrated);
        }
      }
      hasHydratedRef.current = true;
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Ensure activeLibraryId always points to an existing library
  useEffect(() => {
    if (!libraries.some((l) => l.id === activeLibraryId)) {
      const fallback = libraries[0]?.id || DEFAULT_LIBRARY_ID;
      setActiveLibraryId(fallback);
      saveActiveLibraryId(fallback);
    }
  }, [libraries, activeLibraryId]);

  // Register Tauri native drag-and-drop listener so Explorer drag-drop imports into active library
  const activeLibRef = useRef(activeLibraryId);
  activeLibRef.current = activeLibraryId;

  useEffect(() => {
    if (!isTauriEnv()) return;
    let unlisten: (() => void) | undefined;

    (async () => {
      try {
        const { getCurrentWebview } = await import('@tauri-apps/api/webview');
        unlisten = await getCurrentWebview().onDragDropEvent(async (event) => {
          const payload = event.payload;
          if (payload.type === 'enter' || payload.type === 'over') {
            setIsDraggingOver(true);
          } else if (payload.type === 'leave') {
            setIsDraggingOver(false);
          } else if (payload.type === 'drop') {
            setIsDraggingOver(false);
            const paths = payload.paths || [];
            if (paths.length === 0) return;
            setIsImporting(true);
            setImportProgress(null);
            try {
              const items = await scanTauriPaths(paths, activeLibRef.current, (done, total, name) => {
                setImportProgress({ done, total, name });
              });
              if (items.length > 0) {
                mergeLocalItems(items);
                showToast(`已拖放导入 ${items.length} 部漫画（封面已压缩至 WebP）`);
              } else {
                showToast('拖放内容中未检测到图片文件夹或 ZIP/CBZ 压缩包');
              }
            } catch (err) {
              console.error(err);
              showToast('解析拖放路径失败');
            } finally {
              setIsImporting(false);
              setImportProgress(null);
            }
          }
        });
      } catch (err) {
        console.error('Failed binding Tauri drag-drop listener:', err);
      }
    })();

    return () => {
      unlisten?.();
    };
  }, [mergeLocalItems, showToast]);

  // All items across ALL libraries with overrides applied
  const allLibrariesItems = useMemo(() => {
    const deletedSet = new Set(deletedIds);
    const base = showDemo ? [...localItems, ...demoItems] : [...localItems];
    return base
      .filter((item) => !deletedSet.has(item.id))
      .map((item) => {
        const ov = overrides[item.id];
        const libraryId = ov?.libraryId ?? item.libraryId ?? DEFAULT_LIBRARY_ID;
        if (!ov) return { ...item, libraryId };
        const pageCount = item.pageCount;
        const lastReadPage = ov.lastReadPage ?? item.lastReadPage;
        const isCompleted =
          ov.isCompleted ?? item.isCompleted ?? (pageCount > 0 && lastReadPage >= pageCount - 1);
        const customCoverName = ov.customCoverFileName;
        const customCoverUrl = customCoverName ? customCoverUrls[customCoverName] : undefined;
        return {
          ...item,
          libraryId,
          title: ov.title ?? item.title,
          author: ov.author ?? item.author,
          language: ov.language ?? item.language,
          rating: ov.rating ?? item.rating,
          likes: ov.likes ?? item.likes,
          tags: ov.tags ?? item.tags,
          lastReadPage,
          isCompleted,
          isFavorite: ov.isFavorite ?? item.isFavorite,
          defaultCoverUrl: item.coverUrl,
          coverUrl: customCoverUrl ?? item.coverUrl,
          coverFileName: customCoverName && customCoverUrl ? customCoverName : item.coverFileName,
          coverWebpBytes: customCoverName && customCoverUrl ? undefined : item.coverWebpBytes,
          hasCustomCover: Boolean(customCoverName && customCoverUrl),
        };
      });
  }, [localItems, demoItems, showDemo, deletedIds, overrides, customCoverUrls]);

  // Counts per library
  const libraryCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const lib of libraries) map.set(lib.id, 0);
    for (const item of allLibrariesItems) {
      map.set(item.libraryId, (map.get(item.libraryId) || 0) + 1);
    }
    return map;
  }, [libraries, allLibrariesItems]);

  // Items in currently selected gallery library
  const activeLibraryItems = useMemo(
    () => allLibrariesItems.filter((item) => item.libraryId === activeLibraryId),
    [allLibrariesItems, activeLibraryId]
  );

  const portableSettingsBundle = useMemo<PortableSettingsBundle>(
    () => ({
      showDemo,
      deletedIds,
      overrides,
      customPresets,
      readerSettings,
      appTheme: appThemeId,
      cardWidth,
      galleryPageSize,
      nextAddedOrder: getCurrentAddedOrderSeed(),
    }),
    [showDemo, deletedIds, overrides, customPresets, readerSettings, appThemeId, cardWidth, galleryPageSize]
  );

  // Persist JSON metadata, libraries & isolated settings whenever state changes
  useEffect(() => {
    if (!hasHydratedRef.current) return;
    const localWithOverrides = localItems.map((item) => {
      const ov = overrides[item.id];
      if (!ov) return item;
      return {
        ...item,
        libraryId: ov.libraryId ?? item.libraryId,
        title: ov.title ?? item.title,
        author: ov.author ?? item.author,
        language: ov.language ?? item.language,
        rating: ov.rating ?? item.rating,
        likes: ov.likes ?? item.likes,
        tags: ov.tags ?? item.tags,
        lastReadPage: ov.lastReadPage ?? item.lastReadPage,
        isCompleted: ov.isCompleted ?? item.isCompleted,
        isFavorite: ov.isFavorite ?? item.isFavorite,
      };
    });
    persistLibraryRecords(localWithOverrides, libraries, activeLibraryId, portableSettingsBundle);
  }, [localItems, overrides, libraries, activeLibraryId, portableSettingsBundle]);

  // Unique authors within active library
  const authorOptions = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of activeLibraryItems) {
      map.set(item.author, (map.get(item.author) || 0) + 1);
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [activeLibraryItems]);

  // Filtered & Sorted items in active library
  const filteredItems = useMemo(() => {
    const includeTags = Object.entries(tagFilters)
      .filter(([, s]) => s === 'include')
      .map(([t]) => t);
    const excludeTags = Object.entries(tagFilters)
      .filter(([, s]) => s === 'exclude')
      .map(([t]) => t);

    const q = searchQuery.trim().toLowerCase();

    const matched = activeLibraryItems.filter((item) => {
      if (selectedAuthor !== 'ALL' && item.author !== selectedAuthor) return false;

      if (completionFilter === 'completed' && !item.isCompleted) return false;
      if (completionFilter === 'unread' && (item.isCompleted || item.lastReadPage > 0)) return false;
      if (completionFilter === 'reading' && (item.isCompleted || item.lastReadPage === 0)) return false;

      if (q) {
        const haystack = `${item.title} ${item.author} ${item.code} ${item.tags.join(' ')}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      for (const ex of excludeTags) {
        if (item.tags.includes(ex)) return false;
      }

      if (includeTags.length > 0) {
        if (logic === 'AND') {
          for (const inc of includeTags) {
            if (!item.tags.includes(inc)) return false;
          }
        } else {
          const hasAny = includeTags.some((inc) => item.tags.includes(inc));
          if (!hasAny) return false;
        }
      }

      return true;
    });

    const sorted = [...matched];
    sorted.sort((a, b) => {
      switch (sortBy) {
        case 'likes':
          return b.likes - a.likes;
        case 'added_desc':
          return b.addedOrder - a.addedOrder || b.addedAt - a.addedAt;
        case 'added_asc':
          return a.addedOrder - b.addedOrder || a.addedAt - b.addedAt;
        case 'rating':
          return b.rating - a.rating;
        case 'pages_desc':
          return b.pageCount - a.pageCount;
        case 'pages_asc':
          return a.pageCount - b.pageCount;
        default:
          return 0;
      }
    });

    return sorted;
  }, [activeLibraryItems, selectedAuthor, completionFilter, tagFilters, searchQuery, logic, sortBy]);

  // Reset to page 1 when filters/library/sort/demo toggle/page size change
  useEffect(() => {
    setCurrentPage(1);
  }, [
    activeLibraryId,
    selectedAuthor,
    completionFilter,
    tagFilters,
    searchQuery,
    logic,
    sortBy,
    showDemo,
    galleryPageSize,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / galleryPageSize));
  const safeCurrentPage = Math.min(currentPage, totalPages);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const paginatedItems = useMemo(() => {
    const start = (safeCurrentPage - 1) * galleryPageSize;
    return filteredItems.slice(start, start + galleryPageSize);
  }, [filteredItems, safeCurrentPage, galleryPageSize]);

  const pageNumbers = useMemo(() => {
    if (totalPages <= 7) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    const pages: Array<number | 'ellipsis-left' | 'ellipsis-right'> = [1];
    const start = Math.max(2, safeCurrentPage - 1);
    const end = Math.min(totalPages - 1, safeCurrentPage + 1);
    if (start > 2) pages.push('ellipsis-left');
    for (let p = start; p <= end; p++) pages.push(p);
    if (end < totalPages - 1) pages.push('ellipsis-right');
    pages.push(totalPages);
    return pages;
  }, [totalPages, safeCurrentPage]);

  const handleGoToGalleryPage = useCallback(
    (page: number) => {
      const clamped = Math.max(1, Math.min(totalPages, page));
      setCurrentPage(clamped);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [totalPages]
  );

  const activeFilterCount =
    Object.keys(tagFilters).length +
    (selectedAuthor !== 'ALL' ? 1 : 0) +
    (completionFilter !== 'all' ? 1 : 0);

  const querySyntaxString = useMemo(() => {
    const includes = Object.entries(tagFilters)
      .filter(([, s]) => s === 'include')
      .map(([t]) => `tag:"${t}"`);
    const excludes = Object.entries(tagFilters)
      .filter(([, s]) => s === 'exclude')
      .map(([t]) => `-tag:"${t}"`);

    const parts: string[] = [];
    if (includes.length > 0) {
      parts.push(includes.length > 1 ? `(${includes.join(` ${logic} `)})` : includes[0]);
    }
    if (excludes.length > 0) parts.push(excludes.join(' '));
    if (selectedAuthor !== 'ALL') parts.push(`author:"${selectedAuthor}"`);
    if (completionFilter !== 'all') parts.push(`status:${completionFilter}`);
    if (searchQuery.trim()) parts.push(`"${searchQuery.trim()}"`);
    return parts.length > 0 ? parts.join(' ') : '* (当前显示全部收录作品)';
  }, [tagFilters, logic, selectedAuthor, completionFilter, searchQuery]);

  // Library management handlers
  const handleSelectLibrary = useCallback((libId: string) => {
    setActiveLibraryId(libId);
    saveActiveLibraryId(libId);
    setSelectedAuthor('ALL');
    setSelectedIds(new Set());
    setSelectionMode(false);
  }, []);

  const handleCreateLibrary = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newLibName.trim();
    if (!name) return;
    const created: GalleryLibrary = {
      id: `lib_${Date.now()}`,
      name,
      createdAt: Date.now(),
    };
    const next = [...libraries, created];
    setLibraries(next);
    saveLibraries(next);
    handleSelectLibrary(created.id);
    setNewLibName('');
    setIsCreatingLib(false);
    showToast(`已创建并切换到画廊库「${name}」`);
  };

  const handleConfirmRenameLibrary = (libId: string) => {
    const trimmed = renameLibName.trim();
    if (!trimmed) {
      setRenamingLibId(null);
      return;
    }
    const next = libraries.map((l) => (l.id === libId ? { ...l, name: trimmed } : l));
    setLibraries(next);
    saveLibraries(next);
    setRenamingLibId(null);
    showToast(`画廊库已重命名为「${trimmed}」`);
  };

  const handleDeleteLibrary = useCallback(
    async (libId: string) => {
      if (libraries.length <= 1) {
        showToast('至少需要保留一个画廊库');
        return;
      }
      const targetLib = libraries.find((l) => l.id === libId);
      const nextLibs = libraries.filter((l) => l.id !== libId);
      setLibraries(nextLibs);
      saveLibraries(nextLibs);

      // Remove items belonging to that library
      const toRemove = allLibrariesItems.filter((i) => i.libraryId === libId).map((i) => i.id);
      if (toRemove.length > 0) {
        const removeSet = new Set(toRemove);
        const coversToRemove: string[] = [];
        for (const i of localItems) {
          if (removeSet.has(i.id)) {
            coversToRemove.push(i.coverFileName || sanitizeCoverFileName(i.id));
          }
        }
        for (const id of removeSet) {
          const customName = overrides[id]?.customCoverFileName;
          if (customName) coversToRemove.push(customName);
        }
        setLocalItems((prev) => prev.filter((i) => !removeSet.has(i.id)));

        const demoIdsToRemove = toRemove.filter((id) => id.startsWith('demo_'));
        if (demoIdsToRemove.length > 0) {
          setDeletedIds((prev) => {
            const next = Array.from(new Set([...prev, ...demoIdsToRemove]));
            saveDeletedIds(next);
            return next;
          });
        }

        setOverrides((prev) => {
          const next = { ...prev };
          for (const id of removeSet) delete next[id];
          saveAllOverrides(next);
          return next;
        });

        await removePersistedCovers(Array.from(new Set(coversToRemove)));
      }

      if (activeLibraryId === libId) {
        handleSelectLibrary(nextLibs[0].id);
      }
      showToast(`已删除画廊库「${targetLib?.name || ''}」`);
    },
    [libraries, allLibrariesItems, localItems, overrides, activeLibraryId, handleSelectLibrary, showToast]
  );

  // Batch move selected cards to another library
  const handleBatchMoveLibrary = useCallback(
    (targetLibId: string) => {
      if (selectedIds.size === 0 || !targetLibId) return;
      const ids = Array.from(selectedIds);
      setOverrides((prev) => {
        const next = { ...prev };
        for (const id of ids) {
          next[id] = { ...(next[id] || {}), libraryId: targetLibId };
        }
        saveAllOverrides(next);
        return next;
      });
      setLocalItems((prev) =>
        prev.map((item) => (selectedIds.has(item.id) ? { ...item, libraryId: targetLibId } : item))
      );
      const targetName = libraries.find((l) => l.id === targetLibId)?.name || '目标画廊库';
      setSelectedIds(new Set());
      setSelectionMode(false);
      showToast(`已将 ${ids.length} 部作品移动到「${targetName}」`);
    },
    [selectedIds, libraries, showToast]
  );

  // Filter & Metadata Handlers
  const handleToggleTag = useCallback((tag: string, targetState: TagFilterState) => {
    setActivePresetId(null);
    setTagFilters((prev) => {
      const next = { ...prev };
      if (next[tag] === targetState) {
        delete next[tag];
      } else {
        next[tag] = targetState;
      }
      return next;
    });
  }, []);

  const handleApplyPreset = useCallback(
    (preset: FilterPreset) => {
      if (activePresetId === preset.id) {
        setActivePresetId(null);
        setTagFilters({});
        return;
      }
      const next: Record<string, TagFilterState> = {};
      for (const t of preset.includeTags) next[t] = 'include';
      for (const t of preset.excludeTags) next[t] = 'exclude';
      setLogic(preset.logic);
      setTagFilters(next);
      setActivePresetId(preset.id);
    },
    [activePresetId]
  );

  const handleClearFilters = useCallback(() => {
    setTagFilters({});
    setSelectedAuthor('ALL');
    setCompletionFilter('all');
    setActivePresetId(null);
    setSearchQuery('');
  }, []);

  const handleSavePreset = useCallback(
    (name: string) => {
      const includeTags = Object.entries(tagFilters)
        .filter(([, s]) => s === 'include')
        .map(([t]) => t);
      const excludeTags = Object.entries(tagFilters)
        .filter(([, s]) => s === 'exclude')
        .map(([t]) => t);
      const newPreset: FilterPreset = {
        id: `custom_${Date.now()}`,
        name,
        includeTags,
        excludeTags,
        logic,
        isBuiltIn: false,
      };
      const updated = [...customPresets, newPreset];
      setCustomPresets(updated);
      saveCustomPresets(updated);
      setActivePresetId(newPreset.id);
      showToast(`已保存常用组合「${name}」`);
    },
    [tagFilters, logic, customPresets, showToast]
  );

  const handleDeleteCustomPreset = useCallback(
    (id: string) => {
      const updated = customPresets.filter((p) => p.id !== id);
      setCustomPresets(updated);
      saveCustomPresets(updated);
      if (activePresetId === id) {
        setActivePresetId(null);
      }
    },
    [customPresets, activePresetId]
  );

  const handleToggleFavorite = useCallback(
    (id: string) => {
      const target = allLibrariesItems.find((i) => i.id === id);
      if (!target) return;
      const nextFav = !target.isFavorite;
      const nextLikes = nextFav ? target.likes + 1 : Math.max(0, target.likes - 1);
      setOverrides((prev) => saveOverride(id, { isFavorite: nextFav, likes: nextLikes }, prev));
    },
    [allLibrariesItems]
  );

  const handleSaveMetadata = useCallback(
    async (id: string, patch: MangaUserOverride, customCover?: CustomCoverUpdate) => {
      const nextPatch: MangaUserOverride = { ...patch };

      if (customCover && customCover.bytes.byteLength > 0) {
        const customName = sanitizeCustomCoverFileName(id);
        await persistCoverWebp(customName, customCover.bytes);
        setCustomCoverUrls((prev) => {
          const oldUrl = prev[customName];
          if (oldUrl && oldUrl !== customCover.objectUrl && oldUrl.startsWith('blob:')) {
            URL.revokeObjectURL(oldUrl);
          }
          return { ...prev, [customName]: customCover.objectUrl };
        });
        nextPatch.customCoverFileName = customName;
      } else if (customCover === null) {
        const oldCustomName = overrides[id]?.customCoverFileName;
        nextPatch.customCoverFileName = undefined;
        if (oldCustomName) {
          setCustomCoverUrls((prev) => {
            const oldUrl = prev[oldCustomName];
            if (oldUrl && oldUrl.startsWith('blob:')) {
              URL.revokeObjectURL(oldUrl);
            }
            const copy = { ...prev };
            delete copy[oldCustomName];
            return copy;
          });
          await removePersistedCovers([oldCustomName]);
        }
      }

      setOverrides((prev) => saveOverride(id, nextPatch, prev));
      if (patch.libraryId) {
        setLocalItems((prev) =>
          prev.map((item) => (item.id === id ? { ...item, libraryId: patch.libraryId! } : item))
        );
      }
      showToast(
        customCover !== undefined ? '已更新作品信息与封面并同步保存' : '已保存作品信息并同步到 data JSON'
      );
    },
    [overrides, showToast]
  );

  const handleReaderProgress = useCallback((id: string, pageIndex: number, isCompleted: boolean) => {
    setOverrides((prev) => {
      const existing = prev[id];
      const nextCompleted = Boolean(existing?.isCompleted || isCompleted);
      if (existing?.lastReadPage === pageIndex && existing?.isCompleted === nextCompleted) {
        return prev;
      }
      return saveOverride(id, { lastReadPage: pageIndex, isCompleted: nextCompleted }, prev);
    });
  }, []);

  const handleUpdateReadingItemSettings = useCallback(
    (next: ReaderSettings) => {
      const normalized = normalizeReaderSettings(next);
      if (!readingItemId) {
        setReaderSettings(normalized);
        saveReaderSettings(normalized);
        return;
      }
      setOverrides((prev) => saveOverride(readingItemId, { readerSettings: normalized }, prev));
    },
    [readingItemId]
  );

  const handleUpdateManualStitches = useCallback(
    (id: string, next: Record<number, boolean>) => {
      setOverrides((prev) => saveOverride(id, { manualStitches: next }, prev));
    },
    []
  );

  const handleUpdatePageBookmarks = useCallback(
    (id: string, next: Record<number, PageBookmark>) => {
      setOverrides((prev) => saveOverride(id, { pageBookmarks: next }, prev));
    },
    []
  );

  const handleSaveAsDefaultReaderSettings = useCallback(
    (next: ReaderSettings) => {
      const normalized = normalizeReaderSettings(next);
      setReaderSettings(normalized);
      saveReaderSettings(normalized);
      showToast('已将当前阅读模式与设置设为全局默认');
    },
    [showToast]
  );

  const handleToggleShowDemo = useCallback(() => {
    setShowDemo((prev) => {
      const next = !prev;
      saveShowDemo(next);
      return next;
    });
  }, []);

  // Delete single or multiple records
  const deleteItemsByIds = useCallback(
    async (idsToDelete: string[]) => {
      if (idsToDelete.length === 0) return;
      const idSet = new Set(idsToDelete);

      const coversToRemove: string[] = [];
      for (const item of localItems) {
        if (idSet.has(item.id)) {
          coversToRemove.push(item.coverFileName || sanitizeCoverFileName(item.id));
        }
      }
      for (const id of idsToDelete) {
        const customName = overrides[id]?.customCoverFileName;
        if (customName) coversToRemove.push(customName);
      }

      setLocalItems((prev) => prev.filter((item) => !idSet.has(item.id)));

      const demoIds = idsToDelete.filter((id) => id.startsWith('demo_'));
      if (demoIds.length > 0) {
        setDeletedIds((prev) => {
          const next = Array.from(new Set([...prev, ...demoIds]));
          saveDeletedIds(next);
          return next;
        });
      }

      setOverrides((prev) => {
        const next = { ...prev };
        for (const id of idsToDelete) delete next[id];
        saveAllOverrides(next);
        return next;
      });

      setSelectedIds((prev) => {
        const next = new Set(prev);
        for (const id of idsToDelete) next.delete(id);
        return next;
      });

      await removePersistedCovers(Array.from(new Set(coversToRemove)));
      showToast(`已删除 ${idsToDelete.length} 条漫画记录`);
    },
    [localItems, overrides, showToast]
  );

  const handleDeleteSingle = useCallback(
    (item: MangaItem) => {
      deleteItemsByIds([item.id]);
    },
    [deleteItemsByIds]
  );

  const handleBatchDeleteSelected = useCallback(() => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    deleteItemsByIds(ids);
    setSelectionMode(false);
  }, [selectedIds, deleteItemsByIds]);

  const handleToggleSelectId = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  // 5-confirmation wipe single repository
  const handleConfirmClearLibrary = useCallback(
    async (targetLibId: string) => {
      const targetLib = libraries.find((l) => l.id === targetLibId);
      const idsToClear = allLibrariesItems
        .filter((item) => item.libraryId === targetLibId)
        .map((item) => item.id);

      const idSet = new Set(idsToClear);
      for (const item of localItems) {
        const effLib = overrides[item.id]?.libraryId ?? item.libraryId ?? DEFAULT_LIBRARY_ID;
        if (effLib === targetLibId) idSet.add(item.id);
      }

      if (idSet.size === 0) {
        showToast(`画廊库「${targetLib?.name || '目标仓库'}」内暂无需要清空的作品`);
        return;
      }

      const coversToRemove: string[] = [];
      for (const item of localItems) {
        if (idSet.has(item.id)) {
          coversToRemove.push(item.coverFileName || sanitizeCoverFileName(item.id));
        }
      }
      for (const id of idSet) {
        const customName = overrides[id]?.customCoverFileName;
        if (customName) coversToRemove.push(customName);
      }

      setLocalItems((prev) => prev.filter((item) => !idSet.has(item.id)));

      const demoIdsToClear = Array.from(idSet).filter((id) => id.startsWith('demo_'));
      if (demoIdsToClear.length > 0) {
        setDeletedIds((prev) => {
          const next = Array.from(new Set([...prev, ...demoIdsToClear]));
          saveDeletedIds(next);
          return next;
        });
      }

      setOverrides((prev) => {
        const next = { ...prev };
        for (const id of idSet) delete next[id];
        saveAllOverrides(next);
        return next;
      });

      setSelectedIds((prev) => {
        const next = new Set(prev);
        for (const id of idSet) next.delete(id);
        return next;
      });
      setSelectionMode(false);
      if (targetLibId === activeLibraryId) {
        setSelectedAuthor('ALL');
      }
      setReadingItemId((prev) => (prev && idSet.has(prev) ? null : prev));

      await removePersistedCovers(Array.from(new Set(coversToRemove)));
      showToast(`已清空画廊库「${targetLib?.name || '目标仓库'}」内的作品数据与 WebP 封面`);
    },
    [allLibrariesItems, libraries, localItems, overrides, activeLibraryId, showToast]
  );

  // 5-confirmation wipe all data
  const handleConfirmClearAllData = useCallback(async () => {
    setLocalItems([]);
    setOverrides({});
    setCustomCoverUrls({});
    setCustomPresets([]);
    setDeletedIds([]);
    setLibraries([DEFAULT_LIBRARY]);
    setActiveLibraryId(DEFAULT_LIBRARY_ID);
    setSelectedIds(new Set());
    setSelectionMode(false);
    setTagFilters({});
    setSelectedAuthor('ALL');
    setCompletionFilter('all');
    setSearchQuery('');
    setShowDemo(true);
    setReadingItemId(null);
    clearAllLocalStorageData();
    await clearAllDataStore();
    showToast('已彻底清空全部画廊库、JSON 记录与 WebP 封面缓存');
  }, [showToast]);

  // Export JSON + WebP Covers
  const handleExportData = useCallback(async () => {
    if (allLibrariesItems.length === 0) {
      showToast('当前没有可导出的漫画记录');
      return;
    }
    try {
      const exportedCoverCount = await exportJsonAndCoversZip(
        allLibrariesItems,
        libraries,
        portableSettingsBundle
      );
      if (exportedCoverCount >= 0) {
        showToast(`已导出 ${allLibrariesItems.length} 条 JSON 记录与 ${exportedCoverCount} 张 WebP 封面`);
      }
    } catch (err) {
      console.error('Export failed:', err);
      showToast('导出数据时发生错误');
    }
  }, [allLibrariesItems, libraries, portableSettingsBundle, showToast]);

  // Open Manga Local Folder in OS File Explorer
  const handleOpenLocalFolder = useCallback(
    async (item: MangaItem) => {
      const res = await openMangaLocalFolder(item);
      if (!res.ok && res.message) {
        showToast(res.message);
      }
    },
    [showToast]
  );

  // Import Folder (recursive scan of sub-folders & archives) into active library
  const handleImportFolder = async () => {
    const onProg = (done: number, total: number, name: string) => {
      setImportProgress({ done, total, name });
    };

    if (isTauriEnv()) {
      setIsImporting(true);
      setImportProgress(null);
      try {
        const { paths, items } = await pickTauriFolderAndScan(activeLibraryId, onProg);
        if (items.length > 0) {
          mergeLocalItems(items);
          showToast(`已扫描导入 ${items.length} 部漫画，封面已压缩为数十KB WebP`);
        } else if (paths.length > 0) {
          showToast('所选文件夹内未检测到图片或 ZIP/CBZ 压缩包');
        }
      } catch (err) {
        console.error(err);
        showToast('读取本地文件夹失败');
      } finally {
        setIsImporting(false);
        setImportProgress(null);
      }
      return;
    }

    if ('showDirectoryPicker' in window) {
      try {
        // @ts-expect-error showDirectoryPicker supported in Chromium
        const dirHandle: FileSystemDirectoryHandle = await window.showDirectoryPicker({ mode: 'read' });
        setIsImporting(true);
        setImportProgress(null);
        const items = await scanDirectoryHandle(dirHandle, activeLibraryId, onProg);
        if (items.length > 0) {
          mergeLocalItems(items);
          showToast(`成功导入 ${items.length} 部本地漫画，封面已压缩为 WebP`);
        } else {
          showToast('未在该目录中找到图片或 ZIP/CBZ 压缩包');
        }
        setIsImporting(false);
        setImportProgress(null);
        return;
      } catch (err) {
        setIsImporting(false);
        setImportProgress(null);
        if (err instanceof DOMException && err.name === 'AbortError') return;
      }
    }

    folderInputRef.current?.click();
  };

  // Import Folder as a Single Manga Card (1 selected folder = 1 card, aggregating all nested images)
  const handleImportFolderAsCard = async () => {
    const onProg = (done: number, total: number, name: string) => {
      setImportProgress({ done, total, name });
    };

    if (isTauriEnv()) {
      setIsImporting(true);
      setImportProgress(null);
      try {
        const { paths, items } = await pickTauriFoldersAsCardsAndScan(activeLibraryId, onProg);
        if (items.length > 0) {
          mergeLocalItems(items);
          showToast(`已将 ${items.length} 个文件夹添加为独立漫画卡片`);
        } else if (paths.length > 0) {
          showToast('所选文件夹内未检测到可读取的图片或 ZIP/CBZ 压缩包');
        }
      } catch (err) {
        console.error(err);
        showToast('添加文件夹为卡片失败');
      } finally {
        setIsImporting(false);
        setImportProgress(null);
      }
      return;
    }

    if ('showDirectoryPicker' in window) {
      try {
        // @ts-expect-error showDirectoryPicker supported in Chromium
        const dirHandle: FileSystemDirectoryHandle = await window.showDirectoryPicker({ mode: 'read' });
        setIsImporting(true);
        setImportProgress(null);
        const items = await scanDirectoryHandleAsSingleCard(dirHandle, activeLibraryId, onProg);
        if (items.length > 0) {
          mergeLocalItems(items);
          showToast(`已将文件夹「${items[0].title}」添加为 1 张漫画卡片`);
        } else {
          showToast('所选文件夹内未检测到图片或 ZIP/CBZ 压缩包');
        }
        setIsImporting(false);
        setImportProgress(null);
        return;
      } catch (err) {
        setIsImporting(false);
        setImportProgress(null);
        if (err instanceof DOMException && err.name === 'AbortError') return;
      }
    }

    folderAsCardInputRef.current?.click();
  };

  // Import Archive (.zip / .cbz) into active library
  const handleImportArchives = async () => {
    if (isTauriEnv()) {
      setIsImporting(true);
      setImportProgress(null);
      try {
        const { paths, items } = await pickTauriArchivesAndScan(activeLibraryId, (done, total, name) => {
          setImportProgress({ done, total, name });
        });
        if (items.length > 0) {
          mergeLocalItems(items);
          showToast(`成功导入 ${items.length} 部压缩包漫画，封面已压缩为 WebP`);
        } else if (paths.length > 0) {
          showToast('所选压缩包内未包含可读取的图片');
        }
      } catch (err) {
        console.error(err);
        showToast('读取压缩包失败');
      } finally {
        setIsImporting(false);
        setImportProgress(null);
      }
      return;
    }

    archiveInputRef.current?.click();
  };

  const handleBrowserInputFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setIsImporting(true);
    setImportProgress(null);
    try {
      const items = await scanBrowserFileList(files, activeLibraryId, (done, total, name) => {
        setImportProgress({ done, total, name });
      });
      if (items.length > 0) {
        mergeLocalItems(items);
        showToast(`成功导入 ${items.length} 部本地漫画，封面已压缩为 WebP`);
      } else {
        showToast('未检测到图片文件或 ZIP/CBZ 压缩包');
      }
    } catch (err) {
      console.error(err);
      showToast('导入文件时发生错误');
    } finally {
      setIsImporting(false);
      setImportProgress(null);
      e.target.value = '';
    }
  };

  const handleBrowserInputFolderAsCard = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setIsImporting(true);
    setImportProgress(null);
    try {
      const items = await scanBrowserFileListAsSingleCard(files, activeLibraryId, (done, total, name) => {
        setImportProgress({ done, total, name });
      });
      if (items.length > 0) {
        mergeLocalItems(items);
        showToast(`已将文件夹「${items[0].title}」添加为 1 张漫画卡片`);
      } else {
        showToast('所选文件夹内未检测到图片或 ZIP/CBZ 压缩包');
      }
    } catch (err) {
      console.error(err);
      showToast('添加文件夹为卡片时发生错误');
    } finally {
      setIsImporting(false);
      setImportProgress(null);
      e.target.value = '';
    }
  };

  // Browser Drag & Drop handlers
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    if (!isDraggingOver) setIsDraggingOver(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    if (e.currentTarget.contains(e.relatedTarget as Node)) return;
    setIsDraggingOver(false);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingOver(false);
    if (isTauriEnv()) return;
    if (!e.dataTransfer) return;

    setIsImporting(true);
    setImportProgress(null);
    try {
      const items = await scanDroppedItems(e.dataTransfer, activeLibraryId, (done, total, name) => {
        setImportProgress({ done, total, name });
      });
      if (items.length > 0) {
        mergeLocalItems(items);
        showToast(`通过拖放成功导入 ${items.length} 部漫画`);
      } else {
        showToast('未在拖放内容中识别到图片文件夹或 ZIP/CBZ 压缩包');
      }
    } catch (err) {
      console.error(err);
      showToast('解析拖放内容失败');
    } finally {
      setIsImporting(false);
      setImportProgress(null);
    }
  };

  const readingItem = useMemo(
    () => (readingItemId ? allLibrariesItems.find((i) => i.id === readingItemId) || null : null),
    [readingItemId, allLibrariesItems]
  );

  const readingItemSettings = useMemo(() => {
    if (!readingItem) return readerSettings;
    const perManga = overrides[readingItem.id]?.readerSettings;
    if (!perManga) return readerSettings;
    return normalizeReaderSettings({ ...readerSettings, ...perManga });
  }, [readingItem, overrides, readerSettings]);

  const allPresets = useMemo(() => [...BUILTIN_PRESETS, ...customPresets], [customPresets]);
  const completedCount = useMemo(
    () => activeLibraryItems.filter((i) => i.isCompleted).length,
    [activeLibraryItems]
  );

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      style={{ backgroundColor: theme.canvasBg, color: theme.textPrimary }}
      className="min-h-screen flex flex-col transition-colors duration-200"
    >
      {/* Hidden Browser File Inputs */}
      <input
        ref={folderInputRef}
        type="file"
        webkitdirectory=""
        multiple
        onChange={handleBrowserInputFiles}
        className="hidden"
      />
      <input
        ref={folderAsCardInputRef}
        type="file"
        webkitdirectory=""
        multiple
        onChange={handleBrowserInputFolderAsCard}
        className="hidden"
      />
      <input
        ref={archiveInputRef}
        type="file"
        accept=".zip,.cbz"
        multiple
        onChange={handleBrowserInputFiles}
        className="hidden"
      />

      {/* Top Navigation Bar */}
      <header
        style={{ backgroundColor: theme.canvasBg, borderColor: theme.borderColor }}
        className="sticky top-0 z-30 border-b backdrop-blur-md"
      >
        <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-4 px-5 py-3">
          {/* Brand + Nav */}
          <div className="flex items-center gap-8 min-w-0">
            <div className="flex items-center gap-3 shrink-0">
              <div
                style={{ backgroundColor: theme.elevatedBg, borderColor: theme.borderColor }}
                className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-xl border shadow-md shadow-[#5B46F6]/15"
              >
                <img src="/favicon.png" alt="MangaFilterPro" className="h-full w-full object-cover" />
              </div>
              <div>
                <div style={{ color: theme.textPrimary }} className="text-[17px] font-bold tracking-tight leading-tight whitespace-nowrap">
                  MangaFilterPro
                </div>
                <div style={{ color: theme.textMuted }} className="text-[11px] whitespace-nowrap">
                  本地漫画阅读器 & 多标签筛选
                </div>
              </div>
            </div>

            <nav className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveTab('gallery')}
                style={{ color: activeTab === 'gallery' ? '#6E5BFF' : theme.textSecondary }}
                className="relative rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 hover:opacity-90"
              >
                本地漫画画廊
                {activeTab === 'gallery' && (
                  <span className="absolute inset-x-3 -bottom-[13px] h-0.5 rounded-full bg-[#6E5BFF]" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('matrix')}
                style={{ color: activeTab === 'matrix' ? '#6E5BFF' : theme.textSecondary }}
                className="relative inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 hover:opacity-90"
              >
                <Filter className="h-3.5 w-3.5" />
                标签矩阵
                {activeTab === 'matrix' && (
                  <span className="absolute inset-x-3 -bottom-[13px] h-0.5 rounded-full bg-[#6E5BFF]" />
                )}
              </button>
            </nav>
          </div>

          {/* Right Import, 1-Click Theme Cycle & Filter CTA */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleImportFolder}
              disabled={isImporting}
              title="批量扫描所选目录，自动将内部子文件夹与压缩包分别导入"
              style={{ backgroundColor: theme.elevatedBg, borderColor: theme.borderColor, color: theme.textPrimary }}
              className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium hover:border-[#5B46F6]/70 transition-colors whitespace-nowrap"
            >
              <FolderPlus className="h-3.5 w-3.5 text-[#5B46F6]" />
              <span className="hidden sm:inline">导入文件夹</span>
            </button>

            <button
              type="button"
              onClick={handleImportFolderAsCard}
              disabled={isImporting}
              title="将所选文件夹整体添加为 1 张漫画卡片（支持内含图片、章节子文件夹及 ZIP/CBZ 压缩包）"
              style={{ backgroundColor: theme.elevatedBg, borderColor: theme.borderColor, color: theme.textPrimary }}
              className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium hover:border-[#5B46F6]/70 transition-colors whitespace-nowrap"
            >
              <Folder className="h-3.5 w-3.5 text-amber-500" />
              <span className="hidden sm:inline">添加文件夹为卡片</span>
            </button>

            <button
              type="button"
              onClick={handleImportArchives}
              disabled={isImporting}
              style={{ backgroundColor: theme.elevatedBg, borderColor: theme.borderColor, color: theme.textPrimary }}
              className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium hover:border-[#5B46F6]/70 transition-colors whitespace-nowrap"
            >
              <FileArchive className="h-3.5 w-3.5 text-[#5B46F6]" />
              <span className="hidden sm:inline">导入压缩包</span>
            </button>

            {/* Vertical Divider + Single-Click Background Cycle Button (暗夜黑 -> 暖纸白 -> 柔雾灰) */}
            <span style={{ backgroundColor: theme.borderColor }} className="h-5 w-px mx-0.5" />

            <button
              type="button"
              onClick={handleCycleTheme}
              title={`当前背景：${theme.name}（点击直接切换：暗夜黑 / 暖纸白 / 柔雾灰）`}
              style={{ color: theme.textSecondary }}
              className="inline-flex items-center gap-1.5 rounded-lg p-2 hover:bg-black/10 transition-colors whitespace-nowrap"
              aria-label={`切换背景主题，当前：${theme.name}`}
            >
              {appThemeId === 'dark' ? (
                <Moon className="h-4 w-4" />
              ) : appThemeId === 'paper' ? (
                <Sun className="h-4 w-4 text-amber-600" />
              ) : (
                <Cloud className="h-4 w-4 text-slate-600" />
              )}
              <span className="hidden xl:inline text-xs font-medium">{theme.name}</span>
            </button>

            <button
              type="button"
              onClick={() => setIsTagPickerOpen(true)}
              className="inline-flex items-center gap-2 rounded-lg bg-[#5B46F6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6C56FF] shadow-md shadow-[#5B46F6]/25 transition-colors whitespace-nowrap"
            >
              <Filter className="h-3.5 w-3.5" />
              组合筛选器 (<span className="font-mono-tabular">{activeFilterCount}</span>)
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="mx-auto w-full max-w-[1600px] flex-1 px-5 py-5 space-y-5">
        {/* Multi-Gallery Library Switcher Bar */}
        <section
          style={{ backgroundColor: theme.surfaceBg, borderColor: theme.borderColor }}
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-2.5"
        >
          <div className="flex flex-wrap items-center gap-2">
            <span style={{ color: theme.textMuted }} className="inline-flex items-center gap-1.5 text-xs font-medium mr-1 whitespace-nowrap">
              <FolderTree className="h-3.5 w-3.5 text-[#5B46F6]" />
              画廊库:
            </span>

            {libraries.map((lib) => {
              const isActive = lib.id === activeLibraryId;
              const count = libraryCounts.get(lib.id) || 0;

              if (renamingLibId === lib.id) {
                return (
                  <form
                    key={lib.id}
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleConfirmRenameLibrary(lib.id);
                    }}
                    className="inline-flex items-center gap-1"
                  >
                    <input
                      autoFocus
                      type="text"
                      value={renameLibName}
                      onChange={(e) => setRenameLibName(e.target.value)}
                      onBlur={() => handleConfirmRenameLibrary(lib.id)}
                      style={{
                        backgroundColor: theme.inputBg,
                        borderColor: '#5B46F6',
                        color: theme.textPrimary,
                      }}
                      className="w-28 rounded-lg border px-2 py-1 text-xs focus:outline-none"
                    />
                  </form>
                );
              }

              return (
                <div
                  key={lib.id}
                  style={
                    isActive
                      ? undefined
                      : { backgroundColor: theme.elevatedBg, borderColor: theme.borderColor, color: theme.textSecondary }
                  }
                  className={`group inline-flex items-center rounded-lg border text-xs font-medium transition-colors ${
                    isActive ? 'border-[#5B46F6] bg-[#5B46F6]/15 text-[#5B46F6]' : ''
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleSelectLibrary(lib.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 whitespace-nowrap ${
                      isActive ? 'rounded-l-lg' : 'rounded-lg'
                    }`}
                  >
                    <span>{lib.name}</span>
                    <span className="font-mono-tabular opacity-70">{count}</span>
                  </button>

                  {isActive && (
                    <div className="flex items-center pr-1.5 gap-0.5">
                      <button
                        type="button"
                        title="重命名当前画廊库"
                        onClick={() => {
                          setRenamingLibId(lib.id);
                          setRenameLibName(lib.name);
                        }}
                        className="rounded-md p-1 opacity-70 hover:opacity-100"
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                      {libraries.length > 1 && (
                        <button
                          type="button"
                          title="删除此画廊库"
                          onClick={() => handleDeleteLibrary(lib.id)}
                          className="rounded-md p-1 opacity-70 hover:text-rose-500 hover:opacity-100"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {isCreatingLib ? (
              <form onSubmit={handleCreateLibrary} className="inline-flex items-center gap-1.5">
                <input
                  autoFocus
                  type="text"
                  value={newLibName}
                  onChange={(e) => setNewLibName(e.target.value)}
                  placeholder="输入新画廊库名称..."
                  style={{
                    backgroundColor: theme.inputBg,
                    borderColor: '#5B46F6',
                    color: theme.textPrimary,
                  }}
                  className="w-36 rounded-lg border px-2.5 py-1 text-xs focus:outline-none"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-[#5B46F6] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#6C56FF]"
                >
                  创建
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsCreatingLib(false);
                    setNewLibName('');
                  }}
                  style={{ color: theme.textMuted }}
                  className="rounded p-1 hover:opacity-100"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setIsCreatingLib(true)}
                style={{ backgroundColor: theme.elevatedBg, borderColor: theme.borderColor, color: theme.textSecondary }}
                className="inline-flex items-center gap-1 rounded-lg border border-dashed px-2.5 py-1.5 text-xs font-medium hover:border-[#5B46F6] hover:text-[#5B46F6] transition-colors whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                新建画廊库
              </button>
            )}
          </div>

          <div className="flex items-center gap-3 whitespace-nowrap">
            <button
              type="button"
              onClick={handleToggleShowDemo}
              title={showDemo ? '点击隐藏内置示例漫画，仅看本地导入作品' : '点击重新显示内置示例漫画'}
              style={
                !showDemo
                  ? undefined
                  : {
                      backgroundColor: theme.elevatedBg,
                      borderColor: theme.borderColor,
                      color: theme.textSecondary,
                    }
              }
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                !showDemo ? 'border-[#5B46F6] bg-[#5B46F6]/15 text-[#5B46F6]' : ''
              }`}
            >
              {showDemo ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              {showDemo ? '仅看本地导入' : '显示示例画廊'}
            </button>

            <div style={{ color: theme.textMuted }} className="text-xs whitespace-nowrap">
              共 <span className="font-mono-tabular font-semibold">{libraries.length}</span> 个画廊库 · 总收录{' '}
              <span className="font-mono-tabular font-semibold">{allLibrariesItems.length}</span> 部
            </div>
          </div>
        </section>

        {activeTab === 'matrix' ? (
          <TagMatrixView
            items={activeLibraryItems}
            filteredCount={filteredItems.length}
            tagFilters={tagFilters}
            onToggleTag={handleToggleTag}
            onClearFilters={handleClearFilters}
            onApplyAndViewGallery={() => setActiveTab('gallery')}
          />
        ) : (
          <>
            {/* Preset Filter Bar & Search */}
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-500 mr-1 whitespace-nowrap">
                  <Sparkles className="h-3.5 w-3.5" />
                  常用组合推荐:
                </span>

                {allPresets.map((preset) => {
                  const active = activePresetId === preset.id;
                  return (
                    <div key={preset.id} className="group relative inline-flex items-center">
                      <button
                        type="button"
                        onClick={() => handleApplyPreset(preset)}
                        style={
                          active
                            ? undefined
                            : {
                                backgroundColor: theme.surfaceBg,
                                borderColor: theme.borderColor,
                                color: theme.textSecondary,
                              }
                        }
                        className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                          active
                            ? 'border-[#5B46F6] bg-[#5B46F6] text-white'
                            : 'hover:border-[#5B46F6]/60'
                        } ${!preset.isBuiltIn ? 'pr-7' : ''}`}
                      >
                        {preset.name}
                      </button>
                      {!preset.isBuiltIn && (
                        <button
                          type="button"
                          onClick={() => handleDeleteCustomPreset(preset.id)}
                          title="删除自定义组合"
                          className="absolute right-1.5 rounded p-0.5 opacity-60 hover:text-rose-500 hover:opacity-100"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Search Input */}
              <div className="relative w-full sm:w-72 md:w-80">
                <Search
                  style={{ color: theme.textMuted }}
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="搜索漫画标题、画师、关键词..."
                  style={{
                    backgroundColor: theme.surfaceBg,
                    borderColor: theme.borderColor,
                    color: theme.textPrimary,
                  }}
                  className="w-full rounded-lg border py-2 pl-9 pr-8 text-xs focus:border-[#5B46F6] focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    style={{ color: theme.textMuted }}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-0.5 hover:opacity-100"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Boolean Multi-Tag Filter Box */}
            <section
              style={{ backgroundColor: theme.surfaceBg, borderColor: theme.borderColor }}
              className="rounded-xl border p-4 space-y-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3">
                  {/* AND / OR Segmented Control */}
                  <div
                    style={{ backgroundColor: theme.canvasBg, borderColor: theme.borderColor }}
                    className="inline-flex items-center rounded-lg border p-0.5"
                  >
                    <button
                      type="button"
                      onClick={() => setLogic('AND')}
                      style={logic === 'AND' ? undefined : { color: theme.textMuted }}
                      className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                        logic === 'AND' ? 'bg-[#5B46F6] text-white' : ''
                      }`}
                    >
                      AND 且 (全部包含)
                    </button>
                    <button
                      type="button"
                      onClick={() => setLogic('OR')}
                      style={logic === 'OR' ? undefined : { color: theme.textMuted }}
                      className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                        logic === 'OR' ? 'bg-[#5B46F6] text-white' : ''
                      }`}
                    >
                      OR 或 (满足其一)
                    </button>
                  </div>

                  {/* Author Filter Dropdown */}
                  <div className="relative inline-flex items-center">
                    <User
                      style={{ color: theme.textMuted }}
                      className="pointer-events-none absolute left-2.5 h-3.5 w-3.5"
                    />
                    <select
                      value={selectedAuthor}
                      onChange={(e) => setSelectedAuthor(e.target.value)}
                      style={{
                        backgroundColor: theme.canvasBg,
                        borderColor: theme.borderColor,
                        color: theme.textPrimary,
                      }}
                      className="rounded-lg border py-1.5 pl-8 pr-7 text-xs focus:border-[#5B46F6] focus:outline-none"
                      aria-label="按作者筛选"
                    >
                      <option value="ALL">全部作者 ({authorOptions.length})</option>
                      {authorOptions.map(([author, count]) => (
                        <option key={author} value={author}>
                          {author} ({count})
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Completion Status Filter */}
                  <div
                    style={{ backgroundColor: theme.canvasBg, borderColor: theme.borderColor }}
                    className="inline-flex items-center rounded-lg border p-0.5 text-xs"
                  >
                    {(
                      [
                        ['all', '全部'],
                        ['reading', '在读'],
                        ['unread', '未读'],
                        ['completed', `已看完 (${completedCount})`],
                      ] as Array<[CompletionFilter, string]>
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setCompletionFilter(key)}
                        style={completionFilter === key ? undefined : { color: theme.textMuted }}
                        className={`rounded-md px-2.5 py-1 font-medium transition-colors whitespace-nowrap ${
                          completionFilter === key
                            ? key === 'completed'
                              ? 'bg-emerald-600 text-white'
                              : 'bg-[#5B46F6] text-white'
                            : ''
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  {/* Filtered Count Readout */}
                  <div style={{ color: theme.textMuted }} className="text-xs">
                    已筛选{' '}
                    <span style={{ color: theme.textPrimary }} className="font-mono-tabular text-sm font-bold">
                      {filteredItems.length}
                    </span>{' '}
                    / <span className="font-mono-tabular">{activeLibraryItems.length}</span> 部
                  </div>
                </div>

                {/* Right Controls */}
                <div className="flex flex-wrap items-center gap-2">

                  <button
                    type="button"
                    onClick={() => setShowSyntaxBar((v) => !v)}
                    style={
                      showSyntaxBar
                        ? undefined
                        : {
                            backgroundColor: theme.elevatedBg,
                            borderColor: theme.borderColor,
                            color: theme.textSecondary,
                          }
                    }
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      showSyntaxBar ? 'border-[#5B46F6] bg-[#5B46F6]/15 text-[#5B46F6]' : ''
                    }`}
                  >
                    <Terminal className="h-3.5 w-3.5" />
                    检索语法
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsTagPickerOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#5B46F6]/60 bg-[#5B46F6]/15 px-3 py-1.5 text-xs font-medium text-[#5B46F6] hover:bg-[#5B46F6] hover:text-white transition-colors whitespace-nowrap"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    添加/管理标签
                  </button>
                </div>
              </div>

              {/* Optional Query Syntax Bar */}
              {showSyntaxBar && (
                <div
                  style={{ backgroundColor: theme.canvasBg, borderColor: theme.borderColor }}
                  className="flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2"
                >
                  <code className="overflow-x-auto font-mono text-xs text-[#5B46F6] whitespace-nowrap">
                    {querySyntaxString}
                  </code>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(querySyntaxString).catch(() => {});
                      setSyntaxCopied(true);
                      setTimeout(() => setSyntaxCopied(false), 1800);
                    }}
                    style={{ backgroundColor: theme.elevatedBg, color: theme.textPrimary }}
                    className="inline-flex shrink-0 items-center gap-1 rounded px-2.5 py-1 text-[11px] font-medium"
                  >
                    {syntaxCopied ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                    {syntaxCopied ? '已复制' : '复制'}
                  </button>
                </div>
              )}

              {/* Active Tag Filters Row */}
              <div style={{ borderColor: theme.dividerColor }} className="border-t pt-3">
                {activeFilterCount === 0 ? (
                  <p style={{ color: theme.textMuted }} className="text-xs">
                    当前未应用标签筛选。拖放文件夹或 ZIP / CBZ 到窗口即可导入到当前画廊库；封面将自动压缩为同尺寸数十 KB WebP 保存。
                  </p>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    {selectedAuthor !== 'ALL' && (
                      <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#5B46F6]/60 bg-[#5B46F6]/15 px-2.5 py-1 text-xs font-medium text-[#5B46F6]">
                        <User className="h-3 w-3" />
                        作者: {selectedAuthor}
                        <button type="button" onClick={() => setSelectedAuthor('ALL')} className="ml-0.5 rounded-full p-0.5">
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    )}

                    {completionFilter !== 'all' && (
                      <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/60 bg-emerald-500/15 px-2.5 py-1 text-xs font-medium text-emerald-500">
                        状态: {completionFilter === 'completed' ? '已看完' : completionFilter === 'reading' ? '在读' : '未读'}
                        <button type="button" onClick={() => setCompletionFilter('all')} className="ml-0.5 rounded-full p-0.5">
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    )}

                    {Object.entries(tagFilters).map(([tag, state]) => (
                      <span
                        key={tag}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium ${
                          state === 'include'
                            ? 'border-[#5B46F6] bg-[#5B46F6]/15 text-[#5B46F6]'
                            : 'border-rose-500/60 bg-rose-500/15 text-rose-500'
                        }`}
                      >
                        {state === 'include' ? <Check className="h-3 w-3" /> : <Ban className="h-3 w-3" />}
                        {state === 'exclude' ? `排除: ${tag}` : tag}
                        <button type="button" onClick={() => handleToggleTag(tag, state)} className="ml-0.5 rounded-full p-0.5">
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}

                    <button
                      type="button"
                      onClick={handleClearFilters}
                      style={{ color: theme.textMuted }}
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs hover:opacity-100"
                    >
                      <RotateCcw className="h-3 w-3" />
                      清空全部
                    </button>
                  </div>
                )}
              </div>
            </section>

            {/* Sort, Card Sizing, Batch Delete & Export Bar */}
            <section
              style={{ backgroundColor: theme.surfaceBg, borderColor: theme.borderColor }}
              className="flex flex-wrap items-center justify-between gap-4 rounded-xl border px-4 py-2.5"
            >
              {/* Sort Controls */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span style={{ color: theme.textMuted }} className="text-xs mr-1 whitespace-nowrap">
                  排序：
                </span>
                {(
                  [
                    ['added_desc', '最新添加'],
                    ['added_asc', '最早添加'],
                    ['likes', '最受喜爱'],
                    ['rating', '最高评分'],
                    ['pages_desc', '页数最多'],
                    ['pages_asc', '页数最少'],
                  ] as Array<[SortOption, string]>
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSortBy(key)}
                    style={sortBy === key ? undefined : { color: theme.textMuted }}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      sortBy === key
                        ? 'border border-[#5B46F6]/60 bg-[#5B46F6]/15 text-[#5B46F6]'
                        : ''
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* Right Utilities */}
              <div className="flex flex-wrap items-center gap-2.5">
                {viewMode === 'grid' && (
                  <div
                    style={{ backgroundColor: theme.canvasBg, borderColor: theme.borderColor }}
                    className="hidden sm:flex items-center gap-2 rounded-lg border px-2.5 py-1"
                    title="自定义卡片宽度尺寸"
                  >
                    <SlidersHorizontal style={{ color: theme.textMuted }} className="h-3.5 w-3.5" />
                    <span style={{ color: theme.textMuted }} className="text-[11px] whitespace-nowrap">
                      卡片尺寸
                    </span>
                    <input
                      type="range"
                      min={170}
                      max={360}
                      step={10}
                      value={cardWidth}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setCardWidth(val);
                        saveCardWidth(val);
                      }}
                      className="w-20 accent-[#5B46F6] cursor-pointer"
                    />
                    <span style={{ color: theme.textSecondary }} className="w-10 text-right font-mono-tabular text-[11px]">
                      {cardWidth}px
                    </span>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setSelectionMode((v) => !v);
                    setSelectedIds(new Set());
                  }}
                  style={
                    selectionMode
                      ? undefined
                      : {
                          backgroundColor: theme.elevatedBg,
                          borderColor: theme.borderColor,
                          color: theme.textSecondary,
                        }
                  }
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    selectionMode ? 'border-[#5B46F6] bg-[#5B46F6] text-white' : ''
                  }`}
                >
                  <CheckSquare className="h-3.5 w-3.5" />
                  {selectionMode ? '退出多选' : '批量管理'}
                </button>

                <button
                  type="button"
                  onClick={handleExportData}
                  style={{ backgroundColor: theme.elevatedBg, borderColor: theme.borderColor }}
                  className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium text-emerald-500 hover:border-emerald-500/60 transition-colors whitespace-nowrap"
                  title="一键导出 data/manga_library.json 与 data/covers/*.webp 封面包"
                >
                  <Download className="h-3.5 w-3.5" />
                  导出 JSON 和封面
                </button>

                <button
                  type="button"
                  onClick={() => setIsClearModalOpen(true)}
                  style={{ backgroundColor: theme.elevatedBg, borderColor: theme.borderColor }}
                  className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium text-rose-500 hover:border-rose-500/60 transition-colors whitespace-nowrap"
                  title="清空单个仓库或全部数据（需连续点击 5 次确认）"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  清空数据
                </button>

                <div
                  style={{ backgroundColor: theme.canvasBg, borderColor: theme.borderColor }}
                  className="inline-flex items-center rounded-lg border p-0.5"
                >
                  <button
                    type="button"
                    onClick={() => setViewMode('grid')}
                    title="画廊网格视图"
                    style={viewMode === 'grid' ? undefined : { color: theme.textMuted }}
                    className={`rounded-md p-1.5 transition-colors ${
                      viewMode === 'grid' ? 'bg-[#5B46F6] text-white' : ''
                    }`}
                  >
                    <LayoutGrid className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('list')}
                    title="列表视图"
                    style={viewMode === 'list' ? undefined : { color: theme.textMuted }}
                    className={`rounded-md p-1.5 transition-colors ${
                      viewMode === 'list' ? 'bg-[#5B46F6] text-white' : ''
                    }`}
                  >
                    <List className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </section>

            {/* Batch Selection Bar (with Move to Library + Batch Delete) */}
            {selectionMode && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#5B46F6]/60 bg-[#5B46F6]/15 px-4 py-2.5">
                <div className="text-xs font-medium">
                  已勾选 <span className="font-mono-tabular font-bold">{selectedIds.size}</span> 部作品
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {libraries.length > 1 && selectedIds.size > 0 && (
                    <select
                      defaultValue=""
                      onChange={(e) => {
                        if (e.target.value) handleBatchMoveLibrary(e.target.value);
                        e.target.value = '';
                      }}
                      style={{
                        backgroundColor: theme.inputBg,
                        borderColor: theme.borderColor,
                        color: theme.textPrimary,
                      }}
                      className="rounded-lg border px-2.5 py-1.5 text-xs focus:outline-none"
                    >
                      <option value="" disabled>
                        移动到画廊库...
                      </option>
                      {libraries
                        .filter((l) => l.id !== activeLibraryId)
                        .map((l) => (
                          <option key={l.id} value={l.id}>
                            {l.name}
                          </option>
                        ))}
                    </select>
                  )}

                  <button
                    type="button"
                    onClick={() => setSelectedIds(new Set(paginatedItems.map((i) => i.id)))}
                    style={{ backgroundColor: theme.surfaceBg, borderColor: theme.borderColor, color: theme.textPrimary }}
                    className="rounded-lg border px-3 py-1.5 text-xs"
                  >
                    全选本页 ({paginatedItems.length})
                  </button>
                  {filteredItems.length > paginatedItems.length && (
                    <button
                      type="button"
                      onClick={() => setSelectedIds(new Set(filteredItems.map((i) => i.id)))}
                      style={{ backgroundColor: theme.surfaceBg, borderColor: theme.borderColor, color: theme.textPrimary }}
                      className="rounded-lg border px-3 py-1.5 text-xs"
                    >
                      全选筛选结果 ({filteredItems.length})
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setSelectedIds(new Set())}
                    style={{ backgroundColor: theme.surfaceBg, borderColor: theme.borderColor, color: theme.textPrimary }}
                    className="rounded-lg border px-3 py-1.5 text-xs"
                  >
                    取消全选
                  </button>
                  <button
                    type="button"
                    disabled={selectedIds.size === 0}
                    onClick={handleBatchDeleteSelected}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-40"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    删除所选 ({selectedIds.size})
                  </button>
                </div>
              </div>
            )}

            {/* Gallery Content */}
            {filteredItems.length === 0 ? (
              <div
                style={{ backgroundColor: theme.surfaceBg, borderColor: theme.borderColor }}
                className="flex flex-col items-center justify-center rounded-2xl border border-dashed py-20 px-4 text-center"
              >
                <p style={{ color: theme.textPrimary }} className="text-base font-semibold">
                  当前画廊库暂无符合条件的作品
                </p>
                <p style={{ color: theme.textMuted }} className="mt-1.5 text-xs">
                  你可以直接拖放本地漫画文件夹或 ZIP/CBZ 压缩包到此窗口，或调整筛选条件
                </p>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                  {activeFilterCount > 0 && (
                    <button
                      type="button"
                      onClick={handleClearFilters}
                      style={{
                        backgroundColor: theme.elevatedBg,
                        borderColor: theme.borderColor,
                        color: theme.textPrimary,
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border px-4 py-2 text-xs font-medium"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      重置全部筛选
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleImportFolder}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#5B46F6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6C56FF]"
                  >
                    <FolderPlus className="h-3.5 w-3.5" />
                    导入本地文件夹
                  </button>
                </div>
              </div>
            ) : (
              <>
                {viewMode === 'grid' ? (
                  <div
                    className="grid gap-4"
                    style={{
                      gridTemplateColumns: `repeat(auto-fill, minmax(${cardWidth}px, 1fr))`,
                    }}
                  >
                    {paginatedItems.map((item) => (
                      <MangaCard
                        key={item.id}
                        item={item}
                        viewMode="grid"
                        tagFilters={tagFilters}
                        selectionMode={selectionMode}
                        isSelected={selectedIds.has(item.id)}
                        onToggleSelect={handleToggleSelectId}
                        onOpenReader={(m) => setReadingItemId(m.id)}
                        onToggleTag={handleToggleTag}
                        onSelectAuthor={(author) =>
                          setSelectedAuthor((prev) => (prev === author ? 'ALL' : author))
                        }
                        onToggleFavorite={handleToggleFavorite}
                        onEditMetadata={(m) => setEditingItem(m)}
                        onDeleteSingle={handleDeleteSingle}
                        onOpenLocalFolder={handleOpenLocalFolder}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {paginatedItems.map((item) => (
                      <MangaCard
                        key={item.id}
                        item={item}
                        viewMode="list"
                        tagFilters={tagFilters}
                        selectionMode={selectionMode}
                        isSelected={selectedIds.has(item.id)}
                        onToggleSelect={handleToggleSelectId}
                        onOpenReader={(m) => setReadingItemId(m.id)}
                        onToggleTag={handleToggleTag}
                        onSelectAuthor={(author) =>
                          setSelectedAuthor((prev) => (prev === author ? 'ALL' : author))
                        }
                        onToggleFavorite={handleToggleFavorite}
                        onEditMetadata={(m) => setEditingItem(m)}
                        onDeleteSingle={handleDeleteSingle}
                        onOpenLocalFolder={handleOpenLocalFolder}
                      />
                    ))}
                  </div>
                )}

                {/* Gallery Pagination Bar */}
                <section
                  style={{ backgroundColor: theme.surfaceBg, borderColor: theme.borderColor }}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3"
                >
                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    <span style={{ color: theme.textMuted }}>
                      显示第{' '}
                      <span style={{ color: theme.textPrimary }} className="font-mono-tabular font-semibold">
                        {(safeCurrentPage - 1) * galleryPageSize + 1}–
                        {Math.min(safeCurrentPage * galleryPageSize, filteredItems.length)}
                      </span>{' '}
                      部 / 共{' '}
                      <span style={{ color: theme.textPrimary }} className="font-mono-tabular font-semibold">
                        {filteredItems.length}
                      </span>{' '}
                      部（第{' '}
                      <span className="font-mono-tabular font-semibold">{safeCurrentPage}</span> /{' '}
                      <span className="font-mono-tabular">{totalPages}</span> 页）
                    </span>

                    <select
                      value={galleryPageSize}
                      onChange={(e) => {
                        const nextSize = normalizeGalleryPageSize(Number(e.target.value));
                        setGalleryPageSize(nextSize);
                        saveGalleryPageSize(nextSize);
                      }}
                      style={{
                        backgroundColor: theme.inputBg,
                        borderColor: theme.borderColor,
                        color: theme.textPrimary,
                      }}
                      className="rounded-lg border px-2.5 py-1.5 text-xs focus:border-[#5B46F6] focus:outline-none"
                      aria-label="每页显示数量"
                    >
                      <option value={24}>每页 24 部</option>
                      <option value={48}>每页 48 部</option>
                      <option value={96}>每页 96 部</option>
                      <option value={160}>每页 160 部</option>
                    </select>
                  </div>

                  {totalPages > 1 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={safeCurrentPage <= 1}
                        onClick={() => handleGoToGalleryPage(safeCurrentPage - 1)}
                        style={{
                          backgroundColor: theme.elevatedBg,
                          borderColor: theme.borderColor,
                          color: theme.textPrimary,
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium disabled:opacity-40"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                        上一页
                      </button>

                      {pageNumbers.map((p) =>
                        typeof p === 'number' ? (
                          <button
                            key={p}
                            type="button"
                            onClick={() => handleGoToGalleryPage(p)}
                            style={
                              p === safeCurrentPage
                                ? undefined
                                : {
                                    backgroundColor: theme.elevatedBg,
                                    borderColor: theme.borderColor,
                                    color: theme.textSecondary,
                                  }
                            }
                            className={`min-w-8 rounded-lg border px-2.5 py-1.5 font-mono-tabular text-xs font-medium ${
                              p === safeCurrentPage ? 'border-[#5B46F6] bg-[#5B46F6] text-white' : ''
                            }`}
                          >
                            {p}
                          </button>
                        ) : (
                          <span key={p} style={{ color: theme.textMuted }} className="px-1 text-xs">
                            ...
                          </span>
                        )
                      )}

                      <button
                        type="button"
                        disabled={safeCurrentPage >= totalPages}
                        onClick={() => handleGoToGalleryPage(safeCurrentPage + 1)}
                        style={{
                          backgroundColor: theme.elevatedBg,
                          borderColor: theme.borderColor,
                          color: theme.textPrimary,
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium disabled:opacity-40"
                      >
                        下一页
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>

                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          const target = parseInt(jumpPageInput, 10);
                          if (Number.isFinite(target)) {
                            handleGoToGalleryPage(target);
                            setJumpPageInput('');
                          }
                        }}
                        className="ml-1 inline-flex items-center gap-1"
                      >
                        <input
                          type="number"
                          min={1}
                          max={totalPages}
                          value={jumpPageInput}
                          onChange={(e) => setJumpPageInput(e.target.value)}
                          placeholder="页码"
                          style={{
                            backgroundColor: theme.inputBg,
                            borderColor: theme.borderColor,
                            color: theme.textPrimary,
                          }}
                          className="w-14 rounded-lg border px-2 py-1 text-center font-mono-tabular text-xs focus:border-[#5B46F6] focus:outline-none"
                        />
                        <button
                          type="submit"
                          style={{
                            backgroundColor: theme.elevatedBg,
                            borderColor: theme.borderColor,
                            color: theme.textSecondary,
                          }}
                          className="rounded-lg border px-2.5 py-1 text-xs font-medium"
                        >
                          跳转
                        </button>
                      </form>
                    </div>
                  )}
                </section>
              </>
            )}
          </>
        )}
      </main>

      {/* Drag & Drop Overlay */}
      {isDraggingOver && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-6">
          <div className="flex max-w-md flex-col items-center rounded-2xl border-2 border-dashed border-[#6E5BFF] bg-[#131828] px-10 py-12 text-center shadow-2xl">
            <Upload className="h-12 w-12 text-[#8C7BFF]" />
            <h3 className="mt-4 text-lg font-semibold text-white">松开即可导入当前画廊库</h3>
            <p className="mt-2 text-xs text-slate-400">
              自动递归识别图片文件夹及 ZIP / CBZ 压缩包，并将封面压缩为同尺寸数十 KB WebP 保存
            </p>
          </div>
        </div>
      )}

      {/* Toast & Live Import Progress Notification */}
      {(toastMsg || isImporting) && (
        <div
          style={{
            backgroundColor: theme.elevatedBg,
            borderColor: theme.borderColor,
            color: theme.textPrimary,
          }}
          className="fixed bottom-5 right-5 z-40 max-w-xs rounded-xl border backdrop-blur-md px-4 py-2.5 text-xs font-medium shadow-xl"
        >
          {isImporting ? (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-3">
                <span>
                  {importProgress && importProgress.total > 0
                    ? `正在并发导入 (${importProgress.done}/${importProgress.total})`
                    : '正在快速扫描文件目录...'}
                </span>
                {importProgress && importProgress.total > 0 && (
                  <span className="font-mono-tabular text-[#6E5BFF]">
                    {Math.round((importProgress.done / importProgress.total) * 100)}%
                  </span>
                )}
              </div>
              {importProgress && importProgress.name && (
                <div style={{ color: theme.textMuted }} className="truncate text-[11px]">
                  {importProgress.name}
                </div>
              )}
              {importProgress && importProgress.total > 0 && (
                <div className="h-1 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-[#5B46F6] transition-all duration-150"
                    style={{
                      width: `${Math.max(4, Math.round((importProgress.done / importProgress.total) * 100))}%`,
                    }}
                  />
                </div>
              )}
            </div>
          ) : (
            toastMsg
          )}
        </div>
      )}

      {/* Modals & Reader */}
      <TagPickerModal
        isOpen={isTagPickerOpen}
        onClose={() => setIsTagPickerOpen(false)}
        items={activeLibraryItems}
        tagFilters={tagFilters}
        logic={logic}
        onToggleTag={handleToggleTag}
        onClearAll={handleClearFilters}
        onSavePreset={handleSavePreset}
      />

      <MangaEditModal
        key={editingItem?.id || 'none'}
        item={editingItem}
        libraries={libraries}
        onClose={() => setEditingItem(null)}
        onSave={handleSaveMetadata}
        onOpenLocalFolder={handleOpenLocalFolder}
      />

      <ClearDataModal
        isOpen={isClearModalOpen}
        libraries={libraries}
        activeLibraryId={activeLibraryId}
        libraryCounts={libraryCounts}
        onClose={() => setIsClearModalOpen(false)}
        onConfirmClearLibrary={handleConfirmClearLibrary}
        onConfirmClearAll={handleConfirmClearAllData}
      />

      {readingItem && (
        <MangaReader
          item={readingItem}
          settings={readingItemSettings}
          manualStitches={overrides[readingItem.id]?.manualStitches}
          pageBookmarks={overrides[readingItem.id]?.pageBookmarks}
          onUpdateSettings={handleUpdateReadingItemSettings}
          onUpdateManualStitches={handleUpdateManualStitches}
          onUpdatePageBookmarks={handleUpdatePageBookmarks}
          onSaveAsDefaultSettings={handleSaveAsDefaultReaderSettings}
          onProgressChange={handleReaderProgress}
          onOpenLocalFolder={handleOpenLocalFolder}
          onClose={() => setReadingItemId(null)}
        />
      )}
    </div>
  );
}
