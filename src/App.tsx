import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Ban,
  Check,
  CheckSquare,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileArchive,
  Filter,
  FolderPlus,
  Layers,
  LayoutGrid,
  List,
  Palette,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Terminal,
  Trash2,
  Upload,
  User,
  X,
} from 'lucide-react';
import { ClearDataModal } from './components/ClearDataModal';
import { MangaCard } from './components/MangaCard';
import { MangaEditModal } from './components/MangaEditModal';
import { MangaReader } from './components/MangaReader';
import { TagMatrixView } from './components/TagMatrixView';
import { TagPickerModal } from './components/TagPickerModal';
import { BUILTIN_PRESETS, buildDemoLibrary } from './data/demoLibrary';
import {
  AppBackgroundTheme,
  CompletionFilter,
  FilterLogic,
  FilterPreset,
  MangaItem,
  MangaUserOverride,
  ReaderSettings,
  SortOption,
  TagFilterState,
  ViewMode,
} from './types/manga';
import {
  clearAllDataStore,
  ensureDataWorkspace,
  exportJsonAndCoversZip,
  loadPersistedRecords,
  persistLibraryRecords,
  removePersistedCovers,
} from './utils/dataStore';
import {
  isTauriEnv,
  pickTauriArchivesAndScan,
  pickTauriFolderAndScan,
  rehydrateStoredRecords,
  scanBrowserFileList,
  scanDirectoryHandle,
  scanDroppedItems,
  scanTauriPaths,
} from './utils/localScanner';
import {
  clearAllLocalStorageData,
  loadAppTheme,
  loadCardWidth,
  loadCustomPresets,
  loadDeletedIds,
  loadOverrides,
  loadReaderSettings,
  loadShowDemo,
  saveAllOverrides,
  saveAppTheme,
  saveCardWidth,
  saveCustomPresets,
  saveDeletedIds,
  saveOverride,
  saveReaderSettings,
  saveShowDemo,
} from './utils/storage';
import { APP_THEMES, getThemeConfig } from './utils/themes';
import { sanitizeCoverFileName } from './utils/webpCover';

