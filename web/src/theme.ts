import { useSyncExternalStore } from 'react';

// The theme chosen in this browser: see ADR 0006. index.html also reads it, before the first paint.

const key = 'terminus.theme';

export type Theme = 'system' | 'light' | 'dark';

const subscribe = (onChange: () => void) => {
  window.addEventListener('storage', onChange);
  return () => window.removeEventListener('storage', onChange);
};

const read = (): Theme => {
  const saved = localStorage.getItem(key);
  return saved === 'light' || saved === 'dark' ? saved : 'system';
};

export const useTheme = () => useSyncExternalStore(subscribe, read);

/** Remembers a theme. System is the default, so it stores nothing. */
export function setTheme(theme: Theme) {
  if (theme === 'system') localStorage.removeItem(key);
  else localStorage.setItem(key, theme);
  // The browser only sends this event to other tabs.
  window.dispatchEvent(new StorageEvent('storage'));
}
