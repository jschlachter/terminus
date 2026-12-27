import { useQuery } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { issuesQuery } from '../api';
import { peopleOf } from '../issues';
import { setMyName, useMyName } from '../myName';
import { accents, InputField, optional } from './fields';
import { Icon } from './Icon';
import { CancelButton, Modal } from './Modal';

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
        className="min-w-0 inline-flex items-center gap-1.5 px-2 py-1 rounded-lg text-sm text-gray-400 hover:text-gray-200 hover:bg-gray-900 transition-colors"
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
  const { data: issues = [] } = useQuery(issuesQuery);
  const listId = useId();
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
        <InputField name="name" label="Your name" ring={accents.rose.ring} defaultValue={name} list={listId} autoComplete="off" placeholder="Name or email" />
        <datalist id={listId}>
          {peopleOf(issues).map(person => <option key={person} value={person} />)}
        </datalist>
        <p className="mt-2 mb-6 text-sm text-gray-400">
          Your name is saved in this browser only, to fill in Reporter and find your issues, and isn’t a login.
        </p>
        <div className="flex justify-end gap-3">
          <CancelButton onClick={onClose} />
          <button type="submit" className="px-4 py-2 text-sm rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold transition-colors">
            Save
          </button>
        </div>
      </form>
    </Modal>
  );
}
