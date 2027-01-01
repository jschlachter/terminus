import { type KeyboardEvent, useEffect, useId, useState } from 'react';
import { Modal } from './Modal';
import { type Command, Key } from './Shortcuts';

/** A dialog that finds a command by name and runs it. */
export function CommandMenu({ commands, showKeys, onRun, onClose }: {
  commands: Command[];
  showKeys: boolean;
  onRun: (command: Command) => void;
  onClose: () => void;
}) {
  const [text, setText] = useState('');
  const [selected, setSelected] = useState(0);
  const id = useId();
  const optionId = (index: number) => `${id}-${index}`;

  const words = text.toLowerCase().split(/\s+/);
  const shown = commands.filter(({ name }) => words.every(word => name.toLowerCase().includes(word)));

  useEffect(() => {
    // Not returned: newer browsers return a promise, which React would call as a cleanup.
    void document.getElementById(`${id}-${selected}`)?.scrollIntoView({ block: 'nearest' });
  }, [id, selected]);

  const onKeyDown = (e: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!step && e.key !== 'Enter') return;
    e.preventDefault(); // Enter would otherwise also press a button in the dialog that a command opens.
    if (shown.length === 0) return;
    if (step) setSelected((selected + step + shown.length) % shown.length);
    else onRun(shown[selected]);
  };

  return (
    <Modal label="Command menu" width="max-w-md" onClose={onClose}>
      <div className="p-2">
        <input
          type="text"
          role="combobox"
          aria-label="Find a command"
          aria-expanded={shown.length > 0}
          aria-controls={id}
          aria-autocomplete="list"
          aria-activedescendant={shown.length > 0 ? optionId(selected) : undefined}
          placeholder="Find a command"
          autoComplete="off"
          value={text}
          onChange={e => {
            setText(e.target.value);
            setSelected(0);
          }}
          onKeyDown={onKeyDown}
          className="w-full rounded-lg border border-line-strong bg-page px-3 py-2.5 text-ink placeholder-ink-muted focus:outline-none focus:ring-2 focus:ring-rose-500 focus:border-transparent"
        />
        {/* Keeps focus in the field while clicking. */}
        <ul id={id} role="listbox" aria-label="Commands" className="mt-2" onMouseDown={e => e.preventDefault()}>
          {shown.map((command, index) => (
            <li
              key={command.name}
              id={optionId(index)}
              role="option"
              aria-selected={index === selected}
              // Not onMouseEnter, which also fires when the list moves under a resting mouse.
              onMouseMove={() => setSelected(index)}
              onClick={() => onRun(command)}
              className="flex cursor-pointer items-center justify-between rounded-lg px-3 py-2 text-sm text-ink aria-selected:bg-raised aria-selected:text-ink-strong"
            >
              {command.name}
              {showKeys && command.key && <Key>{command.key}</Key>}
            </li>
          ))}
        </ul>
        <p role="status" className="px-3 text-sm text-ink-muted">
          {shown.length === 0 && <span className="block py-2">No commands match.</span>}
        </p>
      </div>
    </Modal>
  );
}
