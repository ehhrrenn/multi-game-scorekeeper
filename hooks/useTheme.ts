// hooks/useTheme.ts
'use client';

import { useCallback, useSyncExternalStore } from 'react';
import { DEFAULT_THEME, isThemeId, THEME_CHANGE_EVENT, THEME_STORAGE_KEY, type ThemeId } from '../lib/themes';

function readTheme(): ThemeId {
  if (typeof window === 'undefined') {
    return DEFAULT_THEME;
  }

  const fromDom = document.documentElement.getAttribute('data-theme');
  return isThemeId(fromDom) ? fromDom : DEFAULT_THEME;
}

function subscribe(onChange: () => void): () => void {
  const handleStorage = (event: StorageEvent) => {
    if (event.key !== THEME_STORAGE_KEY) return;
    const next = isThemeId(event.newValue) ? event.newValue : DEFAULT_THEME;
    document.documentElement.setAttribute('data-theme', next);
    onChange();
  };

  window.addEventListener(THEME_CHANGE_EVENT, onChange);
  window.addEventListener('storage', handleStorage);
  return () => {
    window.removeEventListener(THEME_CHANGE_EVENT, onChange);
    window.removeEventListener('storage', handleStorage);
  };
}

/** The theme chosen on this device (stored in localStorage, applied as <html data-theme>). */
export function useTheme() {
  const theme = useSyncExternalStore(subscribe, readTheme, () => DEFAULT_THEME);

  const setTheme = useCallback((next: ThemeId) => {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Private mode etc.: the theme still applies for this visit.
    }
    document.documentElement.setAttribute('data-theme', next);
    window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
  }, []);

  return { theme, setTheme };
}
