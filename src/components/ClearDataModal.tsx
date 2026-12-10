import React, { useEffect, useState } from 'react';
import { AlertTriangle, FolderX, Layers, Trash2, X } from 'lucide-react';
import { GalleryLibrary } from '../types/manga';

interface ClearDataModalProps {
  isOpen: boolean;
  libraries: GalleryLibrary[];
  activeLibraryId: string;
  libraryCounts: Map<string, number>;
  onClose: () => void;
  onConfirmClearLibrary: (libraryId: string) => void;
  onConfirmClearAll: () => void;
}

type ClearScope = 'library' | 'all';

export const ClearDataModal: React.FC<ClearDataModalProps> = ({
  isOpen,
  libraries,
  activeLibraryId,
  libraryCounts,
  onClose,
  onConfirmClearLibrary,
  onConfirmClearAll,
}) => {
  const [scope, setScope] = useState<ClearScope>('library');
  const [targetLibraryId, setTargetLibraryId] = useState<string>(activeLibraryId);
  const [confirmStep, setConfirmStep] = useState(0);

  useEffect(() => {
    if (isOpen) {
      setTargetLibraryId(activeLibraryId);
      setScope('library');
      setConfirmStep(0);
    }
  }, [isOpen, activeLibraryId]);

  if (!isOpen) return null;

  const selectedLib = libraries.find((l) => l.id === targetLibraryId) || libraries[0];
  const selectedLibCount = selectedLib ? libraryCounts.get(selectedLib.id) || 0 : 0;

  const stepMessages =
    scope === 'library'
      ? [
          `第 1/5 次确认：将清空画廊库「${selectedLib?.name || '目标仓库'}」内的 ${selectedLibCount} 部作品记录与阅读进度。`,
          `第 2/5 次确认：同时会删除该仓库对应的 WebP 封面缓存文件，其它画廊库保持不变。`,
          `第 3/5 次确认：该仓库内作品的自定义标签、评分、收藏与进度将被重置或清除。`,
          `第 4/5 次确认：此操作不可撤销！请确认你已备份需要的数据。`,
          `第 5/5 次最终确认：点击下方红色按钮后将立即清空「${selectedLib?.name || '当前仓库'}」！`,
        ]
      : [
          '第 1/5 次确认：将清除所有画廊库中的已导入漫画记录、标签与阅读进度。',
          '第 2/5 次确认：同时会删除独立 data 文件夹内的 JSON 索引与全部 WebP 封面缓存。',
          '第 3/5 次确认：所有自建画廊库、常用筛选组合、评分和收藏记录也将被清空。',
          '第 4/5 次确认：此操作不可撤销！请确认你已备份需要导出的数据。',
          '第 5/5 次最终确认：点击下方红色按钮后将立即彻底清空全部本地数据！',
        ];

  const handleClose = () => {
    setConfirmStep(0);
    onClose();
  };

  const handleChangeScope = (nextScope: ClearScope) => {
    setScope(nextScope);
    setConfirmStep(0);
  };

  const handleStepClick = () => {
    if (confirmStep < 4) {
      setConfirmStep((s) => s + 1);
    } else {
      setConfirmStep(0);
      if (scope === 'library' && selectedLib) {
        onConfirmClearLibrary(selectedLib.id);
      } else {
        onConfirmClearAll();
      }
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div
        style={{ backgroundColor: 'var(--app-surface)', color: 'var(--app-text)' }}
        className="w-full max-w-md overflow-hidden rounded-2xl border border-rose-500/40 shadow-2xl"
      >
        <div
          style={{ borderColor: 'var(--app-divider)' }}
          className="flex items-center justify-between border-b px-5 py-4"
        >
          <div className="flex items-center gap-2.5 text-rose-500">
            <AlertTriangle className="h-5 w-5" />
            <h3 className="text-base font-semibold">清空本地数据</h3>
          </div>
          <button
            type="button"
            onClick={handleClose}
            style={{ color: 'var(--app-text-muted)' }}
            className="rounded-lg p-1.5 hover:bg-black/10"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          {/* Scope Selector: Single Repository vs All Data */}
          <div>
            <span style={{ color: 'var(--app-text-muted)' }} className="block text-xs font-medium mb-2">
              选择清空范围（切换范围会重置确认次数）
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleChangeScope('library')}
                style={
                  scope === 'library'
                    ? undefined
                    : {
                        backgroundColor: 'var(--app-elevated)',
                        borderColor: 'var(--app-border)',
                        color: 'var(--app-text-secondary)',
                      }
                }
                className={`flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                  scope === 'library'
                    ? 'border-rose-500 bg-rose-500/15 text-rose-500'
                    : 'hover:border-rose-500/40'
                }`}
              >
                <FolderX className="h-3.5 w-3.5" />
                清空单个仓库
              </button>
              <button
                type="button"
                onClick={() => handleChangeScope('all')}
                style={
                  scope === 'all'
                    ? undefined
                    : {
                        backgroundColor: 'var(--app-elevated)',
                        borderColor: 'var(--app-border)',
                        color: 'var(--app-text-secondary)',
                      }
                }
                className={`flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                  scope === 'all'
                    ? 'border-rose-500 bg-rose-500/15 text-rose-500'
                    : 'hover:border-rose-500/40'
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                清空全部数据
              </button>
            </div>

            {scope === 'library' && (
              <div className="mt-2.5">
                <label
                  style={{ color: 'var(--app-text-muted)' }}
                  className="block text-[11px] mb-1"
                >
                  目标画廊库（仓库）：
                </label>
                <select
                  value={selectedLib?.id || ''}
                  onChange={(e) => {
                    setTargetLibraryId(e.target.value);
                    setConfirmStep(0);
                  }}
                  style={{
                    backgroundColor: 'var(--app-input)',
                    borderColor: 'var(--app-border)',
                    color: 'var(--app-text)',
                  }}
                  className="w-full rounded-lg border px-3 py-2 text-xs focus:border-rose-500 focus:outline-none"
                >
                  {libraries.map((lib) => (
                    <option key={lib.id} value={lib.id}>
                      {lib.name}（{libraryCounts.get(lib.id) || 0} 部作品）
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Step Progress Bar */}
          <div className="grid grid-cols-5 gap-1.5">
            {[0, 1, 2, 3, 4].map((idx) => (
              <div
                key={idx}
                className={`h-1.5 rounded-full transition-colors ${
                  idx <= confirmStep ? 'bg-rose-500' : 'bg-black/15'
                }`}
              />
            ))}
          </div>

          <div className="rounded-xl border border-rose-500/25 bg-rose-500/10 p-4">
            <p className="font-mono-tabular text-xs font-semibold text-rose-500">
              安全确认进度：{confirmStep + 1} / 5
            </p>
            <p className="mt-1.5 text-sm leading-relaxed">{stepMessages[confirmStep]}</p>
          </div>

          <p style={{ color: 'var(--app-text-muted)' }} className="text-xs">
            为防止误操作导致本地记录与封面丢失，需要连续点击确认 5 次才可执行清空。
          </p>
        </div>

        <div
          style={{ borderColor: 'var(--app-divider)' }}
          className="flex items-center justify-end gap-3 border-t px-5 py-4"
        >
          <button
            type="button"
            onClick={handleClose}
            style={{
              backgroundColor: 'var(--app-elevated)',
              borderColor: 'var(--app-border)',
              color: 'var(--app-text-secondary)',
            }}
            className="rounded-lg border px-4 py-2 text-xs font-medium"
          >
            取消并退出
          </button>
          <button
            type="button"
            onClick={handleStepClick}
            className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-white transition-colors ${
              confirmStep === 4
                ? 'bg-rose-600 hover:bg-rose-500'
                : 'bg-rose-600/85 hover:bg-rose-600'
            }`}
          >
            <Trash2 className="h-3.5 w-3.5" />
            {confirmStep < 4
              ? `确认继续 (${confirmStep + 1}/5)`
              : scope === 'library'
              ? '最终确认：清空此仓库 (5/5)'
              : '最终确认：全部清空 (5/5)'}
          </button>
        </div>
      </div>
    </div>
  );
};
