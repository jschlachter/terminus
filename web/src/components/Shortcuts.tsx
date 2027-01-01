import { useEffect, useEffectEvent, useId, type ReactNode } from 'react';
import { useMe, usePatchMe } from '../api';
import { CancelButton, Modal } from './Modal';
import { ErrorAlert } from './page';

/** Something that the command menu can do. */
export interface Command {
  name: string;
  /** The single key that also does it, in lower case. */
  key?: string;
  run: () => void;
}

const isMac = () => /^(Mac|iP)/.test(navigator.platform);

/** Handles the shortcuts on every page, except while a dialog is open. */
export function useShortcuts(commands: Command[], openCommandMenu: () => void) {
  const { singleKeyShortcuts } = useMe();

  const onKeyDown = useEffectEvent((e: KeyboardEvent) => {
    if (e.defaultPrevented || e.repeat || e.altKey || document.querySelector('dialog[open]')) return;

    // On a Mac, Ctrl+K deletes text.
    const [modifier, other] = isMac() ? [e.metaKey, e.ctrlKey] : [e.ctrlKey, e.metaKey];
    if (modifier && !other && !e.shiftKey && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      openCommandMenu();
      return;
    }

    const target = e.target as HTMLElement;
    if (!singleKeyShortcuts || modifier || other || target.matches('input, textarea, select, [role=menu] *') || target.isContentEditable) return;
    const key = e.key.toLowerCase();
    if (e.shiftKey && /^[a-z]$/.test(key)) return; // The others need Shift on some keyboards.
    const command = commands.find(command => command.key === key);
    if (!command) return;
    e.preventDefault(); // Otherwise the key is typed into the field that gets focus.
    command.run();
  });

  useEffect(() => {
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);
}

export const Key = ({ children }: { children: ReactNode }) => (
  <kbd className="inline-block min-w-6 rounded border border-line-strong bg-raised px-1.5 py-0.5 text-center font-sans text-xs text-ink uppercase">{children}</kbd>
);

/** Lists the shortcuts, and turns the single keys on or off. */
export function ShortcutsDialog({ commands, onClose }: { commands: Command[]; onClose: () => void }) {
  const me = useMe();
  const save = usePatchMe();
  const labelId = useId();
  const on = save.isPending ? save.variables.singleKeyShortcuts! : me.singleKeyShortcuts;
  return (
    <Modal label="Keyboard shortcuts" width="max-w-md" onClose={onClose}>
      <div className="p-6">
        <div className="mb-5 flex items-center justify-between gap-4">
          <h2 className="text-lg font-semibold text-ink-strong">Keyboard shortcuts</h2>
          {/* Before the switch, so that it has focus when the dialog opens. */}
          <CancelButton onClick={onClose}>Close</CancelButton>
        </div>
        <dl className="text-sm">
          <Shortcut name="Command menu"><Key>{isMac() ? '⌘' : 'Ctrl'}</Key> <Key>K</Key></Shortcut>
          {commands.filter(({ key }) => key).map(({ name, key }) => <Shortcut key={name} name={name}><Key>{key}</Key></Shortcut>)}
        </dl>
        <div className="mt-5 border-t border-line pt-5 flex items-center justify-between gap-4">
          <div>
            <div id={labelId} className="text-sm font-medium text-ink">Single-key shortcuts</div>
            <p id={`${labelId}-hint`} className="mt-1 text-xs text-ink-muted">
              Turn these off if they get in your way, such as when you use speech input. The command menu always works.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={on}
            aria-labelledby={labelId}
            aria-describedby={`${labelId}-hint`}
            onClick={() => save.mutate({ singleKeyShortcuts: !on })}
            className="group shrink-0 inline-flex h-6 w-11 items-center rounded-full border border-ink-muted bg-raised px-0.5 transition-colors aria-checked:border-rose-700 aria-checked:bg-rose-700"
          >
            <span className="h-4 w-4 rounded-full bg-ink-muted transition-transform group-aria-checked:translate-x-5.5 group-aria-checked:bg-white" />
          </button>
        </div>
        {save.error && <div className="mt-5 -mb-6"><ErrorAlert message={`Your choice was not saved. ${save.error.message}`} /></div>}
      </div>
    </Modal>
  );
}

const Shortcut = ({ name, children }: { name: string; children: ReactNode }) => (
  <div className="flex items-center justify-between gap-4 py-1.5">
    <dt>{name}</dt>
    <dd>{children}</dd>
  </div>
);
