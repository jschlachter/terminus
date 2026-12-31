import { type ReactNode, useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router';
import { Icon, type IconName } from './Icon';

// Small pieces shared by the pages.

/** The page's name in browser tabs and history. Until a page renders one, index.html's title shows. */
export const PageTitle = ({ children }: { children: string }) => <title>{`${children} · Terminus`}</title>;

/** Link state for opening an item from a page, so that the item can link back to it. */
export const backTo = (path: string) => ({ back: path });

/** Where a detail page goes back to: the page it was opened from, or else its usual one. */
export function useBack(path: string, label: string) {
  const back: string = useLocation().state?.back ?? path;
  if (back === '/today') label = 'Back to today';
  if (back.startsWith('/calendar')) label = 'Back to calendar';
  return { to: back, children: label };
}

export function BackLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="inline-flex items-center gap-1.5 text-sm text-ink-muted hover:text-ink-strong transition-colors group">
      <Icon name="back" className="w-4 h-4 group-hover:-translate-x-0.5 transition-transform" />
      {children}
    </Link>
  );
}

const actionColors = {
  gray: 'text-ink-muted hover:text-ink-strong border-line-strong hover:bg-raised/60',
  amber: 'text-amber-ink border-amber-500/30 hover:border-amber-500/60 hover:bg-amber-500/10',
  emerald: 'text-emerald-ink border-emerald-500/30 hover:border-emerald-500/60 hover:bg-emerald-500/10',
  red: 'text-red-ink border-red-500/30 hover:border-red-500/60 hover:bg-red-500/10',
};

export function ActionButton({ icon, color, onClick, children }: {
  icon: IconName;
  color: keyof typeof actionColors;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 text-sm border px-3 py-1.5 rounded-lg transition-colors ${actionColors[color]}`}
    >
      <Icon name={icon} />
      {children}
    </button>
  );
}

/** A labelled value with an icon, used in the detail cards. */
export function MetaItem({ icon, label, accent, tile = 'bg-raised', children }: {
  icon: IconName;
  label: string;
  accent: string;
  tile?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-start gap-3">
      <div className={`w-8 h-8 rounded-lg ${tile} flex items-center justify-center shrink-0 mt-0.5`}>
        <Icon name={icon} className={`w-4 h-4 ${accent}`} />
      </div>
      <div>
        <div className="text-xs text-ink-muted uppercase tracking-wider font-semibold mb-0.5">{label}</div>
        {children}
      </div>
    </div>
  );
}

export function ErrorAlert({ message }: { message: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Not returned: newer browsers return a promise, which React would call as a cleanup.
    void ref.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, []);
  return (
    <div ref={ref} role="alert" className="scroll-mt-28 mb-6 rounded-xl border border-red-500/40 bg-red-500/10 text-red-ink px-5 py-4 text-sm font-medium">
      {message}
    </div>
  );
}

/** Shown in a form when the item changed after editing began. */
export function ConflictAlert({ kind, href }: { kind: 'event' | 'issue'; href: string }) {
  return (
    <ErrorAlert
      message={
        <>
          Not saved: this {kind} has changed since you started editing. Your text is still here. Open the{' '}
          <a href={href} target="_blank" className="underline hover:text-ink-strong">latest version</a>{' '}
          in a new tab and make your changes there.
        </>
      }
    />
  );
}

/** Shown in place of content that is loading or failed to load. */
export function LoadStatus({ error }: { error: Error | null }) {
  return error ? <ErrorAlert message={error.message} /> : <p className="text-sm text-ink-muted">Loading…</p>;
}

/** A titled part of the page. It loads and fails on its own, and keeps its last data if a refresh fails. */
export function Section({ title, link, query, children }: {
  title: string;
  link?: ReactNode;
  query: { data?: unknown; error: Error | null; isPaused: boolean };
  children: ReactNode;
}) {
  return (
    <section aria-label={title} className="mb-10">
      <div className="flex items-baseline justify-between gap-4 mb-3">
        <h2 className="text-lg font-semibold text-ink-strong">{title}</h2>
        {link}
      </div>
      <div role="status">
        {query.data !== undefined && (query.error || query.isPaused) && (
          <p className="mb-3 text-sm text-amber-ink">Couldn’t refresh. This may be out of date.</p>
        )}
      </div>
      {/* Not LoadStatus, whose error scrolls into view and would move the rest of the page. */}
      {query.data !== undefined ? children : query.error ? (
        <p role="alert" className="text-sm text-red-ink">{query.error.message}</p>
      ) : (
        <Nothing>Loading…</Nothing>
      )}
    </section>
  );
}

/** Says that a section is empty or loading. */
export const Nothing = ({ children }: { children: ReactNode }) => <p className="text-sm text-ink-muted">{children}</p>;
