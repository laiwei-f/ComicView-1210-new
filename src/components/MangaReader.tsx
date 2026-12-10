import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Columns2,
  GalleryThumbnails,
  Maximize2,
  Minimize2,
  Moon,
  Rows3,
  Scan,
  Settings2,
  Square,
  Sun,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { MangaItem, MangaPageDescriptor, ReaderBg, ReaderSettings } from '../types/manga';
import { getNextThemeId, getThemeConfig } from '../utils/themes';

interface MangaReaderProps {
  item: MangaItem;
  settings: ReaderSettings;
  onUpdateSettings: (next: ReaderSettings) => void;
  onProgressChange: (id: string, pageIndex: number, isCompleted: boolean) => void;
  onClose: () => void;
}

export const MangaReader: React.FC<MangaReaderProps> = ({
  item,
  settings,
  onUpdateSettings,
  onProgressChange,
  onClose,
}) => {
  const [pages, setPages] = useState<MangaPageDescriptor[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [currentPage, setCurrentPage] = useState(
    Math.max(0, Math.min(item.lastReadPage || 0, Math.max(0, item.pageCount - 1)))
  );
  const [resolvedUrls, setResolvedUrls] = useState<Record<number, string>>({});
  const [showHud, setShowHud] = useState(true);
  const [showThumbs, setShowThumbs] = useState(false);
  const [showSettingsMenu, setShowSettingsMenu] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const progressTrackRef = useRef<HTMLDivElement | null>(null);
  const webtoonRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const wheelLockRef = useRef<number>(0);

  useEffect(() => {
    let cancelled = false;
    setLoadingList(true);
    item
      .loadPages()
      .then((list) => {
        if (!cancelled) {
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
  }, [item]);

  const ensurePagesLoaded = useCallback(
    async (indices: number[]) => {
      for (const idx of indices) {
        if (idx < 0 || idx >= pages.length) continue;
        if (resolvedUrls[idx]) continue;
        try {
          const url = await pages[idx].loadUrl();
          setResolvedUrls((prev) => (prev[idx] ? prev : { ...prev, [idx]: url }));
        } catch (err) {
          console.error('Page decode error:', idx, err);
        }
      }
    },
    [pages, resolvedUrls]
  );

  useEffect(() => {
    if (pages.length === 0) return;
    if (settings.readingMode === 'webtoon') {
      const batch: number[] = [];
      for (let i = Math.max(0, currentPage - 2); i <= Math.min(pages.length - 1, currentPage + 6); i++) {
        batch.push(i);
      }
      ensurePagesLoaded(batch);
    } else {
      ensurePagesLoaded([
        currentPage - 1,
        currentPage,
        currentPage + 1,
        currentPage + 2,
        currentPage + 3,
      ]);
    }
  }, [currentPage, pages, settings.readingMode, ensurePagesLoaded]);

  const spreadIndices = useMemo(() => {
    if (pages.length === 0) return [];
    if (settings.readingMode === 'single') return [currentPage];
    if (settings.coverOffset && currentPage === 0) return [0];
    const pair = [currentPage];
    if (currentPage + 1 < pages.length) pair.push(currentPage + 1);
    return settings.direction === 'rtl' ? [...pair].reverse() : pair;
  }, [pages.length, settings.readingMode, settings.coverOffset, settings.direction, currentPage]);

  // Report reading progress & completion whenever current page changes
  useEffect(() => {
    const total = pages.length || item.pageCount;
    if (total <= 0) return;
    const reachesLastPage =
      currentPage >= total - 1 ||
      (settings.readingMode === 'double' && spreadIndices.includes(total - 1));
    onProgressChange(item.id, currentPage, Boolean(item.isCompleted || reachesLastPage));
  }, [item.id, item.pageCount, item.isCompleted, pages.length, currentPage, settings.readingMode, spreadIndices, onProgressChange]);

  const stepSize = useMemo(() => {
    if (settings.readingMode !== 'double') return 1;
    if (settings.coverOffset && currentPage === 0) return 1;
    return 2;
  }, [settings.readingMode, settings.coverOffset, currentPage]);

  const goToPage = useCallback(
    (target: number) => {
      const clamped = Math.max(0, Math.min(target, Math.max(0, pages.length - 1)));
      setCurrentPage(clamped);
      if (settings.readingMode === 'webtoon' && webtoonRefs.current[clamped]) {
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
    if (settings.readingMode === 'double' && settings.coverOffset && currentPage === 1) {
      goToPage(0);
      return;
    }
    goToPage(currentPage - (settings.readingMode === 'double' ? 2 : 1));
  }, [currentPage, settings.readingMode, settings.coverOffset, pages.length, goToPage]);

  const handleFitScreen = useCallback(() => {
    onUpdateSettings({
      ...settings,
      fitMode: 'contain',
      zoom: 100,
    });
  }, [settings, onUpdateSettings]);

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
        onUpdateSettings({
          ...settings,
          zoom: Math.min(250, Math.max(50, settings.zoom + delta)),
        });
        return;
      }

      if (settings.readingMode === 'webtoon') return;

      const el = viewportRef.current;
      const hasVerticalScroll = el ? el.scrollHeight > el.clientHeight + 6 : false;
      if (hasVerticalScroll && el) {
        const atTop = el.scrollTop <= 2;
        const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 2;
        if ((e.deltaY < 0 && !atTop) || (e.deltaY > 0 && !atBottom)) {
          return; // let user scroll zoomed tall image first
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

  // Keyboard navigation
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (document.fullscreenElement) {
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
      if (e.key === 'ArrowRight') {
        settings.direction === 'rtl' ? goPrev() : goNext();
      } else if (e.key === 'ArrowLeft') {
        settings.direction === 'rtl' ? goNext() : goPrev();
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
  }, [goNext, goPrev, onClose, settings.direction, settings.readingMode, toggleFullscreen]);

  // Scrubbable direction-aware bottom progress bar
  const handleScrubPointer = useCallback(
    (clientX: number) => {
      if (!progressTrackRef.current || pages.length <= 1) return;
      const rect = progressTrackRef.current.getBoundingClientRect();
      const rawRatio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
      const ratio = settings.direction === 'rtl' ? 1 - rawRatio : rawRatio;
      const targetIndex = Math.round(ratio * (pages.length - 1));
      goToPage(targetIndex);
    },
    [pages.length, settings.direction, goToPage]
  );

  const bgClass: Record<ReaderBg, string> = {
    dark: 'bg-[#07090F]',
    paper: 'bg-[#F4EFE4]',
    mist: 'bg-[#E3E7EE]',
  };

  const imgStyleClass = useMemo(() => {
    if (settings.fitMode === 'contain') {
      return settings.readingMode === 'double'
        ? 'max-h-[calc(100vh-8.5rem)] max-w-[47vw] w-auto h-auto object-contain'
        : 'max-h-[calc(100vh-8.5rem)] max-w-[94vw] w-auto h-auto object-contain';
    }
    if (settings.fitMode === 'width') return 'w-full h-auto max-w-5xl';
    if (settings.fitMode === 'height') return 'max-h-[calc(100vh-8.5rem)] w-auto max-w-full';
    return 'w-auto h-auto max-w-none';
  }, [settings.fitMode, settings.readingMode]);

  const totalCount = pages.length || item.pageCount;
  const progressRatio = totalCount > 1 ? currentPage / (totalCount - 1) : 1;
  const progressPct = Math.round(progressRatio * 100);
  const isRtl = settings.direction === 'rtl';
  const activeBgMeta = getThemeConfig(settings.bgColor);

  return (
    <div
      ref={containerRef}
      className={`fixed inset-0 z-50 flex flex-col ${bgClass[settings.bgColor] || bgClass.dark} select-none transition-colors duration-150`}
    >
      {/* Top Reader Bar */}
      <header
        className={`z-30 flex items-center justify-between gap-4 border-b border-white/10 bg-[#0B0E18]/92 backdrop-blur-md px-4 py-2.5 transition-transform duration-150 ${
          showHud ? 'translate-y-0' : '-translate-y-full'
        }`}
      >
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/10 whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="h-4 w-4" />
            返回画廊
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="truncate text-sm font-semibold text-white">{item.title}</h2>
              {(item.isCompleted || currentPage >= totalCount - 1) && (
                <span className="inline-flex shrink-0 items-center gap-1 rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-medium text-emerald-300">
                  <CheckCircle2 className="h-3 w-3" />
                  已看完
                </span>
              )}
            </div>
            <p className="truncate text-xs text-slate-400">
              {item.author} · <span className="font-mono-tabular">{currentPage + 1} / {totalCount}</span> · 滚轮可翻页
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

          {/* Direction Toggle */}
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

          {/* Zoom Controls + Fit Screen ("适应画面") */}
          <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#14192A] px-1.5 py-1">
            <button
              type="button"
              onClick={() => onUpdateSettings({ ...settings, zoom: Math.max(50, settings.zoom - 15) })}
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
              title="自适应当前屏幕画面（重置缩放并完整显示）"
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
              <div className="absolute right-0 top-11 z-40 w-68 rounded-xl border border-[#28314A] bg-[#121624] p-4 shadow-2xl space-y-3.5">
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

                {settings.readingMode === 'double' && (
                  <label className="flex items-center justify-between text-xs text-slate-300">
                    <span>封面单独成页</span>
                    <input
                      type="checkbox"
                      checked={settings.coverOffset}
                      onChange={(e) => onUpdateSettings({ ...settings, coverOffset: e.target.checked })}
                      className="accent-[#5B46F6]"
                    />
                  </label>
                )}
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

      {/* Main Reader Viewport */}
      <div
        ref={viewportRef}
        onWheel={handleViewportWheel}
        className="relative flex-1 overflow-auto"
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
            className="mx-auto flex flex-col items-center gap-2 py-4"
            style={{ width: `${settings.zoom}%`, maxWidth: '100%' }}
            onClick={() => setShowHud((v) => !v)}
          >
            {pages.map((p) => {
              const url = resolvedUrls[p.index];
              if (!url) {
                ensurePagesLoaded([p.index]);
              }
              return (
                <div
                  key={p.index}
                  ref={(el) => {
                    webtoonRefs.current[p.index] = el;
                  }}
                  onMouseEnter={() => setCurrentPage(p.index)}
                  className="flex w-full max-w-4xl justify-center"
                >
                  {url ? (
                    <img
                      src={url}
                      alt={p.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-auto shadow-lg"
                    />
                  ) : (
                    <div className="flex h-96 w-full items-center justify-center rounded-lg border border-white/10 bg-white/5 text-xs text-slate-400">
                      正在加载第 {p.index + 1} 页...
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="relative flex min-h-full w-full items-center justify-center p-4">
            {/* Click Left Zone */}
            <button
              type="button"
              aria-label={isRtl ? '下一页' : '上一页'}
              onClick={() => (isRtl ? goNext() : goPrev())}
              className="absolute inset-y-0 left-0 z-10 w-1/3 cursor-pointer opacity-0 hover:opacity-100 flex items-center justify-start pl-4 transition-opacity"
            >
              <span className="rounded-full bg-black/60 p-2.5 text-white backdrop-blur-sm">
                <ChevronLeft className="h-6 w-6" />
              </span>
            </button>

            {/* Center Manga Spread / Page */}
            <div
              onClick={() => setShowHud((v) => !v)}
              className="z-0 flex items-center justify-center gap-1"
              style={{ transform: `scale(${settings.zoom / 100})`, transformOrigin: 'center center' }}
            >
              {spreadIndices.map((idx) => {
                const url = resolvedUrls[idx];
                return url ? (
                  <img
                    key={idx}
                    src={url}
                    alt={`Page ${idx + 1}`}
                    referrerPolicy="no-referrer"
                    className={`${imgStyleClass} rounded shadow-2xl`}
                  />
                ) : (
                  <div
                    key={idx}
                    className="flex h-[70vh] w-[50vh] items-center justify-center rounded-lg border border-white/10 bg-white/5 text-xs text-slate-400"
                  >
                    正在解码第 {idx + 1} 页...
                  </div>
                );
              })}
            </div>

            {/* Click Right Zone */}
            <button
              type="button"
              aria-label={isRtl ? '上一页' : '下一页'}
              onClick={() => (isRtl ? goPrev() : goNext())}
              className="absolute inset-y-0 right-0 z-10 w-1/3 cursor-pointer opacity-0 hover:opacity-100 flex items-center justify-end pr-4 transition-opacity"
            >
              <span className="rounded-full bg-black/60 p-2.5 text-white backdrop-blur-sm">
                <ChevronRight className="h-6 w-6" />
              </span>
            </button>
          </div>
        )}
      </div>

      {/* Optional Page Directory Strip */}
      {showThumbs && pages.length > 0 && (
        <div className="z-30 border-t border-white/10 bg-[#0B0E18]/95 px-4 py-2.5">
          <div className={`flex gap-2 overflow-x-auto pb-1 ${isRtl ? 'flex-row-reverse' : ''}`}>
            {pages.map((p) => {
              const active = p.index === currentPage;
              return (
                <button
                  key={p.index}
                  type="button"
                  onClick={() => goToPage(p.index)}
                  className={`shrink-0 rounded-md border px-2.5 py-1.5 font-mono-tabular text-xs transition-colors ${
                    active
                      ? 'border-[#5B46F6] bg-[#5B46F6] text-white'
                      : 'border-white/10 bg-[#151A2A] text-slate-300 hover:border-white/30'
                  }`}
                >
                  P{p.index + 1}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Bottom Direction-Aware Scrubber Bar */}
      <footer
        className={`z-30 flex items-center gap-3 border-t border-white/10 bg-[#0B0E18]/92 backdrop-blur-md px-4 py-2.5 transition-transform duration-150 ${
          showHud ? 'translate-y-0' : 'translate-y-full'
        }`}
      >
        {isRtl ? (
          <button
            type="button"
            onClick={goNext}
            disabled={currentPage >= pages.length - 1}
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
          {isRtl ? `终点 P${totalCount}` : 'P1'}
        </span>

        {/* Custom RTL/LTR Visual Scrubbing Track */}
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
          title={isRtl ? '右翻递增进度条（从右向左推进）' : '左翻递增进度条（从左向右推进）'}
        >
          <div className="relative h-2 w-full overflow-hidden rounded-full bg-white/15">
            <div
              className={`absolute inset-y-0 rounded-full bg-[#6C56FF] transition-all duration-100 ${
                isRtl ? 'right-0' : 'left-0'
              }`}
              style={{ width: `${Math.max(2, progressPct)}%` }}
            />
          </div>
          <div
            className="pointer-events-none absolute top-1/2 h-4 w-4 -translate-y-1/2 rounded-full border-2 border-white bg-[#6C56FF] shadow"
            style={
              isRtl
                ? { right: `calc(${progressPct}% - 8px)` }
                : { left: `calc(${progressPct}% - 8px)` }
            }
          />
        </div>

        <span className="font-mono-tabular text-[11px] text-slate-400 whitespace-nowrap">
          {isRtl ? '起点 P1' : `P${totalCount}`}
        </span>

        <span className="font-mono-tabular text-xs font-semibold text-slate-200 whitespace-nowrap">
          {currentPage + 1} / {totalCount}
        </span>

        {isRtl ? (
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
            disabled={currentPage >= pages.length - 1}
            className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-xs text-slate-200 hover:bg-white/10 disabled:opacity-35 whitespace-nowrap"
          >
            下一页 →
          </button>
        )}
      </footer>
    </div>
  );
};
