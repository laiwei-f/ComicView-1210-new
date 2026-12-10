import React, { useState } from 'react';
import { AlertTriangle, Trash2, X } from 'lucide-react';

interface ClearDataModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirmClearAll: () => void;
}

const STEP_MESSAGES = [
  '第 1/5 次确认：将清除所有已导入的漫画记录、标签与阅读进度。',
  '第 2/5 次确认：同时会删除 data 文件夹内的 JSON 索引与 WebP 封面缓存。',
  '第 3/5 次确认：自定义的常用筛选组合、评分和收藏记录也将被清空。',
  '第 4/5 次确认：此操作不可撤销！请确认你已备份需要导出的数据。',
  '第 5/5 次最终确认：点击下方红色按钮后将立即彻底清空全部数据！',
];

export const ClearDataModal: React.FC<ClearDataModalProps> = ({
  isOpen,
  onClose,
  onConfirmClearAll,
}) => {
  const [confirmStep, setConfirmStep] = useState(0);

  if (!isOpen) return null;

  const handleClose = () => {
    setConfirmStep(0);
    onClose();
  };

  const handleStepClick = () => {
    if (confirmStep < 4) {
      setConfirmStep((s) => s + 1);
    } else {
      setConfirmStep(0);
      onConfirmClearAll();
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
            <h3 className="text-base font-semibold">清空全部本地数据</h3>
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
            <p className="mt-1.5 text-sm leading-relaxed">
              {STEP_MESSAGES[confirmStep]}
            </p>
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
            {confirmStep < 4 ? `确认继续 (${confirmStep + 1}/5)` : '最终确认：立即清空 (5/5)'}
          </button>
        </div>
      </div>
    </div>
  );
};
