import React, { useMemo } from 'react';
import { Ban, Check, Plus, RotateCcw, Search } from 'lucide-react';
import { TAG_CATEGORIES } from '../data/demoLibrary';
import { MangaItem, TagFilterState } from '../types/manga';

interface TagMatrixViewProps {
  items: MangaItem[];
  filteredCount: number;
  tagFilters: Record<string, TagFilterState>;
  onToggleTag: (tag: string, targetState: TagFilterState) => void;
  onClearFilters: () => void;
  onApplyAndViewGallery: () => void;
}

export const TagMatrixView: React.FC<TagMatrixViewProps> = ({
  items,
  filteredCount,
  tagFilters,
  onToggleTag,
  onClearFilters,
  onApplyAndViewGallery,
}) => {
  const [tagSearch, setTagSearch] = React.useState('');

  const tagCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of items) {
      for (const t of item.tags) {
        map.set(t, (map.get(t) || 0) + 1);
      }
    }
    return map;
  }, [items]);

  const uncategorizedTags = useMemo(() => {
    const known = new Set(TAG_CATEGORIES.flatMap((g) => g.tags));
    const extras: string[] = [];
    for (const tag of tagCounts.keys()) {
      if (!known.has(tag)) extras.push(tag);
    }
    return extras.sort();
  }, [tagCounts]);

  const groups = useMemo(() => {
    const base = [...TAG_CATEGORIES];
    if (uncategorizedTags.length > 0) {
      base.push({
        id: 'custom',
        label: '自定义与自动提取标签',
        description: '从本地文件夹、压缩包文件名或手动编辑中新增的标签',
        tags: uncategorizedTags,
      });
    }
    const q = tagSearch.trim().toLowerCase();
    if (!q) return base;
    return base
      .map((g) => ({
        ...g,
        tags: g.tags.filter((t) => t.toLowerCase().includes(q)),
      }))
      .filter((g) => g.tags.length > 0);
  }, [uncategorizedTags, tagSearch]);

  const activeCount = Object.keys(tagFilters).length;

  return (
    <div className="space-y-6">
      <div
        style={{ backgroundColor: 'var(--app-surface)', borderColor: 'var(--app-border)' }}
        className="flex flex-wrap items-center justify-between gap-4 rounded-xl border p-4"
      >
        <div>
          <h2 style={{ color: 'var(--app-text)' }} className="text-lg font-semibold">
            标签矩阵与多维筛选工作台
          </h2>
          <p style={{ color: 'var(--app-text-muted)' }} className="mt-1 text-xs">
            点击「+」包含目标题材，点击「⊘」排除避雷标签；当前已匹配{' '}
            <span className="font-mono-tabular font-semibold text-[#5B46F6]">{filteredCount}</span> /{' '}
            <span className="font-mono-tabular">{items.length}</span> 部作品
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search
              style={{ color: 'var(--app-text-muted)' }}
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2"
            />
            <input
              type="text"
              value={tagSearch}
              onChange={(e) => setTagSearch(e.target.value)}
              placeholder="过滤标签名称..."
              style={{
                backgroundColor: 'var(--app-input)',
                borderColor: 'var(--app-border)',
                color: 'var(--app-text)',
              }}
              className="w-48 rounded-lg border py-1.5 pl-8 pr-3 text-xs focus:border-[#5B46F6] focus:outline-none"
            />
          </div>

          {activeCount > 0 && (
            <button
              type="button"
              onClick={onClearFilters}
              style={{
                backgroundColor: 'var(--app-elevated)',
                borderColor: 'var(--app-border)',
                color: 'var(--app-text-secondary)',
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              清空条件 ({activeCount})
            </button>
          )}

          <button
            type="button"
            onClick={onApplyAndViewGallery}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#5B46F6] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#6C56FF] transition-colors whitespace-nowrap"
          >
            查看筛选画廊 ({filteredCount})
          </button>
        </div>
      </div>

      <div className="space-y-5">
        {groups.map((group) => (
          <section
            key={group.id}
            style={{ backgroundColor: 'var(--app-surface)', borderColor: 'var(--app-border)' }}
            className="rounded-xl border p-5"
          >
            <div
              style={{ borderColor: 'var(--app-divider)' }}
              className="mb-4 flex items-baseline justify-between gap-4 border-b pb-3"
            >
              <div>
                <h3 style={{ color: 'var(--app-text)' }} className="text-sm font-semibold">
                  {group.label}
                </h3>
                <p style={{ color: 'var(--app-text-muted)' }} className="mt-0.5 text-xs">
                  {group.description}
                </p>
              </div>
              <span style={{ color: 'var(--app-text-muted)' }} className="font-mono-tabular text-xs">
                {group.tags.length} 项
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {group.tags.map((tag) => {
                const count = tagCounts.get(tag) || 0;
                const state = tagFilters[tag];
                return (
                  <div
                    key={tag}
                    style={
                      state
                        ? undefined
                        : { backgroundColor: 'var(--app-elevated)', borderColor: 'var(--app-border)' }
                    }
                    className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 transition-colors ${
                      state === 'include'
                        ? 'border-[#5B46F6] bg-[#5B46F6]/15'
                        : state === 'exclude'
                        ? 'border-rose-500/60 bg-rose-500/10'
                        : ''
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span
                          style={
                            state
                              ? undefined
                              : { color: 'var(--app-text)' }
                          }
                          className={`truncate text-xs font-medium ${
                            state === 'exclude'
                              ? 'text-rose-500 line-through'
                              : state === 'include'
                              ? 'text-[#5B46F6] font-semibold'
                              : ''
                          }`}
                        >
                          {tag}
                        </span>
                        <span style={{ color: 'var(--app-text-muted)' }} className="font-mono-tabular text-[11px]">
                          {count}
                        </span>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onToggleTag(tag, 'include')}
                        title="包含该标签"
                        className={`rounded p-1 transition-colors ${
                          state === 'include'
                            ? 'bg-[#5B46F6] text-white'
                            : 'bg-black/15 text-slate-400 hover:bg-[#5B46F6]/20 hover:text-[#5B46F6]'
                        }`}
                      >
                        {state === 'include' ? <Check className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleTag(tag, 'exclude')}
                        title="排除该标签"
                        className={`rounded p-1 transition-colors ${
                          state === 'exclude'
                            ? 'bg-rose-600 text-white'
                            : 'bg-black/15 text-slate-400 hover:bg-rose-500/20 hover:text-rose-500'
                        }`}
                      >
                        <Ban className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
};
