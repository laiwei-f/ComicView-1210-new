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
      <div
        style={{ backgroundColor: 'var(--app-surface)', borderColor: 'var(--app-border)', color: 'var(--app-text)' }}
        className="w-full max-w-2xl overflow-hidden rounded-2xl border shadow-2xl"
      >
        <div
          style={{ borderColor: 'var(--app-divider)' }}
          className="flex items-center justify-between border-b px-5 py-4"
        >
          <div>
            <h3 className="text-base font-semibold">添加 / 管理组合筛选标签</h3>
            <p style={{ color: 'var(--app-text-muted)' }} className="mt-0.5 text-xs">
              当前逻辑：
              <span className="text-[#5B46F6] font-medium">
                {logic === 'AND' ? 'AND 且（全部包含）' : 'OR 或（满足其一）'}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{ color: 'var(--app-text-muted)' }}
            className="rounded-lg p-1.5 hover:bg-black/10"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          <div className="flex items-center gap-3">
            <div className="relative flex-1">
              <Search
                style={{ color: 'var(--app-text-muted)' }}
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
              />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="搜索标签..."
                style={{
                  backgroundColor: 'var(--app-input)',
                  borderColor: 'var(--app-border)',
                  color: 'var(--app-text)',
                }}
                className="w-full rounded-lg border py-2 pl-9 pr-3 text-sm focus:border-[#5B46F6] focus:outline-none"
              />
            </div>
            {activeEntries.length > 0 && (
              <button
                type="button"
                onClick={onClearAll}
                style={{
                  backgroundColor: 'var(--app-elevated)',
                  borderColor: 'var(--app-border)',
                  color: 'var(--app-text-secondary)',
                }}
                className="rounded-lg border px-3 py-2 text-xs font-medium whitespace-nowrap"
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
                    style={
                      state
                        ? undefined
                        : { backgroundColor: 'var(--app-elevated)', borderColor: 'var(--app-border)' }
                    }
                    className={`flex items-center justify-between rounded-lg border px-3 py-2 ${
                      state === 'include'
                        ? 'border-[#5B46F6] bg-[#5B46F6]/15'
                        : state === 'exclude'
                        ? 'border-rose-500/60 bg-rose-500/10'
                        : ''
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        style={state ? undefined : { color: 'var(--app-text)' }}
                        className={`truncate text-xs font-medium ${
                          state === 'exclude' ? 'text-rose-500 line-through' : ''
                        }`}
                      >
                        {tag}
                      </span>
                      <span style={{ color: 'var(--app-text-muted)' }} className="font-mono-tabular text-[11px]">
                        {count}
                      </span>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onToggleTag(tag, 'include')}
                        className={`rounded px-2 py-1 text-[11px] font-medium transition-colors ${
                          state === 'include'
                            ? 'bg-[#5B46F6] text-white'
                            : 'bg-black/15 text-slate-400 hover:bg-[#5B46F6]/20 hover:text-[#5B46F6]'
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
                            : 'bg-black/15 text-slate-400 hover:bg-rose-500/20 hover:text-rose-500'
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
              style={{ borderColor: 'var(--app-divider)' }}
              className="flex flex-wrap items-center gap-2 border-t pt-4"
            >
              <input
                type="text"
                value={presetName}
                onChange={(e) => setPresetName(e.target.value)}
                placeholder="将当前筛选存为常用组合名称..."
                style={{
                  backgroundColor: 'var(--app-input)',
                  borderColor: 'var(--app-border)',
                  color: 'var(--app-text)',
                }}
                className="flex-1 min-w-48 rounded-lg border px-3 py-1.5 text-xs focus:border-[#5B46F6] focus:outline-none"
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
