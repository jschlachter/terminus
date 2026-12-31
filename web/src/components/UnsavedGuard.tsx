import { useBeforeUnload, useBlocker } from 'react-router';
import { CancelButton, Modal } from './Modal';

/** Asks before leaving the page, in the app or by closing or reloading the tab, while there are unsaved changes. */
export function UnsavedGuard({ isUnsaved }: { isUnsaved: () => boolean }) {
  const blocker = useBlocker(isUnsaved);
  useBeforeUnload(e => {
    if (isUnsaved()) e.preventDefault();
  });
  if (blocker.state !== 'blocked') return null;
  return (
    <Modal label="Leave without saving?" width="max-w-sm" onClose={blocker.reset}>
      <div className="p-6">
        <h2 className="text-lg font-semibold text-ink-strong mb-2">Leave without saving?</h2>
        <p className="text-sm text-ink-muted mb-6">Your changes have not been saved and will be lost.</p>
        <div className="flex justify-end gap-3">
          {/* First, so that it has focus when the dialog opens. */}
          <CancelButton onClick={blocker.reset}>Keep editing</CancelButton>
          <button
            type="button"
            onClick={blocker.proceed}
            className="px-4 py-2 text-sm rounded-lg bg-red-700 hover:bg-red-800 text-white font-semibold transition-colors"
          >
            Leave without saving
          </button>
        </div>
      </div>
    </Modal>
  );
}
