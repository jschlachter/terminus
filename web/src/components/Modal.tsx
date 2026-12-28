import { type ReactNode, useLayoutEffect, useRef } from 'react';

/** A modal dialog, open for as long as it is rendered. */
export function Modal({ label, width, onClose, children }: { label?: string; width: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  // A layout effect closes the dialog while it is still in the page, so focus returns to where it was.
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={label}
      onCancel={e => {
        e.preventDefault();
        onClose();
      }}
      // Not onClick, which also fires when a text selection ends over the backdrop.
      onMouseDown={e => {
        if (e.target !== e.currentTarget) return;
        e.preventDefault(); // The click would take focus from where closing returns it.
        onClose();
      }}
      className={`rounded-2xl border border-gray-700 bg-gray-900 text-gray-100 p-0 shadow-2xl backdrop:bg-black/60 ${width} w-full mx-auto`}
    >
      {children}
    </dialog>
  );
}

export function CancelButton({ onClick, children = 'Cancel' }: { onClick: () => void; children?: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="px-4 py-2 text-sm rounded-lg border border-gray-700 text-gray-300 hover:bg-gray-800 transition-colors"
    >
      {children}
    </button>
  );
}
