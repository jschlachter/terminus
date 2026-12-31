import { useState } from 'react';
import { setMyName, useMyName } from '../myName';
import { accents, optional } from './fields';
import { Icon } from './Icon';
import { CancelButton, Modal } from './Modal';
import { NameField } from './NameField';

/** The header's button that shows, sets and changes the remembered name. */
export function MyNameButton() {
  const name = useMyName();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-label={name && `Your name: ${name}`}
        title={name}
        onClick={() => setOpen(true)}
        className="min-w-0 inline-flex items-center gap-1.5 px-2 py-1 rounded-lg text-sm text-ink-muted hover:text-ink-strong hover:bg-raised/60 transition-colors"
      >
        <Icon name="person" className="w-4 h-4 shrink-0" />
        <span className="truncate max-w-48">{name ?? 'Set your name'}</span>
      </button>
      {open && <MyNameDialog onClose={() => setOpen(false)} />}
    </>
  );
}

/** Asks for the name to remember. onSaved gets the new name, or undefined if it was removed. */
export function MyNameDialog({ onSaved, onClose }: { onSaved?: (name?: string) => void; onClose: () => void }) {
  const name = useMyName();
  return (
    <Modal label="Your name" width="max-w-sm" onClose={onClose}>
      <form
        className="p-6"
        onSubmit={e => {
          e.preventDefault();
          const saved = optional(new FormData(e.currentTarget), 'name');
          setMyName(saved ?? '');
          onClose();
          onSaved?.(saved);
        }}
      >
        <NameField name="name" label="Your name" ring={accents.rose.ring} defaultValue={name} />
        <p className="mt-2 mb-6 text-sm text-ink-muted">
          Your name is saved in this browser only, to fill in Reporter and find your issues, and isn’t a login.
        </p>
        <div className="flex justify-end gap-3">
          <CancelButton onClick={onClose} />
          <button type="submit" className="px-4 py-2 text-sm rounded-lg bg-rose-700 hover:bg-rose-800 text-white font-semibold transition-colors">
            Save
          </button>
        </div>
      </form>
    </Modal>
  );
}
