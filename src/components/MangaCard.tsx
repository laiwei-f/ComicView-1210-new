import React, { useEffect, useId, useState } from 'react';
import {
  Ban,
  BookOpen,
  Check,
  CheckCircle2,
  FileArchive,
  FolderOpen,
  Heart,
  Pencil,
  Star,
  Trash2,
} from 'lucide-react';
import { MangaItem, TagFilterState, ViewMode } from '../types/manga';

interface MangaCardProps {
  item: MangaItem;
  viewMode: ViewMode;
  tagFilters: Record<string, TagFilterState>;
  selectionMode: boolean;
  isSelected: boolean;
  onToggleSelect: (id: string) => void;
  onOpenReader: (item: MangaItem) => void;
  onToggleTag: (tag: string, targetState: TagFilterState) => void;
  onSelectAuthor: (author: string) => void;
  onToggleFavorite: (id: string) => void;
  onEditMetadata: (item: MangaItem) => void;
  onDeleteSingle: (item: MangaItem) => void;
  onOpenLocalFolder?: (item: MangaItem) => void;
}

export const MangaCard: React.FC<MangaCardProps> = ({
  item,
  viewMode,
  tagFilters,
  selectionMode,
  isSelected,
  onToggleSelect,
  onOpenReader,
  onToggleTag,
  onSelectAuthor,
  onToggleFavorite,
  onEditMetadata,
  onDeleteSingle,
  onOpenLocalFolder,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const rawSealId = useId();
  const sealGradId = `sealGrad_${rawSealId.replace(/[^a-zA-Z0-9_-]/g, '_')}`;

  useEffect(() => {
    setImgFailed(false);
  }, [item.coverUrl]);

  const showCoverImg = Boolean(item.coverUrl) && !imgFailed;

  const isCompleted = item.isCompleted;
  const isInProgress = !isCompleted && item.lastReadPage > 0;
  const progressPct = isCompleted
    ? 100
    : item.pageCount > 0 && item.lastReadPage > 0
    ? Math.min(99, Math.round(((item.lastReadPage + 1) / item.pageCount) * 100))
    : 0;

  const handleCardClick = () => {
    if (selectionMode) {
      onToggleSelect(item.id);
    } else {
      onOpenReader(item);
    }
  };

  if (viewMode === 'list') {
    return (
      <div
        onClick={handleCardClick}
        style={
          isSelected
            ? undefined
            : { backgroundColor: 'var(--app-card)', borderColor: 'var(--app-border)' }
        }
        className={`group flex items-center gap-4 rounded-xl border p-3 transition-colors cursor-pointer ${
          isSelected ? 'border-[#5B46F6] bg-[#5B46F6]/15' : 'hover:border-[#5B46F6]/70'
        }`}
      >
        {selectionMode && (
          <div
            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-colors ${
              isSelected ? 'border-[#5B46F6] bg-[#5B46F6] text-white' : 'border-slate-500 bg-black/15'
            }`}
          >
            {isSelected && <Check className="h-3.5 w-3.5" />}
          </div>
        )}

        <div
          className="relative h-24 w-18 shrink-0 overflow-hidden rounded-lg border border-black/15"
          style={{ background: item.coverGradient }}
        >
          {showCoverImg ? (
            <img
              src={item.coverUrl}
              alt={item.title}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className={`manga-cover-breathe h-full w-full object-cover transition-transform duration-300 ${
                isCompleted ? 'brightness-90' : ''
              }`}
            />
          ) : (
            <div className="manga-cover-breathe flex h-full w-full flex-col items-center justify-center p-1.5 text-center transition-transform duration-300">
              <span className="font-mono-tabular text-[10px] text-white/75">{item.code}</span>
              <span className="mt-1 line-clamp-2 text-[10px] font-semibold text-white/90">{item.author}</span>
            </div>
          )}
          {isCompleted && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/15">
              <span className="font-calligraphy -rotate-12 rounded-md border border-rose-300/90 bg-gradient-to-br from-rose-500/85 to-rose-600/90 px-1.5 py-0.5 text-sm leading-none tracking-widest text-[#FFFDF8] shadow-md">
                已阅
              </span>
            </div>
          )}
          {progressPct > 0 && (
            <div className="absolute inset-x-0 bottom-0 h-1 bg-black/50">
              <div
                className={`h-full ${isCompleted ? 'bg-emerald-500' : 'bg-[#6C56FF]'}`}
                style={{ width: `${progressPct}%` }}
              />
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div style={{ color: 'var(--app-text-muted)' }} className="flex flex-wrap items-center gap-2 text-xs">
            <span style={{ color: 'var(--app-text-secondary)' }} className="font-mono-tabular">
              {item.code}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular">{item.pageCount}P</span>
            <span aria-hidden="true">·</span>
            <span>{item.language}</span>
            {isCompleted ? (
              <span className="inline-flex items-center gap-1 text-emerald-500 font-medium">
                <CheckCircle2 className="h-3 w-3" />
                已看完
              </span>
            ) : isInProgress ? (
              <span className="font-mono-tabular text-[#5B46F6] font-medium">
                在读 P{item.lastReadPage + 1}/{item.pageCount}
              </span>
            ) : (
              <span>未读</span>
            )}
            {item.sourceType !== 'demo' && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-[#5B46F6]">
                  {item.sourceType === 'archive' ? <FileArchive className="h-3 w-3" /> : <FolderOpen className="h-3 w-3" />}
                  {item.sourceType === 'archive' ? '压缩包' : '文件夹'}
                </span>
              </>
            )}
          </div>

          <h3 style={{ color: 'var(--app-text)' }} className="mt-1 truncate text-sm font-semibold">
            {item.title}
          </h3>

          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelectAuthor(item.author);
              }}
              title={`按作者「${item.author}」筛选`}
              style={{ color: 'var(--app-text-muted)' }}
              className="rounded-md px-1.5 py-0.5 -mx-1.5 text-xs hover:text-[#5B46F6] transition-colors"
            >
              {item.author}
            </button>
            <div className="flex flex-wrap items-center gap-1.5">
              {item.tags.slice(0, 6).map((tag) => {
                const state = tagFilters[tag];
                return (
                  <span
                    key={tag}
                    style={
                      state
                        ? undefined
                        : {
                            backgroundColor: 'var(--app-chip)',
                            borderColor: 'var(--app-chip-border)',
                            color: 'var(--app-text-secondary)',
                          }
                    }
                    className={`inline-flex items-center rounded-md border text-[11px] transition-colors ${
                      state === 'include'
                        ? 'border-[#5B46F6] bg-[#5B46F6]/20 text-[#5B46F6] font-medium'
                        : state === 'exclude'
                        ? 'border-rose-500/60 bg-rose-500/15 text-rose-500 line-through'
                        : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleTag(tag, 'include');
                      }}
                      className="rounded-l-[5px] px-2 py-0.5 whitespace-nowrap"
                    >
                      {tag}
                    </button>
                    <button
                      type="button"
                      title={`排除标签：${tag}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleTag(tag, 'exclude');
                      }}
                      className="rounded-r-[5px] px-1.5 py-0.5 opacity-60 hover:text-rose-500 hover:opacity-100"
                    >
                      <Ban className="h-2.5 w-2.5" />
                    </button>
                  </span>
                );
              })}
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-3">
          <div className="text-right">
            <div className="flex items-center justify-end gap-1 text-xs font-medium text-amber-500 font-mono-tabular">
              <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
              {item.rating.toFixed(2)}
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleFavorite(item.id);
              }}
              className="mt-1 -mr-1.5 inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs text-rose-500 hover:text-rose-400 font-mono-tabular"
            >
              <Heart className={`h-3.5 w-3.5 ${item.isFavorite ? 'fill-rose-500 text-rose-500' : ''}`} />
              {item.likes.toLocaleString()}
            </button>
          </div>

          {item.sourceType !== 'demo' && onOpenLocalFolder && (
            <button
              type="button"
              title={`打开漫画所在本地文件夹 (${item.sourcePath})`}
              onClick={(e) => {
                e.stopPropagation();
                onOpenLocalFolder(item);
              }}
              style={{
                backgroundColor: 'var(--app-elevated)',
                borderColor: 'var(--app-border)',
                color: 'var(--app-text-muted)',
              }}
              className="rounded-lg border p-2 hover:border-amber-500/60 hover:text-amber-500 transition-colors"
            >
              <FolderOpen className="h-4 w-4" />
            </button>
          )}

          <button
            type="button"
            title="编辑漫画信息与标签"
            onClick={(e) => {
              e.stopPropagation();
              onEditMetadata(item);
            }}
            style={{
              backgroundColor: 'var(--app-elevated)',
              borderColor: 'var(--app-border)',
              color: 'var(--app-text-muted)',
            }}
            className="rounded-lg border p-2 hover:border-[#5B46F6]/60 hover:text-[#5B46F6] transition-colors"
          >
            <Pencil className="h-4 w-4" />
          </button>

          <button
            type="button"
            title="删除此漫画记录"
            onClick={(e) => {
              e.stopPropagation();
              onDeleteSingle(item);
            }}
            style={{
              backgroundColor: 'var(--app-elevated)',
              borderColor: 'var(--app-border)',
              color: 'var(--app-text-muted)',
            }}
            className="rounded-lg border p-2 hover:border-rose-500/60 hover:text-rose-500 transition-colors"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <article
      onClick={handleCardClick}
      style={
        isSelected
          ? undefined
          : {
              backgroundColor: 'var(--app-card)',
              borderColor: isCompleted ? 'rgba(16, 185, 129, 0.45)' : 'var(--app-border)',
            }
      }
      className={`group flex flex-col overflow-hidden rounded-xl border transition-all duration-150 cursor-pointer ${
        isSelected
          ? 'border-[#6E5BFF] ring-2 ring-[#5B46F6]/40 bg-[#5B46F6]/10'
          : isCompleted
          ? 'hover:border-emerald-500'
          : 'hover:border-[#5B46F6]/70'
      }`}
    >
      {/* Upper Cover Area */}
      <div
        className="relative aspect-[3/4] w-full overflow-hidden"
        style={{ background: item.coverGradient }}
      >
        {showCoverImg ? (
          <img
            src={item.coverUrl}
            alt={item.title}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className={`manga-cover-breathe h-full w-full object-cover transition-transform duration-300 ${
              isCompleted ? 'opacity-90' : ''
            }`}
          />
        ) : (
          <div className="manga-cover-breathe absolute inset-0 flex flex-col items-center justify-center px-5 text-center transition-transform duration-300">
            <h3 className="line-clamp-3 text-[15px] font-bold leading-snug text-white drop-shadow-sm">
              {item.title}
            </h3>
            <p className="mt-2.5 text-xs font-medium text-slate-300/90">{item.author}</p>
          </div>
        )}

        <div
          className={`pointer-events-none absolute inset-0 ${
            showCoverImg
              ? 'bg-gradient-to-t from-black/85 via-black/15 to-black/65'
              : 'bg-gradient-to-t from-black/50 via-transparent to-black/25'
          }`}
        />

        {/* Top Bar Inside Cover */}
        <div className="absolute inset-x-2.5 top-2.5 z-10 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {selectionMode && (
              <span
                className={`flex h-5 w-5 items-center justify-center rounded border shadow ${
                  isSelected
                    ? 'border-[#6E5BFF] bg-[#5B46F6] text-white'
                    : 'border-white/50 bg-black/60 text-transparent'
                }`}
              >
                <Check className="h-3.5 w-3.5" />
              </span>
            )}
            <span className="rounded-md bg-black/55 backdrop-blur-sm border border-white/10 px-2 py-0.5 font-mono-tabular text-[11px] font-medium text-slate-200">
              {item.code}
            </span>
          </div>

          <div className="flex items-center gap-1">
            {isCompleted ? (
              <span className="inline-flex items-center gap-1 rounded-md bg-emerald-600/90 backdrop-blur-sm px-1.5 py-0.5 text-[10px] font-semibold text-white">
                <CheckCircle2 className="h-3 w-3" />
                已看完
              </span>
            ) : isInProgress ? (
              <span className="rounded-md bg-amber-600/90 backdrop-blur-sm px-1.5 py-0.5 font-mono-tabular text-[10px] font-semibold text-white">
                在读 {item.lastReadPage + 1}/{item.pageCount}
              </span>
            ) : null}
            <span className="rounded-md bg-[#4836D6]/85 backdrop-blur-sm px-2 py-0.5 font-mono-tabular text-[11px] font-semibold text-white">
              {item.pageCount}P
            </span>
          </div>
        </div>

        {/* Lively Calligraphic "已阅" Seal Overlay for Completed Manga */}
        {isCompleted && (
          <div
            className={`pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-black/15 transition-all duration-250 ${
              !selectionMode ? 'group-hover:opacity-25' : ''
            }`}
          >
            <div className="relative -rotate-12 select-none transition-transform duration-300 group-hover:scale-105 group-hover:-rotate-6">
              {/* Decorative lively sparkle accents */}
              <svg
                aria-hidden="true"
                viewBox="0 0 180 96"
                className="h-24 w-44 drop-shadow-[0_6px_18px_rgba(225,29,72,0.45)]"
              >
                <defs>
                  <linearGradient id={sealGradId} x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#FF6B81" stopOpacity="0.92" />
                    <stop offset="100%" stopColor="#E11D48" stopOpacity="0.95" />
                  </linearGradient>
                </defs>
                {/* Outer playful double-ring stamp frame */}
                <rect
                  x="16"
                  y="14"
                  width="148"
                  height="68"
                  rx="18"
                  fill={`url(#${sealGradId})`}
                  stroke="#FFF6E9"
                  strokeWidth="2.5"
                />
                <rect
                  x="22"
                  y="20"
                  width="136"
                  height="56"
                  rx="13"
                  fill="none"
                  stroke="#FFE4E8"
                  strokeWidth="1.2"
                  strokeDasharray="5 3"
                  opacity="0.85"
                />
                {/* Cute corner four-point sparkles */}
                <path d="M12 22 L14 16 L16 22 L22 24 L16 26 L14 32 L12 26 L6 24 Z" fill="#FDE047" />
                <path d="M164 68 L165.5 63 L167 68 L172 69.5 L167 71 L165.5 76 L164 71 L159 69.5 Z" fill="#FDE047" />
                <circle cx="156" cy="24" r="2.5" fill="#FFF6E9" opacity="0.9" />
              </svg>
              <span
                className="font-calligraphy absolute inset-0 flex items-center justify-center text-[40px] leading-none tracking-[0.2em] text-[#FFFDF7]"
                style={{ textShadow: '0 2px 6px rgba(136,19,55,0.7)' }}
              >
                已阅
              </span>
            </div>
          </div>
        )}

        {/* Hover Quick Action Overlay */}
        {!selectionMode && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity duration-200 px-3">
            <div className="inline-flex items-center gap-2 rounded-lg bg-[#5B46F6] px-3.5 py-2 text-xs font-semibold text-white shadow-lg">
              <BookOpen className="h-3.5 w-3.5" />
              {isCompleted
                ? '重新阅读'
                : isInProgress
                ? `继续阅读 (P${item.lastReadPage + 1})`
                : '开始阅读'}
            </div>

            <div className="absolute right-2.5 bottom-10 flex items-center gap-1.5">
              {item.sourceType !== 'demo' && onOpenLocalFolder && (
                <button
                  type="button"
                  title={`打开所在本地文件夹 (${item.sourcePath})`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenLocalFolder(item);
                  }}
                  className="rounded-lg bg-black/75 border border-white/15 p-1.5 text-slate-200 hover:bg-amber-600 hover:text-white transition-colors"
                >
                  <FolderOpen className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                type="button"
                title="编辑标签与作品信息"
                onClick={(e) => {
                  e.stopPropagation();
                  onEditMetadata(item);
                }}
                className="rounded-lg bg-black/75 border border-white/15 p-1.5 text-slate-200 hover:bg-[#5B46F6] hover:text-white transition-colors"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                title="删除此条记录"
                onClick={(e) => {
                  e.stopPropagation();
                  onDeleteSingle(item);
                }}
                className="rounded-lg bg-black/75 border border-white/15 p-1.5 text-slate-200 hover:bg-rose-600 hover:text-white transition-colors"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Bottom Metadata Inside Cover */}
        <div className="absolute inset-x-2.5 bottom-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <span className="rounded bg-black/60 border border-white/10 px-1.5 py-0.5 font-mono-tabular text-[10px] font-semibold tracking-wider text-amber-300">
              {item.language}
            </span>
            {item.sourceType !== 'demo' && (
              <span className="rounded bg-black/60 border border-white/10 px-1.5 py-0.5 text-[10px] text-indigo-300">
                {item.sourceType === 'archive' ? 'ZIP' : 'DIR'}
              </span>
            )}
          </div>
          <span className="inline-flex items-center gap-1 font-mono-tabular text-xs font-semibold text-amber-400">
            <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
            {item.rating % 1 === 0 ? item.rating.toFixed(1) : item.rating}
          </span>
        </div>

        {/* Reading Progress Bar */}
        {progressPct > 0 && (
          <div className="absolute inset-x-0 bottom-0 h-1 bg-black/50">
            <div
              className={`h-full ${isCompleted ? 'bg-emerald-500' : 'bg-[#6C56FF]'}`}
              style={{ width: `${progressPct}%` }}
            />
          </div>
        )}
      </div>

      {/* Lower Details Section */}
      <div className="flex flex-1 flex-col justify-between p-3.5">
        <div>
          <h4 style={{ color: 'var(--app-text)' }} className="line-clamp-2 text-[13px] font-semibold leading-snug">
            {item.title}
          </h4>

          <div className="mt-2.5 flex items-center justify-between gap-2 text-xs">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelectAuthor(item.author);
              }}
              title={`点击按作者「${item.author}」筛选`}
              style={{ color: 'var(--app-text-muted)' }}
              className="-ml-1.5 truncate rounded-md px-1.5 py-0.5 text-left hover:text-[#5B46F6] transition-colors"
            >
              {item.author}
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleFavorite(item.id);
              }}
              className="-mr-1.5 inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 font-mono-tabular text-rose-500 hover:text-rose-400 transition-colors"
              title="点击收藏/点赞"
            >
              <Heart className={`h-3 w-3 ${item.isFavorite ? 'fill-rose-500 text-rose-500' : ''}`} />
              {item.likes.toLocaleString()}
            </button>
          </div>
        </div>

        {/* Interactive Tags Footer */}
        <div
          style={{ borderColor: 'var(--app-divider)' }}
          className="mt-3 flex flex-wrap items-center gap-1.5 pt-2.5 border-t"
        >
          {item.tags.slice(0, 4).map((tag) => {
            const state = tagFilters[tag];
            return (
              <span
                key={tag}
                style={
                  state
                    ? undefined
                    : {
                        backgroundColor: 'var(--app-chip)',
                        borderColor: 'var(--app-chip-border)',
                        color: 'var(--app-text-secondary)',
                      }
                }
                className={`inline-flex items-center rounded-md border text-[11px] transition-colors ${
                  state === 'include'
                    ? 'border-[#5B46F6] bg-[#5B46F6]/20 text-[#5B46F6] font-medium'
                    : state === 'exclude'
                    ? 'border-rose-500/60 bg-rose-500/15 text-rose-500 line-through'
                    : ''
                }`}
              >
                <button
                  type="button"
                  title={`点击包含标签「${tag}」`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleTag(tag, 'include');
                  }}
                  className="rounded-l-[5px] px-1.5 py-0.5 whitespace-nowrap"
                >
                  {tag}
                </button>
                <button
                  type="button"
                  title={`点击排除标签「${tag}」`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleTag(tag, 'exclude');
                  }}
                  className="rounded-r-[5px] px-1.5 py-0.5 opacity-60 hover:text-rose-500 hover:opacity-100"
                >
                  <Ban className="h-2.5 w-2.5" />
                </button>
              </span>
            );
          })}
          {item.tags.length > 4 && (
            <span style={{ color: 'var(--app-text-muted)' }} className="font-mono-tabular text-[11px]">
              +{item.tags.length - 4}
            </span>
          )}
        </div>
      </div>
    </article>
  );
};
