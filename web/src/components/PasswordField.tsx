import { useEffect, useRef, useState } from 'react';
import type { rate } from '../strength';
import { InputField } from './fields';

const minLength = 12;

const levels = [
  { word: 'Very weak', color: 'bg-red-500' },
  { word: 'Weak', color: 'bg-orange-500' },
  { word: 'Fair', color: 'bg-yellow-500' },
  { word: 'Good', color: 'bg-teal-500' },
  { word: 'Strong', color: 'bg-emerald-500' },
];

/**
 * Fields for choosing a new password and entering it again. The form can't be
 * submitted until both match. It shows how easy the password is to guess, but
 * any password that is long enough can be saved: see ADR 0007.
 */
export function PasswordField({ name, label, ring, error, value, onChange, about }: {
  name: string;
  label: string;
  ring: string;
  error?: string;
  value: string;
  onChange: (value: string) => void;
  /** The person's names, username and email address, which make a password easier to guess. */
  about: string[];
}) {
  const [shown, setShown] = useState(false);
  const [rater, setRater] = useState<{ rate: typeof rate }>();
  const [confirmation, setConfirmation] = useState('');
  const [refused, setRefused] = useState(false);
  const confirmationField = useRef<HTMLInputElement>(null);
  const mismatch = confirmation === value ? '' : 'The passwords don’t match.';

  // Makes the browser refuse to submit the form, as it does for a password that is too short.
  useEffect(() => confirmationField.current!.setCustomValidity(mismatch), [mismatch]);

  const shared = {
    type: shown ? 'text' : 'password',
    autoComplete: 'new-password',
    autoCapitalize: 'none',
    spellCheck: false,
    required: true,
    ring,
  };
  return (
    <>
      <div>
        <InputField
          {...shared}
          name={name}
          label={label}
          hint="At least 12 characters. A few unrelated words work well."
          minLength={minLength}
          error={error}
          value={value}
          onChange={e => onChange(e.target.value)}
          // If this fails, there is no meter, and the form still works.
          onFocus={() => void import('../strength').then(setRater, () => {})}
        />
        <button
          type="button"
          aria-pressed={shown}
          onClick={() => setShown(!shown)}
          className="mt-1.5 text-xs text-ink-muted hover:text-ink-strong underline"
        >
          Show password
        </button>
        {rater && <Meter password={value} about={about} rate={rater.rate} />}
      </div>
      <InputField
        {...shared}
        ref={confirmationField}
        name={`${name}Confirmation`}
        label={`Confirm ${label.toLowerCase()}`}
        error={refused && confirmation ? mismatch : undefined}
        value={confirmation}
        onChange={e => setConfirmation(e.target.value)}
        onInvalid={e => {
          if (!confirmation) return; // The browser asks to fill it in.
          // Shown beside the field instead of in the browser's own message, which goes away.
          e.preventDefault();
          setRefused(true);
          e.currentTarget.focus();
        }}
      />
    </>
  );
}

function Meter({ password, about, rate: ratePassword }: { password: string; about: string[]; rate: typeof rate }) {
  const tooShort = [...password].length < minLength;
  const { score, advice } = tooShort ? { score: 0, advice: [] } : ratePassword(password, about);
  const { word, color } = levels[score];
  const summary = password && (tooShort ? 'Too short' : word);
  const text = password && (tooShort ? 'Password too short' : [`Password strength: ${word}.`, ...advice].join(' '));

  // Screen readers hear this once typing pauses, instead of after every key.
  const [announced, setAnnounced] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setAnnounced(text), 1000);
    return () => clearTimeout(timer);
  }, [text]);

  return (
    <>
      <div role="status" className="sr-only">{announced}</div>
      {password && (
        <div aria-hidden="true" className="mt-2 text-sm">
          <div className="flex items-center gap-3">
            <div className="flex flex-1 gap-1">
              {levels.map((level, i) => (
                <div key={level.word} className={`h-1.5 flex-1 rounded-full ${!tooShort && i <= score ? color : 'bg-raised'}`} />
              ))}
            </div>
            <span className="w-20 text-right font-medium text-ink">{summary}</span>
          </div>
          {advice.length > 0 && (
            <ul className="mt-1 text-ink-muted">
              {advice.map(line => <li key={line}>{line}</li>)}
            </ul>
          )}
        </div>
      )}
    </>
  );
}
