import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  FolderOpen,
  ImagePlus,
  Images,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  X,
} from 'lucide-react';
import { GalleryLibrary, MangaItem, MangaPageDescriptor, MangaUserOverride } from '../types/manga';
import { convertImageToWebp } from '../utils/webpCover';

export type CustomCoverUpdate = { bytes: Uint8Array; objectUrl: string } | null | undefined;

interface MangaEditModalProps {
  item: MangaItem | null;
  libraries: GalleryLibrary[];
  onClose: () => void;
  onSave: (id: string, patch: MangaUserOverride, customCover?: CustomCoverUpdate) => void;
  onOpenLocalFolder?: (item: MangaItem) => void;
}

const PICKER_PAGE_SIZE = 12;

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

  // Custom cover staging state
  const [stagedCover, setStagedCover] = useState<CustomCoverUpdate>(undefined);
  const [coverProcessing, setCoverProcessing] = useState(false);
  const [coverError, setCoverError] = useState<string | null>(null);

  // Pick from manga pages state
  const [showPagePicker, setShowPagePicker] = useState(false);
  const [pickerPages, setPickerPages] = useState<MangaPageDescriptor[]>([]);
  const [pickerLoading, setPickerLoading] = useState(false);
  const [pickerPageNum, setPickerPageNum] = useState(1);
  const [pickerUrls, setPickerUrls] = useState<Record<number, string>>({});

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const stagedObjectUrlRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (stagedObjectUrlRef.current) {
        URL.revokeObjectURL(stagedObjectUrlRef.current);
      }
    };
  }, []);

  // Load thumbnails for visible slice when page picker is open
  useEffect(() => {
    if (!showPagePicker || pickerPages.length === 0) return;
    let cancelled = false;
    const start = (pickerPageNum - 1) * PICKER_PAGE_SIZE;
    const slice = pickerPages.slice(start, start + PICKER_PAGE_SIZE);

    (async () => {
      for (const p of slice) {
        if (cancelled) break;
        if (pickerUrls[p.index]) continue;
        try {
          const url = await p.loadUrl();
          if (!cancelled) {
            setPickerUrls((prev) => (prev[p.index] ? prev : { ...prev, [p.index]: url }));
          }
        } catch {
          // ignore individual thumbnail load failure
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [showPagePicker, pickerPages, pickerPageNum, pickerUrls]);

  if (!item) return null;

  const isCustomActive = stagedCover === null ? false : stagedCover !== undefined || Boolean(item.hasCustomCover);
  const previewCoverUrl =
    stagedCover === null
      ? item.defaultCoverUrl ?? item.coverUrl
      : stagedCover !== undefined
      ? stagedCover.objectUrl
      : item.coverUrl;

  const setNewStagedCover = (next: { bytes: Uint8Array; objectUrl: string }) => {
    if (stagedObjectUrlRef.current) {
      URL.revokeObjectURL(stagedObjectUrlRef.current);
    }
    stagedObjectUrlRef.current = next.objectUrl;
    setStagedCover(next);
  };

  const applyCoverFromSource = async (source: Blob | string) => {
    setCoverProcessing(true);
    setCoverError(null);
    try {
      const converted = await convertImageToWebp(source, 0.72);
      if (converted) {
        setNewStagedCover({ bytes: converted.bytes, objectUrl: converted.objectUrl });
        return;
      }
      if (source instanceof Blob) {
        const bytes = new Uint8Array(await source.arrayBuffer());
        const objectUrl = URL.createObjectURL(source);
        setNewStagedCover({ bytes, objectUrl });
        return;
      }
      setCoverError('无法转换该图片格式，请尝试 JPG / PNG / WebP 图片');
    } catch (err) {
      console.error('Custom cover conversion failed:', err);
      setCoverError('设置自定义封面失败，请重试');
    } finally {
      setCoverProcessing(false);
    }
  };

  const handleUploadCoverFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await applyCoverFromSource(file);
  };

  const handleOpenPagePicker = async () => {
    if (showPagePicker) {
      setShowPagePicker(false);
      return;
    }
    setShowPagePicker(true);
    if (pickerPages.length > 0) return;
    setPickerLoading(true);
    try {
      const list = await item.loadPages();
      setPickerPages(list);
      setPickerPageNum(1);
    } catch {
      setCoverError('读取漫画内页失败');
    } finally {
      setPickerLoading(false);
    }
  };

  const handleSelectPageAsCover = async (page: MangaPageDescriptor) => {
    setCoverProcessing(true);
    setCoverError(null);
    try {
      const url = pickerUrls[page.index] || (await page.loadUrl());
      await applyCoverFromSource(url);
      setShowPagePicker(false);
    } catch {
      setCoverError('选取该页作为封面失败');
      setCoverProcessing(false);
    }
  };

  const handleResetCover = () => {
    if (stagedObjectUrlRef.current) {
      URL.revokeObjectURL(stagedObjectUrlRef.current);
      stagedObjectUrlRef.current = null;
    }
    setCoverError(null);
    setStagedCover(item.hasCustomCover ? null : undefined);
  };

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
    onSave(
      item.id,
      {
        libraryId,
        title: title.trim() || item.title,
        author: author.trim() || item.author,
        language: language.trim().toUpperCase() || item.language,
        rating: Number(parsedRating.toFixed(2)),
        tags,
      },
      stagedCover
    );
    // Transfer ownership of stagedObjectUrl to App if saved
    if (stagedCover && stagedCover.objectUrl === stagedObjectUrlRef.current) {
      stagedObjectUrlRef.current = null;
    }
    onClose();
  };

  const pickerTotalPages = Math.max(1, Math.ceil(pickerPages.length / PICKER_PAGE_SIZE));
  const pickerSlice = pickerPages.slice(
    (pickerPageNum - 1) * PICKER_PAGE_SIZE,
    pickerPageNum * PICKER_PAGE_SIZE
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div
        style={{ backgroundColor: 'var(--app-surface)', borderColor: 'var(--app-border)', color: 'var(--app-text)' }}
        className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border shadow-2xl"
      >
        <div
          style={{ backgroundColor: 'var(--app-surface)', borderColor: 'var(--app-divider)' }}
          className="sticky top-0 z-10 flex items-center justify-between border-b px-5 py-4"
        >
          <div className="min-w-0 pr-3">
            <h3 className="text-base font-semibold">编辑作品元数据、封面与标签</h3>
            <p style={{ color: 'var(--app-text-muted)' }} className="mt-0.5 font-mono-tabular text-xs">
              {item.language} · {item.pageCount}P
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

          {/* Custom Cover Section */}
          <div
            style={{ backgroundColor: 'var(--app-input)', borderColor: 'var(--app-border)' }}
            className="rounded-xl border p-3.5"
          >
            <div className="flex flex-col sm:flex-row gap-4 items-start">
              <div
                className="relative h-36 w-27 shrink-0 overflow-hidden rounded-lg border border-white/10 shadow-md"
                style={{ background: item.coverGradient }}
              >
                {previewCoverUrl ? (
                  <img
                    src={previewCoverUrl}
                    alt={title || item.title}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center p-2 text-center text-[11px] text-white/80">
                    无封面图
                  </div>
                )}
                {isCustomActive && (
                  <span className="absolute left-1.5 top-1.5 rounded bg-[#5B46F6]/90 px-1.5 py-0.5 text-[10px] font-medium text-white shadow">
                    自定义
                  </span>
                )}
                {coverProcessing && (
                  <div className="absolute inset-0 flex items-center justify-center bg-black/60">
                    <Loader2 className="h-5 w-5 animate-spin text-white" />
                  </div>
                )}
              </div>

              <div className="flex-1 min-w-0 space-y-2.5">
                <div>
                  <div className="text-xs font-semibold">卡片封面设置</div>
                  <p style={{ color: 'var(--app-text-muted)' }} className="mt-0.5 text-[11px]">
                    支持上传本地图片或直接选取漫画内页作为卡片封面（自动压缩为同比例 WebP 持久化保存）。
                  </p>
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleUploadCoverFile}
                  className="hidden"
                />

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={coverProcessing}
                    onClick={() => fileInputRef.current?.click()}
                    style={{
                      backgroundColor: 'var(--app-elevated)',
                      borderColor: 'var(--app-border)',
                      color: 'var(--app-text)',
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium hover:border-[#5B46F6]/70"
                  >
                    <ImagePlus className="h-3.5 w-3.5 text-[#5B46F6]" />
                    上传本地图片
                  </button>

                  {item.pageCount > 0 && (
                    <button
                      type="button"
                      disabled={coverProcessing}
                      onClick={handleOpenPagePicker}
                      style={
                        showPagePicker
                          ? undefined
                          : {
                              backgroundColor: 'var(--app-elevated)',
                              borderColor: 'var(--app-border)',
                              color: 'var(--app-text)',
                            }
                      }
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium ${
                        showPagePicker
                          ? 'border-[#5B46F6] bg-[#5B46F6]/15 text-[#5B46F6]'
                          : 'hover:border-[#5B46F6]/70'
                      }`}
                    >
                      <Images className="h-3.5 w-3.5 text-[#5B46F6]" />
                      {showPagePicker ? '收起内页选择' : '从漫画内页挑选'}
                    </button>
                  )}

                  {isCustomActive && (
                    <button
                      type="button"
                      disabled={coverProcessing}
                      onClick={handleResetCover}
                      style={{
                        backgroundColor: 'var(--app-elevated)',
                        borderColor: 'var(--app-border)',
                        color: 'var(--app-text-secondary)',
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium hover:border-rose-500/60 hover:text-rose-500"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      恢复默认封面
                    </button>
                  )}
                </div>

                {coverError && <p className="text-[11px] text-rose-500">{coverError}</p>}
              </div>
            </div>

            {showPagePicker && (
              <div
                style={{ borderColor: 'var(--app-divider)' }}
                className="mt-3 border-t pt-3 space-y-2.5"
              >
                {pickerLoading ? (
                  <div style={{ color: 'var(--app-text-muted)' }} className="flex items-center gap-2 py-4 text-xs">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    正在读取漫画内页列表...
                  </div>
                ) : pickerPages.length === 0 ? (
                  <div style={{ color: 'var(--app-text-muted)' }} className="py-3 text-xs">
                    当前作品暂无可预览的本地内页（若在浏览器刷新后，请重新导入文件夹或压缩包后再挑选）
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                      {pickerSlice.map((p) => {
                        const thumbUrl = pickerUrls[p.index];
                        return (
                          <button
                            key={p.index}
                            type="button"
                            onClick={() => handleSelectPageAsCover(p)}
                            title={`点击将第 ${p.index + 1} 页设为封面`}
                            style={{ borderColor: 'var(--app-border)', backgroundColor: 'var(--app-elevated)' }}
                            className="group relative aspect-[3/4] overflow-hidden rounded-lg border hover:border-[#5B46F6]"
                          >
                            {thumbUrl ? (
                              <img
                                src={thumbUrl}
                                alt={`P${p.index + 1}`}
                                className="h-full w-full object-cover transition-transform duration-150 group-hover:scale-105"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center text-[10px] text-slate-400">
                                P{p.index + 1}
                              </div>
                            )}
                            <span className="absolute inset-x-0 bottom-0 bg-black/65 py-0.5 text-center font-mono-tabular text-[10px] text-white">
                              P{p.index + 1}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                    {pickerTotalPages > 1 && (
                      <div className="flex items-center justify-between text-[11px]">
                        <span style={{ color: 'var(--app-text-muted)' }} className="font-mono-tabular">
                          第 {pickerPageNum} / {pickerTotalPages} 页（共 {pickerPages.length} 页）
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={pickerPageNum <= 1}
                            onClick={() => setPickerPageNum((n) => Math.max(1, n - 1))}
                            style={{
                              backgroundColor: 'var(--app-elevated)',
                              borderColor: 'var(--app-border)',
                              color: 'var(--app-text)',
                            }}
                            className="inline-flex items-center gap-0.5 rounded border px-2 py-1 disabled:opacity-40"
                          >
                            <ChevronLeft className="h-3 w-3" />
                            上一页
                          </button>
                          <button
                            type="button"
                            disabled={pickerPageNum >= pickerTotalPages}
                            onClick={() => setPickerPageNum((n) => Math.min(pickerTotalPages, n + 1))}
                            style={{
                              backgroundColor: 'var(--app-elevated)',
                              borderColor: 'var(--app-border)',
                              color: 'var(--app-text)',
                            }}
                            className="inline-flex items-center gap-0.5 rounded border px-2 py-1 disabled:opacity-40"
                          >
                            下一页
                            <ChevronRight className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>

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
              disabled={coverProcessing}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#5B46F6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6C56FF] disabled:opacity-50"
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
