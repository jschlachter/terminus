import { useEffect, useRef, useState } from 'react';
import { Icon } from './Icon';

const itemClass = 'block px-3 py-2 text-sm text-gray-300 hover:bg-gray-800 hover:text-white';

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
        className="inline-flex items-center justify-center w-8 h-8 rounded-full border border-gray-700 bg-gray-800 text-gray-300 hover:text-white hover:bg-gray-700 transition-colors"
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
        className="absolute right-0 top-full mt-0.5 w-52 py-1 rounded-lg border border-gray-800 bg-gray-900 shadow-xl shadow-black/30"
        role="menu"
        aria-labelledby="user-menu-btn"
      >
        {['Profile', 'Settings', 'Appearance', 'Keyboard shortcuts', 'Help & feedback'].map(label => (
          <a key={label} href="#" className={itemClass} role="menuitem">{label}</a>
        ))}
        <div className="my-1 border-t border-gray-800" />
        <a href="#" className={itemClass} role="menuitem">Sign out</a>
      </div>
    </div>
  );
}
