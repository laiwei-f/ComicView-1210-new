import { FilterPreset, MangaItem, MangaPageDescriptor, TagCategoryGroup } from '../types/manga';
import { DEFAULT_LIBRARY_ID } from '../utils/storage';

export const BUILTIN_PRESETS: FilterPreset[] = [
  {
    id: 'preset_pure_romance',
    name: '纯爱精选',
    includeTags: ['纯爱甜宠'],
    excludeTags: ['悬疑惊悚'],
    logic: 'AND',
    isBuiltIn: true,
  },
  {
    id: 'preset_school',
    name: '学园日常',
    includeTags: ['校园日常', '青春群像'],
    excludeTags: [],
    logic: 'OR',
    isBuiltIn: true,
  },
  {
    id: 'preset_scifi',
    name: '科幻机甲',
    includeTags: ['科幻机甲'],
    excludeTags: [],
    logic: 'AND',
    isBuiltIn: true,
  },
  {
    id: 'preset_safe_heal',
    name: '治愈避雷过滤组',
    includeTags: ['治愈系'],
    excludeTags: ['悬疑惊悚', '暗黑致郁'],
    logic: 'AND',
    isBuiltIn: true,
  },
  {
    id: 'preset_hd_collection',
    name: '高清画集 #704483 风格',
    includeTags: ['高清重置'],
    excludeTags: [],
    logic: 'AND',
    isBuiltIn: true,
  },
];

export const TAG_CATEGORIES: TagCategoryGroup[] = [
  {
    id: 'genre',
    label: '题材与世界观',
    description: '按故事题材、背景设定或主线基调进行多维筛选',
    tags: [
      '纯爱甜宠',
      '校园日常',
      '青春群像',
      '奇幻冒险',
      '科幻机甲',
      '悬疑推理',
      '治愈系',
      '美食料理',
      '古风武侠',
      '暗黑致郁',
      '悬疑惊悚',
    ],
  },
  {
    id: 'character',
    label: '角色与关系',
    description: '主角设定、人物关系与核心互动标签',
    tags: [
      '青梅竹马',
      '学生会长',
      '双主角',
      '社团活动',
      '机械少女',
      '旅行者',
      '侦探搭档',
      '导师弟子',
    ],
  },
  {
    id: 'format',
    label: '版本与来源',
    description: '画质版本、装帧形式及本地导入文件格式',
    tags: [
      '单行本',
      '短篇集',
      '全彩',
      '高清重置',
      '本地文件夹',
      '压缩包漫画',
    ],
  },
];

