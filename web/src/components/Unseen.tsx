import { type RefObject, useRef } from 'react';
import { type Unseen, useMarkAllSeen } from '../api';

/** Marks an item that someone else added or changed since you last saw it. */
export function UnseenBadge({ item, className = '' }: { item: { createdAt: string; updatedAt: string }; className?: string }) {
  return (
    <span className={`shrink-0 px-2 py-0.5 text-xs rounded-full border font-semibold bg-teal-500/20 text-teal-ink border-teal-500/40 ${className}`}>
      {item.createdAt === item.updatedAt ? 'New' : 'Updated'}
    </span>
  );
}

/** A button that clears every mark. It only shows while one of the given items, those on the page, is marked. */
export function MarkAllSeen({ unseen, events = [], issues, focusNext }: {
  unseen?: Unseen;
  events?: { id: number }[];
  issues: { id: number }[];
  /** What gets focus when the button goes away. */
  focusNext: RefObject<HTMLElement | null>;
}) {
  const button = useRef<HTMLButtonElement>(null);
  const mark = useMarkAllSeen(() => {
    if (document.activeElement === button.current) focusNext.current?.focus();
  });
  if (!unseen) return null;
  if (!events.some(event => unseen.events.includes(event.id)) && !issues.some(issue => unseen.issues.includes(issue.id))) return null;
  return (
    <>
      <button ref={button} type="button" onClick={() => mark.mutate(unseen)} className="text-sm text-rose-ink hover:underline">
        Mark all as seen
      </button>
      {mark.error && <span role="alert" className="text-red-ink">Not marked. {mark.error.message}</span>}
    </>
  );
}
