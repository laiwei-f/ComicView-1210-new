import React, { useMemo, useState } from 'react';
import { Ban, BookmarkPlus, Check, Plus, Search, X } from 'lucide-react';
import { FilterLogic, MangaItem, TagFilterState } from '../types/manga';

interface TagPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  items: MangaItem[];
  tagFilters: Record<string, TagFilterState>;
  logic: FilterLogic;
  onToggleTag: (tag: string, targetState: TagFilterState) => void;
  onClearAll: () => void;
  onSavePreset: (name: string) => void;
}

export const TagPickerModal: React.FC<TagPickerModalProps> = ({
  isOpen,
  onClose,
  items,
  tagFilters,
  logic,
  onToggleTag,
  onClearAll,
  onSavePreset,
}) => {
  const [query, setQuery] = useState('');
  const [presetName, setPresetName] = useState('');

  const allTags = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of items) {
      for (const tag of item.tags) {
        map.set(tag, (map.get(tag) || 0) + 1);
      }
    }
    return Array.from(map.entries())
      .sort((a, b) => b[1] - a[1])
      .filter(([tag]) => !query.trim() || tag.toLowerCase().includes(query.trim().toLowerCase()));
  }, [items, query]);

  if (!isOpen) return null;

  const activeEntries = Object.entries(tagFilters);

  const handleSavePreset = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = presetName.trim();
    if (!trimmed || activeEntries.length === 0) return;
    onSavePreset(trimmed);
    setPresetName('');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-2xl overflow-hidden rounded-2xl border border-[#242B3E] bg-[#111522] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#1E2538] px-5 py-4">
          <div>
            <h3 className="text-base font-semibold text-white">添加 / 管理组合筛选标签</h3>
            <p className="mt-0.5 text-xs text-slate-400">
              当前逻辑：<span className="text-indigo-300 font-medium">{logic === 'AND' ? 'AND 且（全部包含）' : 'OR 或（满足其一）'}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-[#1C2236] hover:text-white transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          <div className="flex items-center gap-3">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="搜索标签..."
                className="w-full rounded-lg border border-[#242B3E] bg-[#0B0E17] py-2 pl-9 pr-3 text-sm text-slate-100 placeholder-slate-500 focus:border-[#5B46F6] focus:outline-none"
              />
            </div>
            {activeEntries.length > 0 && (
              <button
                type="button"
                onClick={onClearAll}
                className="rounded-lg border border-[#2A324A] bg-[#171D30] px-3 py-2 text-xs font-medium text-slate-300 hover:text-white whitespace-nowrap"
              >
                全部清空
              </button>
            )}
          </div>

          <div className="max-h-72 overflow-y-auto pr-1">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {allTags.map(([tag, count]) => {
                const state = tagFilters[tag];
                return (
                  <div
                    key={tag}
                    className={`flex items-center justify-between rounded-lg border px-3 py-2 ${
                      state === 'include'
                        ? 'border-[#5B46F6] bg-[#5B46F6]/15'
                        : state === 'exclude'
                        ? 'border-rose-500/60 bg-rose-500/10'
                        : 'border-[#1E2538] bg-[#161B2B]'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`truncate text-xs font-medium ${
                          state === 'exclude' ? 'text-rose-300 line-through' : 'text-slate-200'
                        }`}
                      >
                        {tag}
                      </span>
                      <span className="font-mono-tabular text-[11px] text-slate-500">{count}</span>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onToggleTag(tag, 'include')}
                        className={`rounded px-2 py-1 text-[11px] font-medium transition-colors ${
                          state === 'include'
                            ? 'bg-[#5B46F6] text-white'
                            : 'bg-[#20273C] text-slate-300 hover:bg-[#2B3552]'
                        }`}
                      >
                        {state === 'include' ? <Check className="h-3 w-3 inline" /> : <Plus className="h-3 w-3 inline" />} 包含
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleTag(tag, 'exclude')}
                        className={`rounded px-2 py-1 text-[11px] font-medium transition-colors ${
                          state === 'exclude'
                            ? 'bg-rose-600 text-white'
                            : 'bg-[#20273C] text-slate-300 hover:bg-rose-500/20 hover:text-rose-300'
                        }`}
                      >
                        <Ban className="h-3 w-3 inline" /> 排除
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {activeEntries.length > 0 && (
            <form
              onSubmit={handleSavePreset}
              className="flex flex-wrap items-center gap-2 border-t border-[#1E2538] pt-4"
            >
              <input
                type="text"
                value={presetName}
                onChange={(e) => setPresetName(e.target.value)}
                placeholder="将当前筛选存为常用组合名称..."
                className="flex-1 min-w-48 rounded-lg border border-[#242B3E] bg-[#0B0E17] px-3 py-1.5 text-xs text-slate-100 placeholder-slate-500 focus:border-[#5B46F6] focus:outline-none"
              />
              <button
                type="submit"
                disabled={!presetName.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#5B46F6] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#6C56FF] disabled:opacity-40 whitespace-nowrap"
              >
                <BookmarkPlus className="h-3.5 w-3.5" />
                保存为常用推荐
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
