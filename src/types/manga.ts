export type MangaSourceType = 'folder' | 'archive' | 'demo';

export type FilterLogic = 'AND' | 'OR';

export type SortOption = 'likes' | 'recent' | 'rating' | 'pages_desc' | 'pages_asc';

export type ViewMode = 'grid' | 'list';

export type TagFilterState = 'include' | 'exclude';

export type ReadingMode = 'single' | 'double' | 'webtoon';
export type ReadingDirection = 'rtl' | 'ltr';
export type FitMode = 'width' | 'height' | 'original';
export type ReaderBg = 'pitch' | 'slate' | 'paper';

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
  lastReadPage: number;
  isFavorite: boolean;
  sourceType: MangaSourceType;
  sourcePath: string;
  coverGradient: string;
  coverUrl?: string;
  loadCoverUrl?: () => Promise<string | undefined>;
  loadPages: () => Promise<MangaPageDescriptor[]>;
}

export interface MangaUserOverride {
  title?: string;
  author?: string;
  language?: string;
  rating?: number;
  likes?: number;
  tags?: string[];
  lastReadPage?: number;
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
