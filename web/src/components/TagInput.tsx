import { useId, useRef, useState } from 'react';
import { suggest } from '../issues';
import { type Accent, accents } from './fields';

export function TagInput({ id, tags, onChange, suggestions, accent }: {
  id: string;
  tags: string[];
  onChange: (tags: string[]) => void;
  /** Known tags, most used first. */
  suggestions: string[];
  accent: Accent;
}) {
  const [text, setText] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();
  const present = tags.map(tag => tag.toLowerCase());
  const color = accents[accent];

  /** Adds each comma-separated tag that isn't blank or already there. */
  const add = (value: string) => {
    const added = value.split(',').map(tag => tag.trim()).filter(Boolean);
    onChange([...new Set([...tags, ...added])]);
    setText('');
  };

  return (
    <div
      onClick={() => input.current?.focus()}
      className={`flex flex-wrap items-center gap-1.5 min-h-10.5 bg-gray-950 border border-gray-700 rounded-lg px-3 py-2 focus-within:ring-2 ${color.ringWithin} focus-within:border-transparent transition-colors cursor-text`}
    >
      {tags.map(tag => (
        <span key={tag} className={`inline-flex items-center gap-1 border px-2 py-0.5 rounded-full text-xs font-medium ${color.pill}`}>
          {tag}
          <button
            type="button"
            aria-label={`Remove ${tag}`}
            className={`ml-0.5 leading-none ${color.pillButton}`}
            onClick={() => onChange(tags.filter(t => t !== tag))}
          >
            ×
          </button>
        </span>
      ))}
      <input
        ref={input}
        id={id}
        type="text"
        list={listId}
        autoComplete="off"
        // A correction looks like choosing a suggestion.
        autoCorrect="off"
        spellCheck={false}
        placeholder={tags.length === 0 ? 'Add a tag…' : ''}
        className="flex-1 min-w-25 bg-transparent outline-none text-gray-100 placeholder-gray-600 text-sm py-0.5"
        value={text}
        onChange={e => {
          // Choosing a suggestion adds it. Unlike typing, that sends no input type, or this one in some browsers.
          const { inputType } = e.nativeEvent as InputEvent;
          const chosen = !inputType || inputType === 'insertReplacementText';
          if (chosen && suggestions.includes(e.target.value)) add(e.target.value);
          else setText(e.target.value);
        }}
        onKeyDown={e => {
          if (e.key === ',' || e.key === 'Enter') {
            e.preventDefault();
            add(text);
          } else if (e.key === 'Backspace' && text === '') {
            onChange(tags.slice(0, -1));
          }
        }}
        onBlur={() => add(text)}
        onPaste={e => {
          e.preventDefault();
          add(e.clipboardData.getData('text'));
        }}
      />
      <datalist id={listId}>
        {suggest(suggestions.filter(tag => !present.includes(tag.toLowerCase())), text).map(tag => <option key={tag} value={tag} />)}
      </datalist>
    </div>
  );
}
