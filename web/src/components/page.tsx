import { type ReactNode, useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router';
import { Icon, type IconName } from './Icon';

// Small pieces shared by the pages.

/** Link state for opening an item from a page, so that the item can link back to it. */
export const backTo = (path: string) => ({ back: path });

/** Where a detail page goes back to: the page it was opened from, or else its usual one. */
export function useBack(path: string, label: string) {
  const back: string = useLocation().state?.back ?? path;
  return { to: back, children: back === '/' ? 'Back to today' : label };
}

export function BackLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-300 transition-colors group">
      <Icon name="back" className="w-4 h-4 group-hover:-translate-x-0.5 transition-transform" />
      {children}
    </Link>
  );
}

const actionColors = {
  gray: 'text-gray-400 hover:text-gray-200 border-gray-700 hover:border-gray-600 hover:bg-gray-800/60',
  amber: 'text-amber-400 hover:text-amber-300 border-amber-500/30 hover:border-amber-500/60 hover:bg-amber-500/10',
  emerald: 'text-emerald-400 hover:text-emerald-300 border-emerald-500/30 hover:border-emerald-500/60 hover:bg-emerald-500/10',
  red: 'text-red-400 hover:text-red-300 border-red-500/30 hover:border-red-500/60 hover:bg-red-500/10',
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
export function MetaItem({ icon, label, accent, tile = 'bg-gray-800', children }: {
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
        <div className="text-xs text-gray-500 uppercase tracking-wider font-semibold mb-0.5">{label}</div>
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
    <div ref={ref} role="alert" className="scroll-mt-28 mb-6 rounded-xl border border-red-500/40 bg-red-500/10 text-red-300 px-5 py-4 text-sm font-medium">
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
          <a href={href} target="_blank" className="underline hover:text-red-200">latest version</a>{' '}
          in a new tab and make your changes there.
        </>
      }
    />
  );
}

/** Shown in place of content that is loading or failed to load. */
export function LoadStatus({ error }: { error: Error | null }) {
  return error ? <ErrorAlert message={error.message} /> : <p className="text-sm text-gray-500">Loading…</p>;
}
