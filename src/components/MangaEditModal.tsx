import React, { useState } from 'react';
import { FolderOpen, Plus, Save, X } from 'lucide-react';
import { GalleryLibrary, MangaItem, MangaUserOverride } from '../types/manga';

interface MangaEditModalProps {
  item: MangaItem | null;
  libraries: GalleryLibrary[];
  onClose: () => void;
  onSave: (id: string, patch: MangaUserOverride) => void;
  onOpenLocalFolder?: (item: MangaItem) => void;
}

export const MangaEditModal: React.FC<MangaEditModalProps> = ({
  item,
  libraries,
  onClose,
  onSave,
  onOpenLocalFolder,
}) => {
  const [title, setTitle] = useState(item?.title || '');
  const [author, setAuthor] = useState(item?.author || '');
  const [language, setLanguage] = useState(item?.language || 'CHINESE');
  const [rating, setRating] = useState(item ? String(item.rating) : '4.85');
  const [libraryId, setLibraryId] = useState(item?.libraryId || libraries[0]?.id || 'lib_default');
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
      libraryId,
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
      <div
        style={{ backgroundColor: 'var(--app-surface)', borderColor: 'var(--app-border)', color: 'var(--app-text)' }}
        className="w-full max-w-lg overflow-hidden rounded-2xl border shadow-2xl"
      >
        <div
          style={{ borderColor: 'var(--app-divider)' }}
          className="flex items-center justify-between border-b px-5 py-4"
        >
          <div className="min-w-0 pr-3">
            <h3 className="text-base font-semibold">编辑作品元数据与标签</h3>
            <p style={{ color: 'var(--app-text-muted)' }} className="mt-0.5 font-mono-tabular text-xs">
              {item.code} · {item.pageCount}P
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {item.sourceType !== 'demo' && onOpenLocalFolder && (
              <button
                type="button"
                onClick={() => onOpenLocalFolder(item)}
                title={item.sourcePath}
                style={{
                  backgroundColor: 'var(--app-elevated)',
                  borderColor: 'var(--app-border)',
                  color: 'var(--app-text-secondary)',
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium hover:border-amber-500/60 hover:text-amber-500"
              >
                <FolderOpen className="h-3.5 w-3.5 text-amber-500" />
                打开所在文件夹
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              style={{ color: 'var(--app-text-muted)' }}
              className="rounded-lg p-1.5 hover:bg-black/10"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {item.sourceType !== 'demo' && item.sourcePath && (
            <div
              style={{ backgroundColor: 'var(--app-input)', borderColor: 'var(--app-border)' }}
              className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-[11px]"
            >
              <span style={{ color: 'var(--app-text-muted)' }} className="truncate font-mono" title={item.sourcePath}>
                路径：{item.sourcePath}
              </span>
            </div>
          )}
          <div>
            <label style={{ color: 'var(--app-text-secondary)' }} className="block text-xs font-medium">
              作品标题
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              style={{
                backgroundColor: 'var(--app-input)',
                borderColor: 'var(--app-border)',
                color: 'var(--app-text)',
              }}
              className="mt-1.5 w-full rounded-lg border px-3 py-2 text-sm focus:border-[#5B46F6] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="col-span-2 sm:col-span-1">
              <label style={{ color: 'var(--app-text-secondary)' }} className="block text-xs font-medium">
                所属画廊库
              </label>
              <select
                value={libraryId}
                onChange={(e) => setLibraryId(e.target.value)}
                style={{
                  backgroundColor: 'var(--app-input)',
                  borderColor: 'var(--app-border)',
                  color: 'var(--app-text)',
                }}
                className="mt-1.5 w-full rounded-lg border px-2.5 py-2 text-xs focus:border-[#5B46F6] focus:outline-none"
              >
                {libraries.map((lib) => (
                  <option key={lib.id} value={lib.id}>
                    {lib.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label style={{ color: 'var(--app-text-secondary)' }} className="block text-xs font-medium">
                画师 / 社团
              </label>
              <input
                type="text"
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                style={{
                  backgroundColor: 'var(--app-input)',
                  borderColor: 'var(--app-border)',
                  color: 'var(--app-text)',
                }}
                className="mt-1.5 w-full rounded-lg border px-3 py-2 text-sm focus:border-[#5B46F6] focus:outline-none"
              />
            </div>

            <div>
              <label style={{ color: 'var(--app-text-secondary)' }} className="block text-xs font-medium">
                语言标记
              </label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                style={{
                  backgroundColor: 'var(--app-input)',
                  borderColor: 'var(--app-border)',
                  color: 'var(--app-text)',
                }}
                className="mt-1.5 w-full rounded-lg border px-2.5 py-2 text-sm focus:border-[#5B46F6] focus:outline-none"
              >
                <option value="CHINESE">CHINESE</option>
                <option value="JAPANESE">JAPANESE</option>
                <option value="ENGLISH">ENGLISH</option>
              </select>
            </div>

            <div>
              <label style={{ color: 'var(--app-text-secondary)' }} className="block text-xs font-medium">
                评分 (1-5)
              </label>
              <input
                type="number"
                step="0.01"
                min="1"
                max="5"
                value={rating}
                onChange={(e) => setRating(e.target.value)}
                style={{
                  backgroundColor: 'var(--app-input)',
                  borderColor: 'var(--app-border)',
                  color: 'var(--app-text)',
                }}
                className="mt-1.5 w-full rounded-lg border px-3 py-2 font-mono-tabular text-sm focus:border-[#5B46F6] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label style={{ color: 'var(--app-text-secondary)' }} className="block text-xs font-medium">
              作品标签
            </label>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {tags.map((tag) => (
                <span
                  key={tag}
                  style={{
                    backgroundColor: 'var(--app-chip)',
                    borderColor: 'var(--app-chip-border)',
                    color: 'var(--app-text)',
                  }}
                  className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs"
                >
                  {tag}
                  <button
                    type="button"
                    onClick={() => handleRemoveTag(tag)}
                    className="rounded-full p-0.5 opacity-60 hover:text-rose-500 hover:opacity-100"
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
                style={{
                  backgroundColor: 'var(--app-input)',
                  borderColor: 'var(--app-border)',
                  color: 'var(--app-text)',
                }}
                className="flex-1 rounded-lg border px-3 py-1.5 text-xs focus:border-[#5B46F6] focus:outline-none"
              />
              <button
                type="button"
                onClick={handleAddTag}
                style={{
                  backgroundColor: 'var(--app-elevated)',
                  borderColor: 'var(--app-border)',
                  color: 'var(--app-text)',
                }}
                className="inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-medium"
              >
                <Plus className="h-3.5 w-3.5" />
                添加
              </button>
            </div>
          </div>

          <div
            style={{ borderColor: 'var(--app-divider)' }}
            className="flex items-center justify-end gap-3 border-t pt-4"
          >
            <button
              type="button"
              onClick={onClose}
              style={{
                backgroundColor: 'var(--app-elevated)',
                borderColor: 'var(--app-border)',
                color: 'var(--app-text-secondary)',
              }}
              className="rounded-lg border px-4 py-2 text-xs font-medium"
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