type ActiveTab = 'gallery' | 'matrix';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('gallery');
  const [demoItems] = useState<MangaItem[]>(() => buildDemoLibrary());
  const [localItems, setLocalItems] = useState<MangaItem[]>([]);
  const [showDemo, setShowDemo] = useState<boolean>(() => loadShowDemo());
  const [deletedIds, setDeletedIds] = useState<string[]>(() => loadDeletedIds());

  const [overrides, setOverrides] = useState<Record<string, MangaUserOverride>>(() => loadOverrides());
  const [customPresets, setCustomPresets] = useState<FilterPreset[]>(() => loadCustomPresets());
  const [readerSettings, setReaderSettings] = useState<ReaderSettings>(() => loadReaderSettings());
  const [appThemeId, setAppThemeId] = useState<AppBackgroundTheme>(() => loadAppTheme());
  const [cardWidth, setCardWidth] = useState<number>(() => loadCardWidth());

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
  const [isThemeMenuOpen, setIsThemeMenuOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MangaItem | null>(null);
  const [readingItemId, setReadingItemId] = useState<string | null>(null);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const archiveInputRef = useRef<HTMLInputElement | null>(null);
  const hasHydratedRef = useRef(false);

  const theme = useMemo(() => getThemeConfig(appThemeId), [appThemeId]);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
  }, []);

  useEffect(() => {
    if (!toastMsg) return;
    const timer = window.setTimeout(() => setToastMsg(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toastMsg]);

  const mergeLocalItems = useCallback((incoming: MangaItem[]) => {
    if (incoming.length === 0) return;
    setLocalItems((prev) => {
      const map = new Map<string, MangaItem>();
      for (const item of prev) map.set(item.id, item);
      for (const item of incoming) map.set(item.id, item);
      return Array.from(map.values());
    });
    // Ensure newly imported items are not blocked by previous deletions
    setDeletedIds((prev) => {
      const incomingSet = new Set(incoming.map((i) => i.id));
      const next = prev.filter((id) => !incomingSet.has(id));
      if (next.length !== prev.length) saveDeletedIds(next);
      return next;
    });
  }, []);

  // Load persisted data/manga_library.json & WebP covers on startup
  useEffect(() => {
    let cancelled = false;
    (async () => {
      await ensureDataWorkspace();
      const stored = await loadPersistedRecords();
      if (!cancelled && stored.length > 0) {
        const rehydrated = await rehydrateStoredRecords(stored);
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

  // Register Tauri native drag-and-drop listener so Explorer drag-drop works in EXE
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
            try {
              const items = await scanTauriPaths(paths);
              if (items.length > 0) {
                mergeLocalItems(items);
                showToast(`已拖放导入 ${items.length} 部漫画（封面已压缩为 WebP）`);
              } else {
                showToast('拖放内容中未检测到图片文件夹或 ZIP/CBZ 压缩包');
              }
            } catch (err) {
              console.error(err);
              showToast('解析拖放路径失败');
            } finally {
              setIsImporting(false);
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

  // Combined library with user overrides and deletions applied
  const allItems = useMemo(() => {
    const deletedSet = new Set(deletedIds);
    const base = showDemo ? [...localItems, ...demoItems] : [...localItems];
    return base
      .filter((item) => !deletedSet.has(item.id))
      .map((item) => {
        const ov = overrides[item.id];
        if (!ov) return item;
        const pageCount = item.pageCount;
        const lastReadPage = ov.lastReadPage ?? item.lastReadPage;
        const isCompleted =
          ov.isCompleted ?? item.isCompleted ?? (pageCount > 0 && lastReadPage >= pageCount - 1);
        return {
          ...item,
          title: ov.title ?? item.title,
          author: ov.author ?? item.author,
          language: ov.language ?? item.language,
          rating: ov.rating ?? item.rating,
          likes: ov.likes ?? item.likes,
          tags: ov.tags ?? item.tags,
          lastReadPage,
          isCompleted,
          isFavorite: ov.isFavorite ?? item.isFavorite,
        };
      });
  }, [localItems, demoItems, showDemo, deletedIds, overrides]);

  // Persist JSON metadata whenever localItems or overrides change
  useEffect(() => {
    if (!hasHydratedRef.current) return;
    const localWithOverrides = localItems.map((item) => {
      const ov = overrides[item.id];
      if (!ov) return item;
      return {
        ...item,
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
    persistLibraryRecords(localWithOverrides);
  }, [localItems, overrides]);

  // Unique authors with counts
  const authorOptions = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of allItems) {
      map.set(item.author, (map.get(item.author) || 0) + 1);
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [allItems]);

  // Filtered & Sorted items
  const filteredItems = useMemo(() => {
    const includeTags = Object.entries(tagFilters)
      .filter(([, s]) => s === 'include')
      .map(([t]) => t);
    const excludeTags = Object.entries(tagFilters)
      .filter(([, s]) => s === 'exclude')
      .map(([t]) => t);

    const q = searchQuery.trim().toLowerCase();

    const matched = allItems.filter((item) => {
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
  }, [allItems, selectedAuthor, completionFilter, tagFilters, searchQuery, logic, sortBy]);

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

  // Handlers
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
      const target = allItems.find((i) => i.id === id);
      if (!target) return;
      const nextFav = !target.isFavorite;
      const nextLikes = nextFav ? target.likes + 1 : Math.max(0, target.likes - 1);
      setOverrides(saveOverride(id, { isFavorite: nextFav, likes: nextLikes }));
    },
    [allItems]
  );

  const handleSaveMetadata = useCallback(
    (id: string, patch: MangaUserOverride) => {
      setOverrides(saveOverride(id, patch));
      showToast('已保存作品信息与标签，并同步到 data JSON');
    },
    [showToast]
  );

  const handleReaderProgress = useCallback((id: string, pageIndex: number, isCompleted: boolean) => {
    setOverrides((prev) => {
      const existing = prev[id];
      const nextCompleted = Boolean(existing?.isCompleted || isCompleted);
      if (existing?.lastReadPage === pageIndex && existing?.isCompleted === nextCompleted) {
        return prev;
      }
      return saveOverride(id, { lastReadPage: pageIndex, isCompleted: nextCompleted });
    });
  }, []);

  const handleUpdateReaderSettings = useCallback((next: ReaderSettings) => {
    setReaderSettings(next);
    saveReaderSettings(next);
  }, []);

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

      setLocalItems((prev) => prev.filter((item) => !idSet.has(item.id)));

      const demoIds = idsToDelete.filter((id) => id.startsWith('demo_'));
      if (demoIds.length > 0) {
        setDeletedIds((prev) => {
          const next = Array.from(new Set([...prev, ...demoIds]));
          saveDeletedIds(next);
          return next;
        });
      }

      // Remove overrides for deleted items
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

      await removePersistedCovers(coversToRemove);
      showToast(`已删除 ${idsToDelete.length} 条漫画记录`);
    },
    [localItems, showToast]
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

  // 5-confirmation wipe all data
  const handleConfirmClearAllData = useCallback(async () => {
    setLocalItems([]);
    setOverrides({});
    setCustomPresets([]);
    setDeletedIds([]);
    setSelectedIds(new Set());
    setSelectionMode(false);
    setTagFilters({});
    setSelectedAuthor('ALL');
    setCompletionFilter('all');
    setSearchQuery('');
    setShowDemo(true);
    clearAllLocalStorageData();
    await clearAllDataStore();
    showToast('已彻底清空全部漫画记录、data JSON 与封面缓存');
  }, [showToast]);

  // Export JSON + WebP Covers
  const handleExportData = useCallback(async () => {
    const targetItems = allItems;
    if (targetItems.length === 0) {
      showToast('当前没有可导出的漫画记录');
      return;
    }
    try {
      const exportedCoverCount = await exportJsonAndCoversZip(targetItems);
      if (exportedCoverCount >= 0) {
        showToast(`已导出 ${targetItems.length} 条 JSON 记录与 ${exportedCoverCount} 张 WebP 封面`);
      }
    } catch (err) {
      console.error('Export failed:', err);
      showToast('导出数据时发生错误');
    }
  }, [allItems, showToast]);

  // Import Folder
  const handleImportFolder = async () => {
    if (isTauriEnv()) {
      setIsImporting(true);
      try {
        const { paths, items } = await pickTauriFolderAndScan();
        if (items.length > 0) {
          mergeLocalItems(items);
          showToast(`已扫描导入 ${items.length} 部漫画，封面已保存为 WebP`);
        } else if (paths.length > 0) {
          showToast('所选文件夹内未检测到图片或 ZIP/CBZ 压缩包');
        }
      } catch (err) {
        console.error(err);
        showToast('读取本地文件夹失败');
      } finally {
        setIsImporting(false);
      }
      return;
    }

    if ('showDirectoryPicker' in window) {
      try {
        // @ts-expect-error showDirectoryPicker supported in Chromium
        const dirHandle: FileSystemDirectoryHandle = await window.showDirectoryPicker({ mode: 'read' });
        setIsImporting(true);
        const items = await scanDirectoryHandle(dirHandle);
        if (items.length > 0) {
          mergeLocalItems(items);
          showToast(`成功导入 ${items.length} 部本地漫画，封面已转为 WebP`);
        } else {
          showToast('未在该目录中找到图片或 ZIP/CBZ 压缩包');
        }
        setIsImporting(false);
        return;
      } catch (err) {
        setIsImporting(false);
        if (err instanceof DOMException && err.name === 'AbortError') return;
      }
    }

    folderInputRef.current?.click();
  };

  // Import Archive (.zip / .cbz)
  const handleImportArchives = async () => {
    if (isTauriEnv()) {
      setIsImporting(true);
      try {
        const { paths, items } = await pickTauriArchivesAndScan();
        if (items.length > 0) {
          mergeLocalItems(items);
          showToast(`成功导入 ${items.length} 部压缩包漫画，封面已保存为 WebP`);
        } else if (paths.length > 0) {
          showToast('所选压缩包内未包含可读取的图片');
        }
      } catch (err) {
        console.error(err);
        showToast('读取压缩包失败');
      } finally {
        setIsImporting(false);
      }
      return;
    }

    archiveInputRef.current?.click();
  };

  const handleBrowserInputFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setIsImporting(true);
    try {
      const items = await scanBrowserFileList(files);
      if (items.length > 0) {
        mergeLocalItems(items);
        showToast(`成功导入 ${items.length} 部本地漫画，封面已转为 WebP`);
      } else {
        showToast('未检测到图片文件或 ZIP/CBZ 压缩包');
      }
    } catch (err) {
      console.error(err);
      showToast('导入文件时发生错误');
    } finally {
      setIsImporting(false);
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
    if (isTauriEnv()) return; // handled natively via onDragDropEvent
    if (!e.dataTransfer) return;

    setIsImporting(true);
    try {
      const items = await scanDroppedItems(e.dataTransfer);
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
    }
  };

  const readingItem = useMemo(
    () => (readingItemId ? allItems.find((i) => i.id === readingItemId) || null : null),
    [readingItemId, allItems]
  );

  const allPresets = useMemo(() => [...BUILTIN_PRESETS, ...customPresets], [customPresets]);

  const completedCount = useMemo(() => allItems.filter((i) => i.isCompleted).length, [allItems]);

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      style={{ backgroundColor: theme.canvasBg }}
      className="min-h-screen text-slate-100 flex flex-col transition-colors duration-200"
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
        ref={archiveInputRef}
        type="file"
        accept=".zip,.cbz"
        multiple
        onChange={handleBrowserInputFiles}
        className="hidden"
      />

      {/* Top Navigation Bar */}
      <header
        style={{ backgroundColor: `${theme.canvasBg}f2`, borderColor: theme.borderColor }}
        className="sticky top-0 z-30 border-b backdrop-blur-md"
      >
        <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-4 px-5 py-3">
          {/* Brand + Nav */}
          <div className="flex items-center gap-8 min-w-0">
            <div className="flex items-center gap-3 shrink-0">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#6F58FF] to-[#4F39E8] shadow-md shadow-[#5B46F6]/25">
                <Layers className="h-5 w-5 text-white" />
              </div>
              <div>
                <div className="text-[17px] font-bold tracking-tight text-white leading-tight whitespace-nowrap">
                  MangaFilterPro
                </div>
                <div className="text-[11px] text-slate-400 whitespace-nowrap">
                  本地漫画阅读器 & 多标签筛选
                </div>
              </div>
            </div>

            <nav className="flex items-center gap-6">
              <button
                type="button"
                onClick={() => setActiveTab('gallery')}
                className={`relative py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'gallery' ? 'text-[#8C7BFF]' : 'text-slate-300 hover:text-white'
                }`}
              >
                本地漫画画廊
                {activeTab === 'gallery' && (
                  <span className="absolute inset-x-0 -bottom-[13px] h-0.5 bg-[#6E5BFF]" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('matrix')}
                className={`relative inline-flex items-center gap-1.5 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'matrix' ? 'text-[#8C7BFF]' : 'text-slate-300 hover:text-white'
                }`}
              >
                <Filter className="h-3.5 w-3.5" />
                标签矩阵
                {activeTab === 'matrix' && (
                  <span className="absolute inset-x-0 -bottom-[13px] h-0.5 bg-[#6E5BFF]" />
                )}
              </button>
            </nav>
          </div>

          {/* Right Import & Filter Actions (Removed unused EXE guide button) */}
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="relative">
              <button
                type="button"
                onClick={() => setIsThemeMenuOpen((v) => !v)}
                style={{ backgroundColor: theme.elevatedBg, borderColor: theme.borderColor }}
                className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium text-slate-200 hover:border-[#5B46F6]/70 hover:text-white transition-colors whitespace-nowrap"
                title="切换界面背景"
              >
                <Palette className="h-3.5 w-3.5 text-indigo-400" />
                <span className="hidden md:inline">{theme.name}</span>
              </button>

              {isThemeMenuOpen && (
                <div
                  style={{ backgroundColor: theme.surfaceBg, borderColor: theme.borderColor }}
                  className="absolute right-0 top-11 z-40 w-44 rounded-xl border p-2 shadow-2xl space-y-1"
                >
                  {APP_THEMES.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setAppThemeId(t.id);
                        saveAppTheme(t.id);
                        setIsThemeMenuOpen(false);
                      }}
                      className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium transition-colors ${
                        appThemeId === t.id
                          ? 'bg-[#5B46F6]/25 text-white'
                          : 'text-slate-300 hover:bg-white/5 hover:text-white'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <span
                          className="h-3.5 w-3.5 rounded-full border border-white/25"
                          style={{ backgroundColor: t.previewHex }}
                        />
                        {t.name}
                      </span>
                      {appThemeId === t.id && <Check className="h-3.5 w-3.5 text-indigo-300" />}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleImportFolder}
              disabled={isImporting}
              style={{ backgroundColor: theme.elevatedBg, borderColor: theme.borderColor }}
              className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium text-slate-200 hover:border-[#5B46F6]/70 hover:text-white transition-colors whitespace-nowrap"
            >
              <FolderPlus className="h-3.5 w-3.5 text-indigo-400" />
              <span className="hidden sm:inline">导入文件夹</span>
            </button>

            <button
              type="button"
              onClick={handleImportArchives}
              disabled={isImporting}
              style={{ backgroundColor: theme.elevatedBg, borderColor: theme.borderColor }}
              className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium text-slate-200 hover:border-[#5B46F6]/70 hover:text-white transition-colors whitespace-nowrap"
            >
              <FileArchive className="h-3.5 w-3.5 text-indigo-400" />
              <span className="hidden sm:inline">导入压缩包</span>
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
        {activeTab === 'matrix' ? (
          <TagMatrixView
            items={allItems}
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
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-400/90 mr-1 whitespace-nowrap">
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
                            : { backgroundColor: theme.surfaceBg, borderColor: theme.borderColor }
                        }
                        className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                          active
                            ? 'border-[#5B46F6] bg-[#5B46F6]/25 text-white'
                            : 'text-slate-300 hover:border-[#374263] hover:text-white'
                        } ${!preset.isBuiltIn ? 'pr-7' : ''}`}
                      >
                        {preset.name}
                      </button>
                      {!preset.isBuiltIn && (
                        <button
                          type="button"
                          onClick={() => handleDeleteCustomPreset(preset.id)}
                          title="删除自定义组合"
                          className="absolute right-1.5 rounded p-0.5 text-slate-500 hover:text-rose-400"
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
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="搜索漫画标题、画师、关键词..."
                  style={{ backgroundColor: theme.surfaceBg, borderColor: theme.borderColor }}
                  className="w-full rounded-lg border py-2 pl-9 pr-8 text-xs text-slate-100 placeholder-slate-500 focus:border-[#5B46F6] focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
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
                      className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                        logic === 'AND' ? 'bg-[#5B46F6] text-white' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      AND 且 (全部包含)
                    </button>
                    <button
                      type="button"
                      onClick={() => setLogic('OR')}
                      className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                        logic === 'OR' ? 'bg-[#5B46F6] text-white' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      OR 或 (满足其一)
                    </button>
                  </div>

                  {/* Author Filter Dropdown */}
                  <div className="relative inline-flex items-center">
                    <User className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-400" />
                    <select
                      value={selectedAuthor}
                      onChange={(e) => setSelectedAuthor(e.target.value)}
                      style={{ backgroundColor: theme.canvasBg, borderColor: theme.borderColor }}
                      className="rounded-lg border py-1.5 pl-8 pr-7 text-xs text-slate-200 focus:border-[#5B46F6] focus:outline-none"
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
                        className={`rounded-md px-2.5 py-1 font-medium transition-colors whitespace-nowrap ${
                          completionFilter === key
                            ? key === 'completed'
                              ? 'bg-emerald-600 text-white'
                              : 'bg-[#5B46F6] text-white'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  {/* Filtered Count Readout */}
                  <div className="text-xs text-slate-400">
                    已筛选{' '}
                    <span className="font-mono-tabular text-sm font-bold text-white">{filteredItems.length}</span>{' '}
                    / <span className="font-mono-tabular">{allItems.length}</span> 部
                  </div>
                </div>

                {/* Right Controls */}
                <div className="flex flex-wrap items-center gap-2">
                  {localItems.length > 0 && (
                    <button
                      type="button"
                      onClick={handleToggleShowDemo}
                      style={{ backgroundColor: theme.elevatedBg, borderColor: theme.borderColor }}
                      className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white whitespace-nowrap"
                    >
                      {showDemo ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      {showDemo ? '仅看本地导入' : '显示示例画廊'}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setShowSyntaxBar((v) => !v)}
                    style={
                      showSyntaxBar
                        ? undefined
                        : { backgroundColor: theme.elevatedBg, borderColor: theme.borderColor }
                    }
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      showSyntaxBar
                        ? 'border-[#5B46F6] bg-[#5B46F6]/20 text-indigo-200'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Terminal className="h-3.5 w-3.5" />
                    检索语法
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsTagPickerOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#4E3DE2]/70 bg-[#5B46F6]/15 px-3 py-1.5 text-xs font-medium text-indigo-200 hover:bg-[#5B46F6]/30 hover:text-white transition-colors whitespace-nowrap"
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
                  <code className="overflow-x-auto font-mono text-xs text-indigo-300 whitespace-nowrap">
                    {querySyntaxString}
                  </code>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(querySyntaxString).catch(() => {});
                      setSyntaxCopied(true);
                      setTimeout(() => setSyntaxCopied(false), 1800);
                    }}
                    className="inline-flex shrink-0 items-center gap-1 rounded bg-[#181F33] px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-[#232D49]"
                  >
                    {syntaxCopied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                    {syntaxCopied ? '已复制' : '复制'}
                  </button>
                </div>
              )}

              {/* Active Tag Filters Row */}
              <div className="border-t border-white/10 pt-3">
                {activeFilterCount === 0 ? (
                  <p className="text-xs text-slate-400">
                    当前未应用标签筛选。支持直接拖放本地文件夹或 ZIP / CBZ 压缩包到窗口导入；封面将自动转换为同尺寸小体积 WebP 保存在 data/covers 中。
                  </p>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    {selectedAuthor !== 'ALL' && (
                      <span className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-400/60 bg-indigo-500/20 px-2.5 py-1 text-xs font-medium text-indigo-200">
                        <User className="h-3 w-3" />
                        作者: {selectedAuthor}
                        <button
                          type="button"
                          onClick={() => setSelectedAuthor('ALL')}
                          className="ml-0.5 text-slate-300 hover:text-white"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    )}

                    {completionFilter !== 'all' && (
                      <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/60 bg-emerald-500/20 px-2.5 py-1 text-xs font-medium text-emerald-200">
                        状态: {completionFilter === 'completed' ? '已看完' : completionFilter === 'reading' ? '在读' : '未读'}
                        <button
                          type="button"
                          onClick={() => setCompletionFilter('all')}
                          className="ml-0.5 text-slate-300 hover:text-white"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    )}

                    {Object.entries(tagFilters).map(([tag, state]) => (
                      <span
                        key={tag}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium ${
                          state === 'include'
                            ? 'border-[#5B46F6] bg-[#5B46F6]/20 text-indigo-200'
                            : 'border-rose-500/60 bg-rose-500/15 text-rose-300'
                        }`}
                      >
                        {state === 'include' ? <Check className="h-3 w-3" /> : <Ban className="h-3 w-3" />}
                        {state === 'exclude' ? `排除: ${tag}` : tag}
                        <button
                          type="button"
                          onClick={() => handleToggleTag(tag, state)}
                          className="ml-0.5 text-slate-400 hover:text-white"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}

                    <button
                      type="button"
                      onClick={handleClearFilters}
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-slate-400 hover:text-white"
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
              {/* Sort Controls (with Added Order) */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs text-slate-400 mr-1 whitespace-nowrap">排序：</span>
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
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      sortBy === key
                        ? 'border border-[#5B46F6]/60 bg-[#5B46F6]/20 text-indigo-200'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* Right Utilities: Card Size, Batch Select, Export JSON+Covers, Clear Data, View Toggle */}
              <div className="flex flex-wrap items-center gap-2.5">
                {/* Custom Card Size Slider */}
                {viewMode === 'grid' && (
                  <div
                    style={{ backgroundColor: theme.canvasBg, borderColor: theme.borderColor }}
                    className="hidden sm:flex items-center gap-2 rounded-lg border px-2.5 py-1"
                    title="自定义卡片宽度尺寸"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5 text-slate-400" />
                    <span className="text-[11px] text-slate-400 whitespace-nowrap">卡片尺寸</span>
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
                    <span className="w-10 text-right font-mono-tabular text-[11px] text-slate-300">
                      {cardWidth}px
                    </span>
                  </div>
                )}

                {/* Batch Select / Delete */}
                <button
                  type="button"
                  onClick={() => {
                    setSelectionMode((v) => !v);
                    setSelectedIds(new Set());
                  }}
                  style={
                    selectionMode
                      ? undefined
                      : { backgroundColor: theme.elevatedBg, borderColor: theme.borderColor }
                  }
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    selectionMode
                      ? 'border-[#5B46F6] bg-[#5B46F6]/25 text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <CheckSquare className="h-3.5 w-3.5" />
                  {selectionMode ? '退出多选' : '批量删除'}
                </button>

                {/* One-click Export JSON + WebP Covers */}
                <button
                  type="button"
                  onClick={handleExportData}
                  style={{ backgroundColor: theme.elevatedBg, borderColor: theme.borderColor }}
                  className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium text-emerald-300 hover:border-emerald-500/50 hover:text-emerald-200 transition-colors whitespace-nowrap"
                  title="一键导出 data/manga_library.json 与 data/covers/*.webp 封面包"
                >
                  <Download className="h-3.5 w-3.5" />
                  导出 JSON 和封面
                </button>

                {/* 5-Confirm Clear All Data */}
                <button
                  type="button"
                  onClick={() => setIsClearModalOpen(true)}
                  style={{ backgroundColor: theme.elevatedBg, borderColor: theme.borderColor }}
                  className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium text-rose-400 hover:border-rose-500/60 hover:text-rose-300 transition-colors whitespace-nowrap"
                  title="清空全部数据（需连续点击 5 次确认）"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  清空数据
                </button>

                {/* Grid / List View Switch */}
                <div
                  style={{ backgroundColor: theme.canvasBg, borderColor: theme.borderColor }}
                  className="inline-flex items-center rounded-lg border p-0.5"
                >
                  <button
                    type="button"
                    onClick={() => setViewMode('grid')}
                    title="画廊网格视图"
                    className={`rounded-md p-1.5 transition-colors ${
                      viewMode === 'grid' ? 'bg-[#5B46F6] text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <LayoutGrid className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('list')}
                    title="列表视图"
                    className={`rounded-md p-1.5 transition-colors ${
                      viewMode === 'list' ? 'bg-[#5B46F6] text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <List className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </section>

            {/* Batch Selection Bar */}
            {selectionMode && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#5B46F6]/60 bg-[#5B46F6]/15 px-4 py-2.5">
                <div className="text-xs font-medium text-indigo-100">
                  已勾选 <span className="font-mono-tabular font-bold text-white">{selectedIds.size}</span> 部作品
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedIds(new Set(filteredItems.map((i) => i.id)))}
                    className="rounded-lg border border-white/15 bg-black/30 px-3 py-1.5 text-xs text-slate-200 hover:text-white"
                  >
                    全选当前 ({filteredItems.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedIds(new Set())}
                    className="rounded-lg border border-white/15 bg-black/30 px-3 py-1.5 text-xs text-slate-200 hover:text-white"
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
                <p className="text-base font-semibold text-slate-200">没有符合当前筛选条件的作品</p>
                <p className="mt-1.5 text-xs text-slate-400">
                  尝试调整作者、阅读状态或标签条件，或直接拖放本地漫画文件夹与 ZIP/CBZ 压缩包到此窗口
                </p>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={handleClearFilters}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-4 py-2 text-xs font-medium text-slate-200 hover:text-white"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    重置全部筛选
                  </button>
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
            ) : viewMode === 'grid' ? (
              <div
                className="grid gap-4"
                style={{
                  gridTemplateColumns: `repeat(auto-fill, minmax(${cardWidth}px, 1fr))`,
                }}
              >
                {filteredItems.map((item) => (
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
                  />
                ))}
              </div>
            ) : (
              <div className="space-y-3">
                {filteredItems.map((item) => (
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
                  />
                ))}
              </div>
            )}
          </>
        )}
      </main>

      {/* Drag & Drop Overlay */}
      {isDraggingOver && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0D14]/85 backdrop-blur-sm p-6">
          <div className="flex max-w-md flex-col items-center rounded-2xl border-2 border-dashed border-[#6E5BFF] bg-[#131828] px-10 py-12 text-center shadow-2xl">
            <Upload className="h-12 w-12 text-[#8C7BFF]" />
            <h3 className="mt-4 text-lg font-semibold text-white">松开即可导入本地漫画</h3>
            <p className="mt-2 text-xs text-slate-400">
              自动递归识别图片文件夹及 ZIP / CBZ 压缩包，并将封面转为同尺寸 WebP 保存
            </p>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {(toastMsg || isImporting) && (
        <div className="fixed bottom-5 right-5 z-40 rounded-xl border border-white/15 bg-[#151A2B]/95 backdrop-blur-md px-4 py-2.5 text-xs font-medium text-slate-100 shadow-xl">
          {isImporting ? '正在扫描并转换 WebP 封面...' : toastMsg}
        </div>
      )}

      {/* Modals & Reader */}
      <TagPickerModal
        isOpen={isTagPickerOpen}
        onClose={() => setIsTagPickerOpen(false)}
        items={allItems}
        tagFilters={tagFilters}
        logic={logic}
        onToggleTag={handleToggleTag}
        onClearAll={handleClearFilters}
        onSavePreset={handleSavePreset}
      />

      <MangaEditModal
        key={editingItem?.id || 'none'}
        item={editingItem}
        onClose={() => setEditingItem(null)}
        onSave={handleSaveMetadata}
      />

      <ClearDataModal
        isOpen={isClearModalOpen}
        onClose={() => setIsClearModalOpen(false)}
        onConfirmClearAll={handleConfirmClearAllData}
      />

      {readingItem && (
        <MangaReader
          item={readingItem}
          settings={readerSettings}
          onUpdateSettings={handleUpdateReaderSettings}
          onProgressChange={handleReaderProgress}
          onClose={() => setReadingItemId(null)}
        />
      )}
    </div>
  );
}
