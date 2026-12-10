import { AppBackgroundTheme, AppThemeConfig } from '../types/manga';

export const APP_THEMES: AppThemeConfig[] = [
  {
    id: 'dark',
    name: '暗夜黑',
    isLight: false,
    canvasBg: '#0B0D14',
    surfaceBg: '#111522',
    elevatedBg: '#161B2B',
    inputBg: '#0B0E17',
    borderColor: '#1E2538',
    dividerColor: 'rgba(255, 255, 255, 0.08)',
    textPrimary: '#F1F5F9',
    textSecondary: '#CBD5E1',
    textMuted: '#94A3B8',
    cardBg: '#101420',
    chipBg: '#161B2B',
    chipBorder: '#252C40',
  },
  {
    id: 'paper',
    name: '暖纸白',
    isLight: true,
    canvasBg: '#F4EFE4',
    surfaceBg: '#FBF8F1',
    elevatedBg: '#EFE8D8',
    inputBg: '#FFFFFF',
    borderColor: '#DDD5C4',
    dividerColor: 'rgba(56, 44, 28, 0.1)',
    textPrimary: '#241F19',
    textSecondary: '#473E33',
    textMuted: '#786B5B',
    cardBg: '#FBF8F1',
    chipBg: '#EFE8D8',
    chipBorder: '#D5CBB7',
  },
  {
    id: 'mist',
    name: '柔雾灰',
    isLight: true,
    canvasBg: '#E3E7EE',
    surfaceBg: '#F1F3F7',
    elevatedBg: '#E5E9F0',
    inputBg: '#FAFBFC',
    borderColor: '#CDD3DF',
    dividerColor: 'rgba(30, 41, 59, 0.1)',
    textPrimary: '#1A202C',
    textSecondary: '#334155',
    textMuted: '#64748B',
    cardBg: '#F1F3F7',
    chipBg: '#E4E8F0',
    chipBorder: '#C7CFDC',
  },
];

export function getThemeConfig(id: AppBackgroundTheme): AppThemeConfig {
  return APP_THEMES.find((t) => t.id === id) || APP_THEMES[0];
}

export function getNextThemeId(current: AppBackgroundTheme): AppBackgroundTheme {
  const idx = APP_THEMES.findIndex((t) => t.id === current);
  const next = APP_THEMES[(idx + 1) % APP_THEMES.length];
  return next.id;
}
