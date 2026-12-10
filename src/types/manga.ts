export type MangaSourceType = 'folder' | 'archive' | 'demo';

export type FilterLogic = 'AND' | 'OR';

export type SortOption =
  | 'likes'
  | 'added_desc'
  | 'added_asc'
  | 'rating'
  | 'pages_desc'
  | 'pages_asc';

export type CompletionFilter = 'all' | 'unread' | 'reading' | 'completed';

export type ViewMode = 'grid' | 'list';

export type TagFilterState = 'include' | 'exclude';

export type ReadingMode = 'single' | 'double' | 'webtoon';
export type ReadingDirection = 'rtl' | 'ltr';
export type FitMode = 'contain' | 'height' | 'width' | 'original';
export type ReaderBg = 'pitch' | 'slate' | 'indigo' | 'paper' | 'sage';

export type AppBackgroundTheme = 'midnight' | 'obsidian' | 'nebula' | 'forest' | 'graphite';

export interface AppThemeConfig {
  id: AppBackgroundTheme;
  name: string;
  canvasBg: string;
  surfaceBg: string;
  elevatedBg: string;
  borderColor: string;
  previewHex: string;
}

export interface ReaderSettings {
  readingMode: ReadingMode;
  direction: ReadingDirection;
  fitMode: FitMode;
  zoom: number;
  coverOffset: boolean;
  bgColor: ReaderBg;
}

export interface MangaPageDescriptor {
  index: number;
  name: string;
  loadUrl: () => Promise<string>;
}

export interface MangaItem {
  id: string;
  code: string;
  title: string;
  author: string;
  language: string;
  pageCount: number;
  rating: number;
  likes: number;
  tags: string[];
  addedAt: number;
  addedOrder: number;
  lastReadPage: number;
  isCompleted: boolean;
  isFavorite: boolean;
  sourceType: MangaSourceType;
  sourcePath: string;
  coverGradient: string;
  coverFileName?: string;
  coverUrl?: string;
  coverWebpBytes?: Uint8Array;
  loadCoverUrl?: () => Promise<string | undefined>;
  loadPages: () => Promise<MangaPageDescriptor[]>;
}

export interface StoredMangaRecord {
  id: string;
  code: string;
  title: string;
  author: string;
  language: string;
  pageCount: number;
  rating: number;
  likes: number;
  tags: string[];
  addedAt: number;
  addedOrder: number;
  lastReadPage: number;
  isCompleted: boolean;
  isFavorite: boolean;
  sourceType: MangaSourceType;
  sourcePath: string;
  coverGradient: string;
  coverFileName?: string;
}

export interface MangaUserOverride {
  title?: string;
  author?: string;
  language?: string;
  rating?: number;
  likes?: number;
  tags?: string[];
  lastReadPage?: number;
  isCompleted?: boolean;
  isFavorite?: boolean;
}

export interface FilterPreset {
  id: string;
  name: string;
  includeTags: string[];
  excludeTags: string[];
  logic: FilterLogic;
  isBuiltIn?: boolean;
}

export interface TagCategoryGroup {
  id: string;
  label: string;
  description: string;
  tags: string[];
}
