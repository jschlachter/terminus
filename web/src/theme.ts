import { useSyncExternalStore } from 'react';

// This browser's copy of the account's theme: see ADR 0007. index.html applies it before the first paint.

const key = 'terminus.theme';

export type Theme = 'system' | 'light' | 'dark';

const subscribe = (onChange: () => void) => {
  window.addEventListener('storage', onChange);
  return () => window.removeEventListener('storage', onChange);
};

/** The theme this browser uses now. */
export const currentTheme = (): Theme => {
  const saved = localStorage.getItem(key);
  return saved === 'light' || saved === 'dark' ? saved : 'system';
};

export const useTheme = () => useSyncExternalStore(subscribe, currentTheme);

// Here and not in a component, so that it works on every page and follows other tabs.
subscribe(() => {
  const theme = currentTheme();
  if (theme === 'system') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = theme;
});

/** Applies and remembers a theme. System is the default, so it stores nothing. */
export function setTheme(theme: Theme) {
  if (theme === 'system') localStorage.removeItem(key);
  else localStorage.setItem(key, theme);
  // The browser only sends this event to other tabs.
  window.dispatchEvent(new StorageEvent('storage'));
}
