import React from 'react';
import { CheckCircle2, Cpu, FolderGit2, MonitorDown, X } from 'lucide-react';
import { isTauriEnv } from '../utils/localScanner';

interface TauriBuildGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const TauriBuildGuideModal: React.FC<TauriBuildGuideModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  const runningInTauri = isTauriEnv();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-2xl overflow-hidden rounded-2xl border border-[#242B3E] bg-[#111522] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#1E2538] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#5B46F6]/20 text-indigo-300">
              <MonitorDown className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-white">Tauri 桌面端 & GitHub 云端绿色 EXE 编译说明</h3>
              <p className="text-xs text-slate-400">
                当前运行环境：{runningInTauri ? 'Tauri 原生桌面客户端（已启用直读本地磁盘引擎）' : 'Web 浏览器模式（支持本地文件夹与压缩包读取）'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-[#1C2236] hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 p-5 text-xs leading-relaxed text-slate-300">
          <div className="rounded-xl border border-[#20273B] bg-[#151A2A] p-4 space-y-2">
            <div className="flex items-center gap-2 font-semibold text-white">
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              项目已内置完整 Tauri v2 + Rust 原生工程
            </div>
            <p className="text-slate-400">
              代码库中已包含 <code className="rounded bg-black/40 px-1.5 py-0.5 font-mono text-indigo-300">src-tauri/</code> 原生后端（使用纯 Rust <code className="font-mono text-indigo-300">zip</code> 与 <code className="font-mono text-indigo-300">walkdir</code> 直读本地大文件夹与 CBZ/ZIP 压缩包，无需额外安装解压软件）以及 GitHub Actions 自动化编译工作流。
            </p>
          </div>

          <div className="space-y-3">
            <h4 className="flex items-center gap-2 text-sm font-semibold text-white">
              <FolderGit2 className="h-4 w-4 text-indigo-400" />
              在 GitHub 云端编译绿色单文件 EXE 的步骤
            </h4>
            <ol className="list-decimal space-y-2 pl-5 text-slate-300">
              <li>
                将本项目代码上传或推送到您的 GitHub 仓库（确保包含 <code className="rounded bg-black/40 px-1.5 py-0.5 font-mono text-indigo-300">.github/workflows/build-tauri-portable.yml</code> 与 <code className="rounded bg-black/40 px-1.5 py-0.5 font-mono text-indigo-300">src-tauri/</code> 目录）。
              </li>
              <li>
                打开 GitHub 仓库顶部的 <strong className="text-white">Actions</strong> 标签页，选择 <strong className="text-white">Build Tauri Portable EXE (Windows)</strong> 工作流并点击 <strong className="text-white">Run workflow</strong>（或在推送代码到 <code className="font-mono text-indigo-300">main</code> 分支时自动触发）。
              </li>
              <li>
                等待约 4–6 分钟编译完成后，在工作流运行详情页底部的 <strong className="text-white">Artifacts</strong> 中下载 <code className="rounded bg-black/40 px-1.5 py-0.5 font-mono text-emerald-300">MangaFilterPro-Portable-x64</code>，解压即可获得免安装绿色单文件 <strong className="text-white">MangaFilterPro-Portable.exe</strong>。
              </li>
            </ol>
          </div>

          <div className="flex items-start gap-2.5 rounded-xl border border-indigo-500/25 bg-indigo-500/10 p-3.5 text-indigo-200">
            <Cpu className="mt-0.5 h-4 w-4 shrink-0 text-indigo-300" />
            <p>
              编译使用 <code className="font-mono">tauri build --no-bundle</code> 生成纯绿色独立可执行文件（内嵌全部前端资源与图标），在 Windows 10/11 上双击即可直接运行，无需管理员权限或安装向导。
            </p>
          </div>
        </div>

        <div className="flex justify-end border-t border-[#1E2538] px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-[#5B46F6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6C56FF]"
          >
            我知道了
          </button>
        </div>
      </div>
    </div>
  );
};
