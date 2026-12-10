import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Ban,
  Check,
  Copy,
  Eye,
  EyeOff,
  FileArchive,
  Filter,
  FolderPlus,
  Layers,
  LayoutGrid,
  List,
  MonitorDown,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Terminal,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { MangaCard } from './components/MangaCard';
import { MangaEditModal } from './components/MangaEditModal';
import { MangaReader } from './components/MangaReader';
import { TagMatrixView } from './components/TagMatrixView';
import { TagPickerModal } from './components/TagPickerModal';
import { TauriBuildGuideModal } from './components/TauriBuildGuideModal';
import { BUILTIN_PRESETS, buildDemoLibrary } from './data/demoLibrary';
import {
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
  isTauriEnv,
  pickTauriArchivesAndScan,
  pickTauriFolderAndScan,
  scanBrowserFileList,
  scanDirectoryHandle,
  scanDroppedItems,
  scanTauriPaths,
} from './utils/localScanner';
import {
  loadCustomPresets,
  loadOverrides,
  loadReaderSettings,
  loadShowDemo,
  loadTauriSavedPaths,
  saveCustomPresets,
  saveOverride,
  saveReaderSettings,
  saveShowDemo,
  saveTauriSavedPaths,
} from './utils/storage';

type ActiveTab = 'gallery' | 'matrix';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('gallery');
  const [demoItems] = useState<MangaItem[]>(() => buildDemoLibrary());
  const [localItems, setLocalItems] = useState<MangaItem[]>([]);
  const [showDemo, setShowDemo] = useState<boolean>(() => loadShowDemo());

  const [overrides, setOverrides] = useState<Record<string, MangaUserOverride>>(() => loadOverrides());
  const [customPresets, setCustomPresets] = useState<FilterPreset[]>(() => loadCustomPresets());
  const [readerSettings, setReaderSettings] = useState<ReaderSettings>(() => loadReaderSettings());

  // Filter & Sort states
  const [searchQuery, setSearchQuery] = useState('');
  const [logic, setLogic] = useState<FilterLogic>('AND');
  const [tagFilters, setTagFilters] = useState<Record<string, TagFilterState>>({});
  const [activePresetId, setActivePresetId] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<SortOption>('likes');
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [showSyntaxBar, setShowSyntaxBar] = useState(false);
  const [syntaxCopied, setSyntaxCopied] = useState(false);

  // Modals & Overlays
  const [isTagPickerOpen, setIsTagPickerOpen] = useState(false);
  const [isTauriGuideOpen, setIsTauriGuideOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MangaItem | null>(null);
  const [readingItemId, setReadingItemId] = useState<string | null>(null);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const archiveInputRef = useRef<HTMLInputElement | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
  }, []);

  useEffect(() => {
    if (!toastMsg) return;
    const timer = window.setTimeout(() => setToastMsg(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toastMsg]);

  // Auto-restore Tauri saved folders on startup
  useEffect(() => {
    if (!isTauriEnv()) return;
    const saved = loadTauriSavedPaths();
    if (saved.length === 0) return;
    setIsImporting(true);
    scanTauriPaths(saved)
      .then((items) => {
        if (items.length > 0) {
          setLocalItems(items);
        }
      })
      .finally(() => setIsImporting(false));
  }, []);

  const mergeLocalItems = useCallback((incoming: MangaItem[]) => {
    if (incoming.length === 0) return;
    setLocalItems((prev) => {
      const map = new Map<string, MangaItem>();
      for (const item of prev) map.set(item.id, item);
      for (const item of incoming) map.set(item.id, item);
      return Array.from(map.values());
    });
  }, []);

  // Combined library with user overrides applied
  const allItems = useMemo(() => {
    const raw = showDemo ? [...localItems, ...demoItems] : [...localItems];
    return raw.map((item) => {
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
        isFavorite: ov.isFavorite ?? item.isFavorite,
      };
    });
  }, [localItems, demoItems, showDemo, overrides]);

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
        case 'recent':
          return b.addedAt - a.addedAt;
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
  }, [allItems, tagFilters, searchQuery, logic, sortBy]);

  const activeFilterCount = Object.keys(tagFilters).length;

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
    if (excludes.length > 0) {
      parts.push(excludes.join(' '));
    }
    if (searchQuery.trim()) {
      parts.push(`"${searchQuery.trim()}"`);
    }
    return parts.length > 0 ? parts.join(' ') : '* (当前显示全部收录作品)';
  }, [tagFilters, logic, searchQuery]);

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
      showToast('已保存作品信息与标签修改');
    },
    [showToast]
  );

  const handleReaderProgress = useCallback((id: string, pageIndex: number) => {
    setOverrides((prev) => {
      if (prev[id]?.lastReadPage === pageIndex) return prev;
      return saveOverride(id, { lastReadPage: pageIndex });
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

  // Import Folder
  const handleImportFolder = async () => {
    if (isTauriEnv()) {
      setIsImporting(true);
      try {
        const { paths, items } = await pickTauriFolderAndScan();
        if (paths.length > 0) {
          const existing = loadTauriSavedPaths();
          saveTauriSavedPaths([...existing, ...paths]);
        }
        if (items.length > 0) {
          mergeLocalItems(items);
          showToast(`成功扫描并导入 ${items.length} 部本地漫画`);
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

    // Browser File System Access API
    if ('showDirectoryPicker' in window) {
      try {
        // @ts-expect-error showDirectoryPicker supported in Chromium browsers
        const dirHandle: FileSystemDirectoryHandle = await window.showDirectoryPicker({ mode: 'read' });
        setIsImporting(true);
        const items = await scanDirectoryHandle(dirHandle);
        if (items.length > 0) {
          mergeLocalItems(items);
          showToast(`成功导入 ${items.length} 部本地漫画（文件夹/压缩包）`);
        } else {
          showToast('未在该目录中找到图片或 ZIP/CBZ 压缩包');
        }
        setIsImporting(false);
        return;
      } catch (err) {
        setIsImporting(false);
        // If user cancelled picker, do not fallback
        if (err instanceof DOMException && err.name === 'AbortError') return;
        // Otherwise (e.g. iframe security restriction) fallback to webkitdirectory input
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
        if (paths.length > 0) {
          const existing = loadTauriSavedPaths();
          saveTauriSavedPaths([...existing, ...paths]);
        }
        if (items.length > 0) {
          mergeLocalItems(items);
          showToast(`成功导入 ${items.length} 部压缩包漫画`);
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
        showToast(`成功导入 ${items.length} 部本地漫画`);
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

  // Drag & Drop handlers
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

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className="min-h-screen bg-[#0B0D14] text-slate-100 flex flex-col"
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
      <header className="sticky top-0 z-30 border-b border-[#181E30] bg-[#0B0D14]/95 backdrop-blur-md">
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

          {/* Right Import & Filter Actions */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleImportFolder}
              disabled={isImporting}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#242C42] bg-[#131827] px-3 py-2 text-xs font-medium text-slate-200 hover:border-[#5B46F6]/70 hover:text-white transition-colors whitespace-nowrap"
            >
              <FolderPlus className="h-3.5 w-3.5 text-indigo-400" />
              <span className="hidden sm:inline">导入文件夹</span>
            </button>

            <button
              type="button"
              onClick={handleImportArchives}
              disabled={isImporting}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#242C42] bg-[#131827] px-3 py-2 text-xs font-medium text-slate-200 hover:border-[#5B46F6]/70 hover:text-white transition-colors whitespace-nowrap"
            >
              <FileArchive className="h-3.5 w-3.5 text-indigo-400" />
              <span className="hidden sm:inline">导入压缩包</span>
            </button>

            <button
              type="button"
              onClick={() => setIsTauriGuideOpen(true)}
              title="查看 GitHub 云端编译 Tauri 绿色 EXE 指南"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#242C42] bg-[#131827] px-3 py-2 text-xs font-medium text-slate-300 hover:border-[#5B46F6]/70 hover:text-white transition-colors whitespace-nowrap"
            >
              <MonitorDown className="h-3.5 w-3.5 text-emerald-400" />
              <span className="hidden lg:inline">云端编译 EXE</span>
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
                        className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                          active
                            ? 'border-[#5B46F6] bg-[#5B46F6]/25 text-white'
                            : 'border-[#22283B] bg-[#131725] text-slate-300 hover:border-[#374263] hover:text-white'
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
                  className="w-full rounded-lg border border-[#22283B] bg-[#111522] py-2 pl-9 pr-8 text-xs text-slate-100 placeholder-slate-500 focus:border-[#5B46F6] focus:outline-none"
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
            <section className="rounded-xl border border-[#1E2538] bg-[#111522] p-4 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-4">
                  {/* AND / OR Segmented Control */}
                  <div className="inline-flex items-center rounded-lg border border-[#242B40] bg-[#0B0E17] p-0.5">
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

                  {/* Filtered Count Readout */}
                  <div className="text-xs text-slate-400">
                    已筛选出{' '}
                    <span className="font-mono-tabular text-sm font-bold text-white">{filteredItems.length}</span>{' '}
                    / <span className="font-mono-tabular">{allItems.length}</span> 部作品
                    {localItems.length > 0 && (
                      <span className="ml-2 text-indigo-300">
                        （含本地导入 <span className="font-mono-tabular">{localItems.length}</span> 部）
                      </span>
                    )}
                  </div>
                </div>

                {/* Right Controls */}
                <div className="flex flex-wrap items-center gap-2">
                  {localItems.length > 0 && (
                    <button
                      type="button"
                      onClick={handleToggleShowDemo}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#252D43] bg-[#161B2B] px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white whitespace-nowrap"
                    >
                      {showDemo ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      {showDemo ? '仅看本地导入' : '显示示例画廊'}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setShowSyntaxBar((v) => !v)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      showSyntaxBar
                        ? 'border-[#5B46F6] bg-[#5B46F6]/20 text-indigo-200'
                        : 'border-[#252D43] bg-[#161B2B] text-slate-300 hover:text-white'
                    }`}
                  >
                    <Terminal className="h-3.5 w-3.5" />
                    查看/复制检索语法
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
                <div className="flex items-center justify-between gap-3 rounded-lg border border-[#242B3E] bg-[#0B0E17] px-3.5 py-2">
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
              <div className="border-t border-[#1A2033] pt-3">
                {activeFilterCount === 0 ? (
                  <p className="text-xs text-slate-400">
                    当前未应用任何标签筛选。点击上方推荐组合、卡片标签，或点击右侧「添加/管理标签」选择标签；支持直接拖放本地文件夹或 ZIP / CBZ 压缩包到窗口导入。
                  </p>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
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
                      清空
                    </button>
                  </div>
                )}
              </div>
            </section>

            {/* Sort & View Bar */}
            <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#1E2538] bg-[#111522] px-4 py-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-slate-400 mr-1 whitespace-nowrap">排序方式：</span>
                {(
                  [
                    ['likes', '最受喜爱'],
                    ['recent', '最新收录'],
                    ['rating', '最高评分'],
                    ['pages_desc', '页数最多'],
                    ['pages_asc', '页数最少'],
                  ] as Array<[SortOption, string]>
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSortBy(key)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      sortBy === key
                        ? 'border border-[#5B46F6]/60 bg-[#5B46F6]/20 text-indigo-200'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                {localItems.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setLocalItems([]);
                      if (isTauriEnv()) saveTauriSavedPaths([]);
                      if (!showDemo) {
                        setShowDemo(true);
                        saveShowDemo(true);
                      }
                      showToast('已清空本地导入列表');
                    }}
                    title="清空当前导入的本地目录"
                    className="inline-flex items-center gap-1 rounded-lg border border-[#242B3E] bg-[#161B2B] px-2.5 py-1.5 text-xs text-slate-400 hover:text-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    清空本地列表
                  </button>
                )}

                <div className="inline-flex items-center rounded-lg border border-[#242B40] bg-[#0B0E17] p-0.5">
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

            {/* Gallery Content */}
            {filteredItems.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#242C44] bg-[#101420] py-20 px-4 text-center">
                <p className="text-base font-semibold text-slate-200">没有符合当前筛选条件的作品</p>
                <p className="mt-1.5 text-xs text-slate-400">
                  尝试减少包含标签、切换到 OR 逻辑，或导入您本地的漫画文件夹与压缩包
                </p>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={handleClearFilters}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#2B344F] bg-[#171D30] px-4 py-2 text-xs font-medium text-slate-200 hover:text-white"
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
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                {filteredItems.map((item) => (
                  <MangaCard
                    key={item.id}
                    item={item}
                    viewMode="grid"
                    tagFilters={tagFilters}
                    onOpenReader={(m) => setReadingItemId(m.id)}
                    onToggleTag={handleToggleTag}
                    onToggleFavorite={handleToggleFavorite}
                    onEditMetadata={(m) => setEditingItem(m)}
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
                    onOpenReader={(m) => setReadingItemId(m.id)}
                    onToggleTag={handleToggleTag}
                    onToggleFavorite={handleToggleFavorite}
                    onEditMetadata={(m) => setEditingItem(m)}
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
              自动递归识别图片文件夹及 ZIP / CBZ 漫画压缩包
            </p>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {(toastMsg || isImporting) && (
        <div className="fixed bottom-5 right-5 z-40 rounded-xl border border-[#2B334D] bg-[#151A2B]/95 backdrop-blur-md px-4 py-2.5 text-xs font-medium text-slate-100 shadow-xl">
          {isImporting ? '正在扫描解析本地漫画文件...' : toastMsg}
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

      <TauriBuildGuideModal
        isOpen={isTauriGuideOpen}
        onClose={() => setIsTauriGuideOpen(false)}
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
