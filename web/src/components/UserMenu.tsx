import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router';
import { meQuery, usePatchMe, type User } from '../api';
import { setTheme, useTheme } from '../theme';
import { Icon } from './Icon';
import { useMessage } from './Message';

const itemClass = 'px-3 py-2 text-sm text-ink hover:bg-raised hover:text-ink-strong';

export const themes: Record<User['theme'], string> = { system: 'System', light: 'Light', dark: 'Dark' };

export function UserMenu({ onCommandMenu, onShortcuts }: { onCommandMenu: () => void; onShortcuts: () => void }) {
  const [open, setOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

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

  /** An item that opens a dialog, which returns focus to the menu's button when it closes. */
  const dialogItem = (label: string, openDialog: () => void) => (
    <button
      type="button"
      role="menuitem"
      onClick={() => {
        button.current!.focus();
        setOpen(false);
        openDialog();
      }}
      className={`${itemClass} block w-full text-left`}
    >
      {label}
    </button>
  );

  return (
    <div className="relative" ref={container}>
      <button
        ref={button}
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
        <Link to="/profile" onClick={() => setOpen(false)} className={`${itemClass} block`} role="menuitem">Profile and preferences</Link>
        <ThemeChoice />
        {dialogItem('Command menu', onCommandMenu)}
        {dialogItem('Keyboard shortcuts', onShortcuts)}
        <a href="#" className={`${itemClass} block`} role="menuitem">Help & feedback</a>
        <div className="my-1 border-t border-line" />
        <Link to="/sign-out" onClick={() => setOpen(false)} className={`${itemClass} block`} role="menuitem">Sign out</Link>
      </div>
    </div>
  );
}

function ThemeChoice() {
  const theme = useTheme();
  const labelId = useId();
  const queryClient = useQueryClient();
  const messages = useMessage();
  const save = usePatchMe();

  /** Applies a theme right away, and goes back to the account's if it can't be saved there. */
  const choose = (chosen: User['theme']) => {
    setTheme(chosen);
    save.mutate({ theme: chosen }, {
      onError: error => {
        setTheme(queryClient.getQueryData(meQuery.queryKey)!.theme);
        messages.show(`Your theme was not saved. ${error.message}`);
      },
    });
  };

  return (
    <div role="group" aria-labelledby={labelId} className="my-1 py-1 border-y border-line">
      <div id={labelId} className="px-3 py-1 text-xs font-semibold text-ink-muted">Theme</div>
      {(Object.entries(themes) as [User['theme'], string][]).map(([value, label]) => (
        <button
          key={value}
          type="button"
          role="menuitemradio"
          aria-checked={value === theme}
          onClick={() => choose(value)}
          className={`${itemClass} w-full flex items-center justify-between text-left`}
        >
          {label}
          {value === theme && <Icon name="check" />}
        </button>
      ))}
    </div>
  );
}
