import { type ReactNode, useEffect, useRef } from 'react';

/** A modal dialog, open for as long as it is rendered. */
export function Modal({ width, onClose, children }: { width: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={e => {
        e.preventDefault();
        onClose();
      }}
      // Not onClick, which also fires when a text selection ends over the backdrop.
      onMouseDown={e => e.target === e.currentTarget && onClose()}
      className={`rounded-2xl border border-gray-700 bg-gray-900 text-gray-100 p-0 shadow-2xl backdrop:bg-black/60 ${width} w-full mx-auto`}
    >
      {children}
    </dialog>
  );
}

export function CancelButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="px-4 py-2 text-sm rounded-lg border border-gray-700 text-gray-300 hover:bg-gray-800 transition-colors"
    >
      Cancel
    </button>
  );
}
