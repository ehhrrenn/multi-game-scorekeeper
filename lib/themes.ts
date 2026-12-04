// lib/themes.ts
export type ThemeId = 'newsprint' | 'clean' | 'vaporwave' | 'comic';

export type ThemeOption = {
  id: ThemeId;
  name: string;
  description: string;
  /** Colours for the picker swatch: background, surface, ink, accent. */
  swatch: [string, string, string, string];
};

export const THEMES: ThemeOption[] = [
  { id: 'newsprint', name: 'Newsprint', description: 'The original. Black ink on cream; goes dark with your phone.', swatch: ['#f6f6f2', '#ffffff', '#111111', '#c8901a'] },
  { id: 'clean', name: 'Clean', description: 'Quiet and modern. Crisp sans-serif, follows light/dark.', swatch: ['#f3f3f0', '#ffffff', '#16181b', '#2e6b52'] },
  { id: 'vaporwave', name: 'Vaporwave Mall', description: 'Neon sunset, chrome type, a grid to the horizon.', swatch: ['#ffd9f4', '#fff4fd', '#2b0a4a', '#ff2a8a'] },
  { id: 'comic', name: 'Comic Sans Catastrophe', description: 'Primary colours, halftone dots, everything wobbles.', swatch: ['#ffe94f', '#fffef4', '#1d1db8', '#ff3b30'] },
];

export const DEFAULT_THEME: ThemeId = 'newsprint';
export const THEME_STORAGE_KEY = 'scorekeeper_theme';
export const THEME_CHANGE_EVENT = 'scorekeeper-theme-change';

export function isThemeId(value: unknown): value is ThemeId {
  return THEMES.some((theme) => theme.id === value);
}

/**
 * Runs inline in <head> before first paint so the saved theme is applied without a flash.
 * Kept dependency-free on purpose: it is serialised into the page as a string.
 */
export const themeBootScript = `(function(){try{var t=localStorage.getItem('${THEME_STORAGE_KEY}');var ok=${JSON.stringify(['newsprint', 'clean', 'vaporwave', 'comic'])};document.documentElement.setAttribute('data-theme',ok.indexOf(t)>-1?t:'${DEFAULT_THEME}');}catch(e){document.documentElement.setAttribute('data-theme','${DEFAULT_THEME}');}})();`;
