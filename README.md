# MangaFilterPro — 本地漫画阅读器 & 多标签筛选
<img width="3840" height="2018" alt="image" src="https://github.com/user-attachments/assets/2dce7c96-8afe-48ff-8ec1-ff436b9557c8" />
<img width="3824" height="2015" alt="image" src="https://github.com/user-attachments/assets/ebdcba95-3170-4d07-870f-caa1319b7bb5" />


支持 **Web 浏览器** 与 **Tauri v2 桌面端（Windows 免安装绿色 EXE）** 的本地漫画管理与阅读器。

## 核心功能

- **多格式本地读取**：支持直接导入本地漫画文件夹（自动递归扫描子目录）及 `.zip` / `.cbz` 漫画压缩包，支持直接拖放文件夹或压缩包到窗口。
- **多标签布尔筛选器**：支持 `AND（全部包含）` / `OR（满足其一）` 逻辑、标签排除（避雷过滤）、常用组合推荐预设、检索语法查看复制，以及分类「标签矩阵」视图。
- **沉浸式漫画阅读器**：支持单页、双页（含封面单页偏移）、条漫下拉三种模式；支持日漫右翻（RTL）/ 左翻（LTR）、缩放适配、键盘快捷键翻页、页面目录快速跳转与阅读进度记忆。
- **元数据持久化**：支持自定义修改作品标题、画师、语言、评分与标签，自动保存收藏与阅读进度。

## GitHub 云端编译 Tauri 绿色版 EXE

1. 将本仓库代码推送到 GitHub。
2. 进入仓库的 **Actions** 页面，选择 **Build Tauri Portable EXE (Windows)** 工作流，点击 **Run workflow**（或推送 `main` 分支自动触发）。
3. 构建完成后，在运行详情页底部的 **Artifacts** 中下载 `MangaFilterPro-Portable-x64`，解压即可得到单文件免安装绿色版 `MangaFilterPro-Portable.exe`。
