import React, { useState } from 'react';
import { BookOpen, Ban, FolderOpen, FileArchive, Heart, Pencil, Star } from 'lucide-react';
import { MangaItem, TagFilterState, ViewMode } from '../types/manga';

interface MangaCardProps {
  item: MangaItem;
  viewMode: ViewMode;
  tagFilters: Record<string, TagFilterState>;
  onOpenReader: (item: MangaItem) => void;
  onToggleTag: (tag: string, targetState: TagFilterState) => void;
  onToggleFavorite: (id: string) => void;
  onEditMetadata: (item: MangaItem) => void;
}

export const MangaCard: React.FC<MangaCardProps> = ({
  item,
  viewMode,
  tagFilters,
  onOpenReader,
  onToggleTag,
  onToggleFavorite,
  onEditMetadata,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const showCoverImg = Boolean(item.coverUrl) && !imgFailed;

  const progressPct =
    item.pageCount > 0 && item.lastReadPage > 0
      ? Math.min(100, Math.round(((item.lastReadPage + 1) / item.pageCount) * 100))
      : 0;

  if (viewMode === 'list') {
    return (
      <div
        onClick={() => onOpenReader(item)}
        className="group flex items-center gap-4 rounded-xl border border-[#1E2436] bg-[#111522] p-3 hover:border-[#5B46F6]/60 hover:bg-[#151A2B] transition-colors cursor-pointer"
      >
        <div
          className="relative h-24 w-18 shrink-0 overflow-hidden rounded-lg border border-white/10"
          style={{ background: item.coverGradient }}
        >
          {showCoverImg ? (
            <img
              src={item.coverUrl}
              alt={item.title}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center p-1.5 text-center">
              <span className="font-mono-tabular text-[10px] text-white/70">{item.code}</span>
              <span className="mt-1 line-clamp-2 text-[10px] font-semibold text-white/90">{item.author}</span>
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span className="font-mono-tabular text-slate-300">{item.code}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular">{item.pageCount}P</span>
            <span aria-hidden="true">·</span>
            <span>{item.language}</span>
            {item.sourceType !== 'demo' && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-indigo-300">
                  {item.sourceType === 'archive' ? <FileArchive className="h-3 w-3" /> : <FolderOpen className="h-3 w-3" />}
                  {item.sourceType === 'archive' ? '压缩包' : '文件夹'}
                </span>
              </>
            )}
          </div>

          <h3 className="mt-1 truncate text-sm font-semibold text-slate-100 group-hover:text-white">
            {item.title}
          </h3>

          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <span className="text-xs text-slate-400">{item.author}</span>
            <div className="flex flex-wrap items-center gap-1.5">
              {item.tags.slice(0, 6).map((tag) => {
                const state = tagFilters[tag];
                return (
                  <span
                    key={tag}
                    className={`inline-flex items-center rounded-md border text-[11px] transition-colors ${
                      state === 'include'
                        ? 'border-[#5B46F6] bg-[#5B46F6]/20 text-indigo-200'
                        : state === 'exclude'
                        ? 'border-rose-500/60 bg-rose-500/15 text-rose-300 line-through'
                        : 'border-[#252C40] bg-[#161B2B] text-slate-300'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleTag(tag, 'include');
                      }}
                      className="px-2 py-0.5 hover:text-white whitespace-nowrap"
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
                      className="pr-1.5 py-0.5 text-slate-500 hover:text-rose-400"
                    >
                      <Ban className="h-2.5 w-2.5" />
                    </button>
                  </span>
                );
              })}
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-4">
          <div className="text-right">
            <div className="flex items-center justify-end gap-1 text-xs font-medium text-amber-400 font-mono-tabular">
              <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
              {item.rating.toFixed(2)}
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleFavorite(item.id);
              }}
              className="mt-1 inline-flex items-center gap-1 text-xs text-rose-400 hover:text-rose-300 font-mono-tabular"
            >
              <Heart className={`h-3.5 w-3.5 ${item.isFavorite ? 'fill-rose-500 text-rose-500' : ''}`} />
              {item.likes.toLocaleString()}
            </button>
          </div>

          <button
            type="button"
            title="编辑漫画信息与标签"
            onClick={(e) => {
              e.stopPropagation();
              onEditMetadata(item);
            }}
            className="rounded-lg border border-[#242B3E] bg-[#161B2B] p-2 text-slate-400 hover:border-[#5B46F6]/60 hover:text-white transition-colors"
          >
            <Pencil className="h-4 w-4" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <article
      onClick={() => onOpenReader(item)}
      className="group flex flex-col overflow-hidden rounded-xl border border-[#1E2436] bg-[#101420] hover:border-[#5B46F6]/70 transition-all duration-150 cursor-pointer"
    >
      {/* Upper Cover Area */}
      <div
        className="relative aspect-[3/4] w-full overflow-hidden"
        style={{ background: item.coverGradient }}
      >
        {showCoverImg && (
          <img
            src={item.coverUrl}
            alt={item.title}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        )}

        {/* Measured contrast scrim for local cover photos */}
        <div
          className={`absolute inset-0 ${
            showCoverImg
              ? 'bg-gradient-to-t from-black/85 via-black/15 to-black/65'
              : 'bg-gradient-to-t from-black/50 via-transparent to-black/25'
          }`}
        />

        {/* Top Bar Inside Cover */}
        <div className="absolute inset-x-3 top-3 flex items-center justify-between gap-2">
          <span className="rounded-md bg-black/55 backdrop-blur-sm border border-white/10 px-2 py-0.5 font-mono-tabular text-[11px] font-medium text-slate-200">
            {item.code}
          </span>
          <span className="rounded-md bg-[#4836D6]/85 backdrop-blur-sm px-2 py-0.5 font-mono-tabular text-[11px] font-semibold text-white">
            {item.pageCount}P
          </span>
        </div>

        {/* Center Typography (shown prominently for demo cards or when no cover image) */}
        {!showCoverImg && (
          <div className="absolute inset-0 flex flex-col items-center justify-center px-5 text-center">
            <h3 className="line-clamp-3 text-[15px] font-bold leading-snug text-white drop-shadow-sm">
              {item.title}
            </h3>
            <p className="mt-2.5 text-xs font-medium text-slate-300/90">{item.author}</p>
          </div>
        )}

        {/* Hover Quick Action Overlay */}
        <div className="absolute inset-0 flex items-center justify-center bg-black/35 opacity-0 group-hover:opacity-100 transition-opacity duration-150">
          <div className="inline-flex items-center gap-2 rounded-lg bg-[#5B46F6] px-3.5 py-2 text-xs font-semibold text-white shadow-lg">
            <BookOpen className="h-3.5 w-3.5" />
            {item.lastReadPage > 0 ? `继续阅读 (P${item.lastReadPage + 1})` : '开始阅读'}
          </div>
          <button
            type="button"
            title="编辑标签与作品信息"
            onClick={(e) => {
              e.stopPropagation();
              onEditMetadata(item);
            }}
            className="absolute right-3 bottom-10 rounded-lg bg-black/70 border border-white/15 p-1.5 text-slate-200 hover:bg-[#5B46F6] hover:text-white transition-colors"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Bottom Metadata Inside Cover */}
        <div className="absolute inset-x-3 bottom-2.5 flex items-center justify-between gap-2">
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
            <div className="h-full bg-[#6C56FF]" style={{ width: `${progressPct}%` }} />
          </div>
        )}
      </div>

      {/* Lower Details Section */}
      <div className="flex flex-1 flex-col justify-between p-3.5">
        <div>
          <h4 className="line-clamp-2 text-[13px] font-semibold leading-snug text-slate-100 group-hover:text-white">
            {item.title}
          </h4>

          <div className="mt-2.5 flex items-center justify-between gap-2 text-xs">
            <span className="truncate text-slate-400">{item.author}</span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleFavorite(item.id);
              }}
              className="inline-flex shrink-0 items-center gap-1 font-mono-tabular text-rose-400 hover:text-rose-300 transition-colors"
              title="点击收藏/点赞"
            >
              <Heart className={`h-3 w-3 ${item.isFavorite ? 'fill-rose-500 text-rose-500' : ''}`} />
              {item.likes.toLocaleString()}
            </button>
          </div>
        </div>

        {/* Interactive Tags Footer */}
        <div className="mt-3 flex flex-wrap items-center gap-1.5 pt-2.5 border-t border-[#1A2032]">
          {item.tags.slice(0, 4).map((tag) => {
            const state = tagFilters[tag];
            return (
              <span
                key={tag}
                className={`inline-flex items-center rounded border text-[11px] transition-colors ${
                  state === 'include'
                    ? 'border-[#5B46F6] bg-[#5B46F6]/25 text-indigo-200'
                    : state === 'exclude'
                    ? 'border-rose-500/60 bg-rose-500/15 text-rose-300 line-through'
                    : 'border-[#232A3D] bg-[#161B2B] text-slate-300 hover:border-[#374261]'
                }`}
              >
                <button
                  type="button"
                  title={`点击包含标签「${tag}」`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleTag(tag, 'include');
                  }}
                  className="px-1.5 py-0.5 hover:text-white whitespace-nowrap"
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
                  className="pr-1.5 py-0.5 text-slate-500 hover:text-rose-400"
                >
                  <Ban className="h-2.5 w-2.5" />
                </button>
              </span>
            );
          })}
          {item.tags.length > 4 && (
            <span className="font-mono-tabular text-[11px] text-slate-500">+{item.tags.length - 4}</span>
          )}
        </div>
      </div>
    </article>
  );
};
