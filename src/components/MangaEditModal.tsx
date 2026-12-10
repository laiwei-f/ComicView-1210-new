import React, { useState } from 'react';
import { Plus, Save, X } from 'lucide-react';
import { MangaItem, MangaUserOverride } from '../types/manga';

interface MangaEditModalProps {
  item: MangaItem | null;
  onClose: () => void;
  onSave: (id: string, patch: MangaUserOverride) => void;
}

export const MangaEditModal: React.FC<MangaEditModalProps> = ({ item, onClose, onSave }) => {
  const [title, setTitle] = useState(item?.title || '');
  const [author, setAuthor] = useState(item?.author || '');
  const [language, setLanguage] = useState(item?.language || 'CHINESE');
  const [rating, setRating] = useState(item ? String(item.rating) : '4.85');
  const [tags, setTags] = useState<string[]>(item?.tags || []);
  const [newTag, setNewTag] = useState('');

  if (!item) return null;

  const handleAddTag = () => {
    const t = newTag.trim();
    if (!t || tags.includes(t)) return;
    setTags([...tags, t]);
    setNewTag('');
  };

  const handleRemoveTag = (tagToRemove: string) => {
    setTags(tags.filter((t) => t !== tagToRemove));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedRating = Math.min(5, Math.max(1, parseFloat(rating) || item.rating));
    onSave(item.id, {
      title: title.trim() || item.title,
      author: author.trim() || item.author,
      language: language.trim().toUpperCase() || item.language,
      rating: Number(parsedRating.toFixed(2)),
      tags,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-[#242B3E] bg-[#111522] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#1E2538] px-5 py-4">
          <div>
            <h3 className="text-base font-semibold text-white">编辑作品元数据与标签</h3>
            <p className="mt-0.5 font-mono-tabular text-xs text-slate-400">
              {item.code} · {item.pageCount}P
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-[#1C2236] hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          <div>
            <label className="block text-xs font-medium text-slate-300">作品标题</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-[#242B3E] bg-[#0B0E17] px-3 py-2 text-sm text-white focus:border-[#5B46F6] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-1">
              <label className="block text-xs font-medium text-slate-300">画师 / 社团</label>
              <input
                type="text"
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[#242B3E] bg-[#0B0E17] px-3 py-2 text-sm text-white focus:border-[#5B46F6] focus:outline-none"
              />
            </div>

            <div className="col-span-1">
              <label className="block text-xs font-medium text-slate-300">语言标记</label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[#242B3E] bg-[#0B0E17] px-3 py-2 text-sm text-white focus:border-[#5B46F6] focus:outline-none"
              >
                <option value="CHINESE">CHINESE</option>
                <option value="JAPANESE">JAPANESE</option>
                <option value="ENGLISH">ENGLISH</option>
              </select>
            </div>

            <div className="col-span-1">
              <label className="block text-xs font-medium text-slate-300">评分 (1.0-5.0)</label>
              <input
                type="number"
                step="0.01"
                min="1"
                max="5"
                value={rating}
                onChange={(e) => setRating(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[#242B3E] bg-[#0B0E17] px-3 py-2 font-mono-tabular text-sm text-white focus:border-[#5B46F6] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300">作品标签</label>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {tags.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1 rounded-md border border-[#2A334D] bg-[#181E30] px-2 py-1 text-xs text-slate-200"
                >
                  {tag}
                  <button
                    type="button"
                    onClick={() => handleRemoveTag(tag)}
                    className="text-slate-400 hover:text-rose-400"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>

            <div className="mt-2.5 flex gap-2">
              <input
                type="text"
                value={newTag}
                onChange={(e) => setNewTag(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddTag();
                  }
                }}
                placeholder="输入新标签后按回车添加..."
                className="flex-1 rounded-lg border border-[#242B3E] bg-[#0B0E17] px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:border-[#5B46F6] focus:outline-none"
              />
              <button
                type="button"
                onClick={handleAddTag}
                className="inline-flex items-center gap-1 rounded-lg border border-[#2B344F] bg-[#171D30] px-3 py-1.5 text-xs font-medium text-slate-200 hover:text-white"
              >
                <Plus className="h-3.5 w-3.5" />
                添加
              </button>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-[#1E2538] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#262E45] bg-[#161B2B] px-4 py-2 text-xs font-medium text-slate-300 hover:text-white"
            >
              取消
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#5B46F6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6C56FF]"
            >
              <Save className="h-3.5 w-3.5" />
              保存修改
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
