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

export type AppBackgroundTheme = 'dark' | 'paper' | 'mist';
export type ReaderBg = AppBackgroundTheme;

export interface AppThemeConfig {
  id: AppBackgroundTheme;
  name: string;
  isLight: boolean;
  canvasBg: string;
  surfaceBg: string;
  elevatedBg: string;
  inputBg: string;
  borderColor: string;
  dividerColor: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  cardBg: string;
  chipBg: string;
  chipBorder: string;
}

export interface GalleryLibrary {
  id: string;
  name: string;
  createdAt: number;
}

export interface ReaderSettings {
  readingMode: ReadingMode;
  direction: ReadingDirection;
  fitMode: FitMode;
  zoom: number;
  webtoonWidth: number;
  doublePageGap: number;
  autoStitchSpread: boolean;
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
  libraryId: string;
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
  defaultCoverUrl?: string;
  hasCustomCover?: boolean;
  coverWebpBytes?: Uint8Array;
  loadCoverUrl?: () => Promise<string | undefined>;
  loadPages: () => Promise<MangaPageDescriptor[]>;
}

export interface StoredMangaRecord {
  id: string;
  libraryId: string;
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

export interface PageBookmark {
  pageIndex: number;
  note?: string;
  createdAt: number;
  updatedAt: number;
}

export interface MangaUserOverride {
  libraryId?: string;
  title?: string;
  author?: string;
  language?: string;
  rating?: number;
  likes?: number;
  tags?: string[];
  lastReadPage?: number;
  isCompleted?: boolean;
  isFavorite?: boolean;
  customCoverFileName?: string;
  readerSettings?: ReaderSettings;
  manualStitches?: Record<number, boolean>;
  pageBookmarks?: Record<number, PageBookmark>;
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

export interface PortableSettingsBundle {
  showDemo: boolean;
  deletedIds: string[];
  overrides: Record<string, MangaUserOverride>;
  customPresets: FilterPreset[];
  readerSettings: ReaderSettings;
  appTheme: AppBackgroundTheme;
  cardWidth: number;
  galleryPageSize?: number;
  nextAddedOrder: number;
}
