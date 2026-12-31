import { useEffect, useId, useRef, useState } from 'react';
import { setTheme, type Theme, useTheme } from '../theme';
import { Icon } from './Icon';

const itemClass = 'px-3 py-2 text-sm text-ink hover:bg-raised hover:text-ink-strong';

const themes: Record<Theme, string> = { system: 'System', light: 'Light', dark: 'Dark' };

export function UserMenu() {
  const [open, setOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (!container.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('click', onClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('click', onClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div className="relative" ref={container}>
      <button
        id="user-menu-btn"
        type="button"
        className="inline-flex items-center justify-center w-8 h-8 rounded-full border border-line-strong bg-raised text-ink hover:text-ink-strong transition-colors"
        aria-label="Open navigation menu"
        aria-expanded={open}
        aria-controls="user-menu"
        onClick={() => setOpen(!open)}
      >
        <Icon name="menu" />
      </button>
      <div
        id="user-menu"
        hidden={!open}
        className="absolute right-0 top-full mt-0.5 w-52 py-1 rounded-lg border border-line bg-surface shadow-xl shadow-black/30"
        role="menu"
        aria-labelledby="user-menu-btn"
      >
        {['Profile', 'Settings'].map(placeholder)}
        <ThemeChoice />
        {['Keyboard shortcuts', 'Help & feedback'].map(placeholder)}
        <div className="my-1 border-t border-line" />
        {placeholder('Sign out')}
      </div>
    </div>
  );
}

const placeholder = (label: string) => <a key={label} href="#" className={`${itemClass} block`} role="menuitem">{label}</a>;

function ThemeChoice() {
  const theme = useTheme();
  const labelId = useId();

  useEffect(() => {
    if (theme === 'system') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = theme;
  }, [theme]);

  return (
    <div role="group" aria-labelledby={labelId} className="my-1 py-1 border-y border-line">
      <div id={labelId} className="px-3 py-1 text-xs font-semibold text-ink-muted">Theme</div>
      {(Object.entries(themes) as [Theme, string][]).map(([value, label]) => (
        <button
          key={value}
          type="button"
          role="menuitemradio"
          aria-checked={value === theme}
          onClick={() => setTheme(value)}
          className={`${itemClass} w-full flex items-center justify-between text-left`}
        >
          {label}
          {value === theme && <Icon name="check" />}
        </button>
      ))}
    </div>
  );
}
