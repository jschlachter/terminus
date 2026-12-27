import { createContext, type ReactNode, useContext, useEffect, useState } from 'react';
import { useLocation } from 'react-router';

interface Messages {
  current?: { id: number; content: ReactNode };
  /** Shows a message, replacing the last one, until it is dismissed or the page changes. */
  show: (content: ReactNode) => void;
  dismiss: () => void;
}

const MessageContext = createContext<Messages>({ show: () => {}, dismiss: () => {} });

export const useMessage = () => useContext(MessageContext);

export function MessageProvider({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const [current, setCurrent] = useState<Messages['current']>();
  const dismiss = () => setCurrent(undefined);
  // Screen readers ignore changes behind an open dialog, so give one that is closing time to go.
  const show = (content: ReactNode) => void setTimeout(() => setCurrent({ id: Date.now(), content }), 100);
  useEffect(dismiss, [pathname]);
  return <MessageContext value={{ current, show, dismiss }}>{children}</MessageContext>;
}

/**
 * Where messages appear and are announced to screen readers. Layout has one; a
 * dialog that stays open after showing a message needs its own.
 */
export function MessageRegion({ className = '' }: { className?: string }) {
  const { current, dismiss } = useMessage();
  const box = 'flex items-start gap-3 rounded-xl border border-emerald-500/40 bg-emerald-950 text-emerald-200 px-4 py-3 text-sm';
  return (
    <div className={current && `${box} ${className}`}>
      {/* Always rendered, because only changes to an existing status are announced. */}
      <div role="status" className="flex-1 min-w-0 wrap-anywhere">
        {current && <span key={current.id}>{current.content}</span>}
      </div>
      {current && (
        <button type="button" aria-label="Dismiss message" onClick={dismiss} className="px-1 leading-5 text-emerald-300/70 hover:text-emerald-100">
          ×
        </button>
      )}
    </div>
  );
}
