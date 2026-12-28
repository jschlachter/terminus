import { useSyncExternalStore } from 'react';

// The name of whoever uses this browser. It is a convenience, not a login: see ADR 0004.

const key = 'terminus.myName';

const subscribe = (onChange: () => void) => {
  window.addEventListener('storage', onChange);
  return () => window.removeEventListener('storage', onChange);
};

/** The remembered name, or undefined if none is set. */
export const useMyName = () => useSyncExternalStore(subscribe, () => localStorage.getItem(key) ?? undefined);

/** Remembers a trimmed name. A blank one removes it. */
export function setMyName(name: string) {
  if (name.trim()) localStorage.setItem(key, name.trim());
  else localStorage.removeItem(key);
  // The browser only sends this event to other tabs.
  window.dispatchEvent(new StorageEvent('storage'));
}
