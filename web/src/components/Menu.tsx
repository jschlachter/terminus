import { type KeyboardEvent, type ReactNode, useId, useLayoutEffect, useRef, useState } from 'react';
import { Icon } from './Icon';

/** The height of the sticky header, which would cover a menu that opens upward. */
const headerHeight = 96;

/** A button that opens a menu of options, one of which is the current value. */
export function Menu<T extends string>({ label, value, options, pending, onChoose, className, children }: {
  label: string;
  value: T;
  options: Record<T, string>;
  pending: boolean;
  /** Called with a new value, not when the current one is chosen again. */
  onChoose: (value: T) => void;
  className: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [above, setAbove] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useLayoutEffect(() => {
    if (!open) return;
    const { top, bottom } = button.current!.getBoundingClientRect();
    const height = menu.current!.offsetHeight;
    setAbove(bottom + height > window.innerHeight && top - height > headerHeight);
    menu.current!.querySelector<HTMLElement>('[aria-checked=true]')!.focus();
  }, [open]);

  const close = () => {
    button.current!.focus();
    setOpen(false);
  };

  const onMenuKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Tab') return close(); // Tab then continues from the button.
    if (e.key === 'Escape') {
      e.preventDefault();
      return close();
    }
    const items = [...menu.current!.querySelectorAll<HTMLElement>('[role=menuitemradio]')];
    const index = items.indexOf(document.activeElement as HTMLElement);
    const next = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: -1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    items.at(next % items.length)!.focus();
  };

  return (
    <span
      className="relative shrink-0 inline-flex"
      // Safari doesn't focus a clicked button, so without this a click would blur, and close, the menu first.
      onMouseDown={e => e.preventDefault()}
      onBlur={e => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      {/* Not disabled while saving, which would drop keyboard focus. */}
      <button
        ref={button}
        type="button"
        aria-label={`${label}: ${options[value]}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-disabled={pending}
        onClick={() => {
          if (open) close();
          else if (!pending) setOpen(true);
        }}
        onKeyDown={e => {
          if (pending || open || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) return;
          e.preventDefault();
          setOpen(true);
        }}
        className={`relative z-10 inline-flex items-center rounded-full border text-xs font-semibold hover:border-current transition aria-disabled:opacity-50 ${className}`}
      >
        {children}
        <Icon name="chevronDown" className="w-3 h-3" />
      </button>
      {open && (
        // Above the message at the bottom of the window (z-40) and below the header (z-50).
        <div
          ref={menu}
          id={menuId}
          role="menu"
          aria-label={label}
          onKeyDown={onMenuKeyDown}
          className={`absolute z-45 left-0 ${above ? 'bottom-full mb-1' : 'top-full mt-1'} w-40 py-1 rounded-lg border border-line-strong bg-surface shadow-xl shadow-black/30`}
        >
          {(Object.entries(options) as [T, string][]).map(([option, text]) => (
            <button
              key={option}
              type="button"
              role="menuitemradio"
              aria-checked={option === value}
              tabIndex={-1}
              onClick={() => {
                close();
                if (option !== value) onChoose(option);
              }}
              className="flex w-full items-center justify-between px-3 py-2 text-left text-sm text-ink hover:bg-raised hover:text-ink-strong focus:bg-raised focus:text-ink-strong focus:outline-none"
            >
              {text}
              {option === value && <Icon name="check" />}
            </button>
          ))}
        </div>
      )}
    </span>
  );
}
