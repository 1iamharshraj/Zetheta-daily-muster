export type Theme = 'light' | 'dark' | 'system';
export const THEME_COOKIE = 'muster-theme';
export const asTheme = (v?: string): Theme => (v === 'light' || v === 'dark' ? v : 'system');

/** Desktop sidebar: 'rail' = collapsed to icons. */
export const SIDE_COOKIE = 'muster-side';
