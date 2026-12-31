import { CancelButton, Modal } from './Modal';
import { ErrorAlert } from './page';

export function DeleteDialog({ kind, title, pending, error, onConfirm, onClose }: {
  kind: 'event' | 'issue';
  title: string;
  pending: boolean;
  error: Error | null;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Modal width="max-w-sm" onClose={onClose}>
      <div className="p-6">
        <h2 className="text-lg font-semibold text-ink-strong mb-2">Delete {kind}?</h2>
        <p className="text-sm text-ink-muted mb-6">
          <span className="font-medium text-ink">{title}</span> will be permanently deleted. This action cannot be undone.
        </p>
        {error && <ErrorAlert message={error.message} />}
        <div className="flex justify-end gap-3">
          <CancelButton onClick={onClose} />
          <button
            type="button"
            disabled={pending}
            onClick={onConfirm}
            className="px-4 py-2 text-sm rounded-lg bg-red-700 hover:bg-red-800 text-white font-semibold transition-colors"
          >
            {pending ? 'Deleting…' : 'Delete'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