function createDemoMangaSvgPage(
  title: string,
  author: string,
  code: string,
  pageIndex: number,
  totalPages: number,
  accentHex: string
): string {
  const pageNo = pageIndex + 1;
  const isCover = pageIndex === 0;

  const panels = isCover
    ? `
      <rect x="64" y="90" width="672" height="960" rx="12" fill="#141827" stroke="${accentHex}" stroke-width="2.5" stroke-opacity="0.7" />
      <rect x="92" y="120" width="616" height="440" rx="8" fill="url(#coverPanelGrad)" />
      <circle cx="400" cy="310" r="115" fill="${accentHex}" fill-opacity="0.16" />
      <circle cx="400" cy="310" r="78" fill="${accentHex}" fill-opacity="0.28" />
      <path d="M290 430 Q400 280 510 430" stroke="#e2e8f0" stroke-width="3" fill="none" opacity="0.65" />
      <text x="112" y="164" fill="#94a3b8" font-family="monospace" font-size="18">${code} · COVER EDITION</text>
      <text x="400" y="660" text-anchor="middle" fill="#f8fafc" font-family="sans-serif" font-weight="700" font-size="30">${escapeXml(
        title.slice(0, 20)
      )}</text>
      <text x="400" y="708" text-anchor="middle" fill="#f8fafc" font-family="sans-serif" font-weight="700" font-size="28">${escapeXml(
        title.slice(20, 40)
      )}</text>
      <text x="400" y="782" text-anchor="middle" fill="#cbd5e1" font-family="sans-serif" font-size="20">作者 / 社团：${escapeXml(
        author
      )}</text>
      <rect x="260" y="885" width="280" height="44" rx="8" fill="${accentHex}" fill-opacity="0.22" stroke="${accentHex}" stroke-opacity="0.6" />
      <text x="400" y="914" text-anchor="middle" fill="#e2e8f0" font-family="monospace" font-size="16">TOTAL ${totalPages} PAGES · SAMPLE</text>
    `
    : `
      <!-- Top Wide Manga Panel -->
      <rect x="64" y="76" width="672" height="295" rx="6" fill="#f8fafc" stroke="#1e293b" stroke-width="4" />
      <path d="M90 340 L260 155 L420 295 L575 180 L710 340 Z" fill="#e2e8f0" />
      <circle cx="620" cy="145" r="36" fill="${accentHex}" fill-opacity="0.25" />
      <ellipse cx="235" cy="160" rx="110" ry="42" fill="#ffffff" stroke="#0f172a" stroke-width="2.5" />
      <text x="235" y="165" text-anchor="middle" fill="#0f172a" font-family="sans-serif" font-weight="600" font-size="17">第 ${pageNo} 页分镜场景</text>

      <!-- Middle Split Panels -->
      <rect x="64" y="395" width="324" height="320" rx="6" fill="#f1f5f9" stroke="#1e293b" stroke-width="4" />
      <line x1="90" y1="430" x2="355" y2="685" stroke="#94a3b8" stroke-width="2" stroke-dasharray="6 6" />
      <rect x="115" y="455" width="215" height="68" rx="34" fill="#ffffff" stroke="#0f172a" stroke-width="2.5" />
      <text x="222" y="495" text-anchor="middle" fill="#0f172a" font-family="sans-serif" font-size="16">示例分镜阅读预览 (${pageNo}/${totalPages})</text>

      <rect x="412" y="395" width="324" height="320" rx="6" fill="#ffffff" stroke="#1e293b" stroke-width="4" />
      <path d="M445 660 Q575 460 705 660" fill="none" stroke="${accentHex}" stroke-width="4" stroke-opacity="0.6" />
      <text x="574" y="545" text-anchor="middle" fill="#334155" font-family="sans-serif" font-weight="600" font-size="18">${escapeXml(
        author
      )}</text>

      <!-- Bottom Action Panel -->
      <rect x="64" y="739" width="672" height="325" rx="6" fill="#f8fafc" stroke="#1e293b" stroke-width="4" />
      <rect x="108" y="775" width="584" height="72" rx="10" fill="#ffffff" stroke="#0f172a" stroke-width="2" />
      <text x="400" y="818" text-anchor="middle" fill="#0f172a" font-family="sans-serif" font-size="17">支持点击左上角「导入文件夹 / 压缩包」加载您自己的本地漫画</text>
      <text x="400" y="1028" text-anchor="middle" fill="#64748b" font-family="monospace" font-size="15">PAGE ${String(
        pageNo
      ).padStart(2, '0')} / ${String(totalPages).padStart(2, '0')} · ${code}</text>
    `;

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="800" height="1140" viewBox="0 0 800 1140">
      <defs>
        <linearGradient id="coverPanelGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${accentHex}" stop-opacity="0.35" />
          <stop offset="100%" stop-color="#0f172a" stop-opacity="0.95" />
        </linearGradient>
      </defs>
      <rect width="800" height="1140" fill="${isCover ? '#0d101c' : '#e2e8f0'}" />
      ${panels}
    </svg>
  `.trim();

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

interface RawDemoEntry {
  id: string;
  code: string;
  title: string;
  author: string;
  language: string;
  pageCount: number;
  rating: number;
  likes: number;
  tags: string[];
  gradient: string;
  accent: string;
  daysAgo: number;
}

const RAW_DEMO_LIST: RawDemoEntry[] = [
  {
    id: 'demo_532840',
    code: '#532840',
    title: '[Circle PureHeart] 学长，我难道不行吗？青梅竹马的盛夏告白 [中文汉化]',
    author: 'Hisasi',
    language: 'CHINESE',
    pageCount: 34,
    rating: 4.95,
    likes: 39800,
    tags: ['纯爱甜宠', '青梅竹马', '校园日常'],
    gradient: 'linear-gradient(155deg, #541724 0%, #2b0f18 55%, #120b10 100%)',
    accent: '#e11d48',
    daysAgo: 2,
  },
  {
    id: 'demo_704483',
    code: '#704483',
    title: '[IAPOC] 学园特务防卫队·星穹观测部活动记录 (中文汉化) [DL版]',
    author: 'IAPOC',
    language: 'CHINESE',
    pageCount: 242,
    rating: 4.88,
    likes: 32410,
    tags: ['校园日常', '科幻机甲', '高清重置', '单行本'],
    gradient: 'linear-gradient(155deg, #4b156f 0%, #240c3c 55%, #100b1a 100%)',
    accent: '#8b5cf6',
    daysAgo: 5,
  },
  {
    id: 'demo_620541',
    code: '#620541',
    title: '[Circle VanillaSky] 眼镜班长与放学后的安静图书馆 [中文汉化]',
    author: 'Hisasi',
    language: 'CHINESE',
    pageCount: 42,
    rating: 4.9,
    likes: 31050,
    tags: ['纯爱甜宠', '校园日常', '学生会长', '青梅竹马'],
    gradient: 'linear-gradient(155deg, #642619 0%, #31140f 55%, #120c0e 100%)',
    accent: '#f97316',
    daysAgo: 1,
  },
  {
    id: 'demo_684120',
    code: '#684120',
    title: '[Hisasi] 纯真可怜的她与盛夏微风中的同桌日常 (中文汉化)',
    author: 'Hisasi',
    language: 'CHINESE',
    pageCount: 64,
    rating: 4.92,
    likes: 28540,
    tags: ['纯爱甜宠', '治愈系', '短篇集'],
    gradient: 'linear-gradient(155deg, #7c300f 0%, #39180a 55%, #140d0a 100%)',
    accent: '#f59e0b',
    daysAgo: 8,
  },
  {
    id: 'demo_648312',
    code: '#648312',
    title: '[Mizuryu Kei] 碧海晴空巡礼·夏日花火祭典全记录 2026 (中文汉化)',
    author: '水龙敬',
    language: 'CHINESE',
    pageCount: 128,
    rating: 4.62,
    likes: 25900,
    tags: ['青春群像', '治愈系', '全彩', '高清重置'],
    gradient: 'linear-gradient(155deg, #13556d 0%, #0b2a3b 55%, #0a121a 100%)',
    accent: '#06b6d4',
    daysAgo: 4,
  },
  {
    id: 'demo_591024',
    code: '#591024',
    title: '[Aegis Studio] 轨道电梯第七扇区：机械少女的黎明协议 [全彩版]',
    author: 'Kurose',
    language: 'CHINESE',
    pageCount: 96,
    rating: 4.86,
    likes: 22480,
    tags: ['科幻机甲', '机械少女', '全彩', '高清重置'],
    gradient: 'linear-gradient(155deg, #1f3d7a 0%, #101f44 55%, #0b101e 100%)',
    accent: '#3b82f6',
    daysAgo: 11,
  },
  {
    id: 'demo_512908',
    code: '#512908',
    title: '[Mori茶屋] 深山古寺的四季茶点笔记·秋枫篇 (中文汉化)',
    author: 'Morikura',
    language: 'CHINESE',
    pageCount: 48,
    rating: 4.94,
    likes: 21340,
    tags: ['治愈系', '美食料理', '短篇集'],
    gradient: 'linear-gradient(155deg, #1e5745 0%, #0f2c25 55%, #0b1413 100%)',
    accent: '#10b981',
    daysAgo: 3,
  },
  {
    id: 'demo_663410',
    code: '#663410',
    title: '[Nocturne Press] 雾都钟楼事件簿：第七位证人的不在场证明',
    author: 'Sakurai',
    language: 'CHINESE',
    pageCount: 184,
    rating: 4.89,
    likes: 19820,
    tags: ['悬疑推理', '侦探搭档', '单行本'],
    gradient: 'linear-gradient(155deg, #3b2d5f 0%, #1d1633 55%, #0e0c18 100%)',
    accent: '#a855f7',
    daysAgo: 14,
  },
  {
    id: 'demo_490122',
    code: '#490122',
    title: '[Azure Horizon] 边境风车村与旅途中的魔法炼金工坊 [中文汉化]',
    author: 'Natsuki',
    language: 'CHINESE',
    pageCount: 76,
    rating: 4.81,
    likes: 18450,
    tags: ['奇幻冒险', '旅行者', '治愈系'],
    gradient: 'linear-gradient(155deg, #1b4f6e 0%, #0f283b 55%, #0a121b 100%)',
    accent: '#0ea5e9',
    daysAgo: 7,
  },
  {
    id: 'demo_718205',
    code: '#718205',
    title: '[竹林剑馆] 朔月刀鸣：江南雨巷的最后一位铸剑师 (中文精校)',
    author: 'Ren',
    language: 'CHINESE',
    pageCount: 152,
    rating: 4.91,
    likes: 17690,
    tags: ['古风武侠', '导师弟子', '单行本'],
    gradient: 'linear-gradient(155deg, #4b3824 0%, #251b12 55%, #110e0c 100%)',
    accent: '#eab308',
    daysAgo: 16,
  },
  {
    id: 'demo_609341',
    code: '#609341',
    title: '[PaperPlane] 毕业前夕的屋顶天文台与未寄出的信笺',
    author: 'Hoshino',
    language: 'CHINESE',
    pageCount: 38,
    rating: 4.93,
    likes: 16210,
    tags: ['纯爱甜宠', '青春群像', '社团活动'],
    gradient: 'linear-gradient(155deg, #5d2148 0%, #2d1126 55%, #120b12 100%)',
    accent: '#ec4899',
    daysAgo: 6,
  },
  {
    id: 'demo_548192',
    code: '#548192',
    title: '[Abyssal Ink] 寒夜灯塔守望者与雾海迷航手记 [精装收藏版]',
    author: 'Kurosawa',
    language: 'CHINESE',
    pageCount: 112,
    rating: 4.77,
    likes: 14880,
    tags: ['悬疑推理', '悬疑惊悚', '暗黑致郁'],
    gradient: 'linear-gradient(155deg, #2b3248 0%, #151926 55%, #0a0c12 100%)',
    accent: '#6366f1',
    daysAgo: 20,
  },
  {
    id: 'demo_672019',
    code: '#672019',
    title: '[Bistro Night] 深夜商店街的关东煮摊与归途故事集',
    author: 'Tachibana',
    language: 'CHINESE',
    pageCount: 54,
    rating: 4.85,
    likes: 13920,
    tags: ['美食料理', '治愈系', '短篇集'],
    gradient: 'linear-gradient(155deg, #683918 0%, #331c0d 55%, #130e0b 100%)',
    accent: '#fb923c',
    daysAgo: 9,
  },
  {
    id: 'demo_599103',
    code: '#599103',
    title: '[Stellar Lab] 零号机甲测试驾驶日志：木星轨道环流篇',
    author: 'Takahashi',
    language: 'JAPANESE',
    pageCount: 140,
    rating: 4.83,
    likes: 12740,
    tags: ['科幻机甲', '双主角', '高清重置'],
    gradient: 'linear-gradient(155deg, #1b3863 0%, #0d1d38 55%, #090f1c 100%)',
    accent: '#38bdf8',
    daysAgo: 12,
  },
  {
    id: 'demo_631088',
    code: '#631088',
    title: '[Moonlight Guild] 浮空城图书馆与沉默的古籍修复师',
    author: 'Minato',
    language: 'ENGLISH',
    pageCount: 88,
    rating: 4.79,
    likes: 11560,
    tags: ['奇幻冒险', '旅行者', '双主角'],
    gradient: 'linear-gradient(155deg, #3c225c 0%, #1d1230 55%, #0d0a16 100%)',
    accent: '#c084fc',
    daysAgo: 15,
  },
];

export function buildDemoLibrary(): MangaItem[] {
  const now = Date.now();
  return RAW_DEMO_LIST.map((entry, idx) => ({
    id: entry.id,
    libraryId: DEFAULT_LIBRARY_ID,
    code: entry.code,
    title: entry.title,
    author: entry.author,
    language: entry.language,
    pageCount: entry.pageCount,
    rating: entry.rating,
    likes: entry.likes,
    tags: entry.tags,
    addedAt: now - entry.daysAgo * 86400_000,
    addedOrder: RAW_DEMO_LIST.length - idx,
    lastReadPage: 0,
    isCompleted: false,
    isFavorite: false,
    sourceType: 'demo',
    sourcePath: `sample://${entry.id}`,
    coverGradient: entry.gradient,
    loadPages: async (): Promise<MangaPageDescriptor[]> =>
      Array.from({ length: entry.pageCount }, (_, pIdx) => ({
        index: pIdx,
        name: `page_${String(pIdx + 1).padStart(3, '0')}.svg`,
        loadUrl: async () =>
          createDemoMangaSvgPage(entry.title, entry.author, entry.code, pIdx, entry.pageCount, entry.accent),
      })),
  }));
}
