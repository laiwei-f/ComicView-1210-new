import { AppBackgroundTheme, AppThemeConfig } from '../types/manga';

export const APP_THEMES: AppThemeConfig[] = [
  {
    id: 'midnight',
    name: '暗夜深空',
    canvasBg: '#0B0D14',
    surfaceBg: '#111522',
    elevatedBg: '#161B2B',
    borderColor: '#1E2538',
    previewHex: '#131829',
  },
  {
    id: 'obsidian',
    name: '曜石纯黑',
    canvasBg: '#050608',
    surfaceBg: '#0C0D12',
    elevatedBg: '#14161F',
    borderColor: '#1E202B',
    previewHex: '#0A0B0F',
  },
  {
    id: 'nebula',
    name: '靛蓝星云',
    canvasBg: '#0A0E1C',
    surfaceBg: '#11182D',
    elevatedBg: '#18213D',
    borderColor: '#232E52',
    previewHex: '#1A2447',
  },
  {
    id: 'forest',
    name: '森系幽绿',
    canvasBg: '#09110E',
    surfaceBg: '#0F1B17',
    elevatedBg: '#152520',
    borderColor: '#1E332C',
    previewHex: '#162B23',
  },
  {
    id: 'graphite',
    name: '暖岩暗灰',
    canvasBg: '#121215',
    surfaceBg: '#1A1A1F',
    elevatedBg: '#222229',
    borderColor: '#2E2E38',
    previewHex: '#25252D',
  },
];

export function getThemeConfig(id: AppBackgroundTheme): AppThemeConfig {
  return APP_THEMES.find((t) => t.id === id) || APP_THEMES[0];
}
