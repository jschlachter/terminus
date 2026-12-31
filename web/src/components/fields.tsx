import { type ComponentProps, type ReactNode, useId, useRef } from 'react';
import { ApiError } from '../api';
import { Icon, Spinner } from './Icon';
import { ErrorAlert } from './page';
import { UnsavedGuard } from './UnsavedGuard';

// Form building blocks. Inputs are uncontrolled: values are read with FormData
// on submit, and stay as typed if the save fails.

/** Creating uses the section's color; editing is always amber. */
export const accents = {
  indigo: {
    bar: 'bg-indigo-500',
    ring: 'focus:ring-indigo-500',
    ringWithin: 'focus-within:ring-indigo-500',
    button: 'bg-indigo-700 hover:bg-indigo-800 active:bg-indigo-900 focus:ring-indigo-500',
    pill: 'bg-indigo-500/20 text-indigo-ink border-indigo-500/40',
    pillButton: 'text-indigo-ink hover:text-ink-strong',
  },
  rose: {
    bar: 'bg-rose-500',
    ring: 'focus:ring-rose-500',
    ringWithin: 'focus-within:ring-rose-500',
    button: 'bg-rose-700 hover:bg-rose-800 active:bg-rose-900 focus:ring-rose-500',
    pill: 'bg-rose-500/20 text-rose-ink border-rose-500/40',
    pillButton: 'text-rose-ink hover:text-ink-strong',
  },
  amber: {
    bar: 'bg-amber-500',
    ring: 'focus:ring-amber-500',
    ringWithin: 'focus-within:ring-amber-500',
    button: 'bg-amber-700 hover:bg-amber-800 active:bg-amber-900 focus:ring-amber-500',
    pill: 'bg-amber-500/20 text-amber-ink border-amber-500/40',
    pillButton: 'text-amber-ink hover:text-ink-strong',
  },
};
export type Accent = keyof typeof accents;

const controlClass = (ring: string) =>
  `w-full bg-page border border-line-strong rounded-lg px-4 py-2.5 text-ink placeholder-ink-muted focus:outline-none focus:ring-2 ${ring} focus:border-transparent transition-colors`;

export interface FieldProps {
  name: string;
  label: string;
  hint?: string;
  required?: boolean;
  error?: string;
}

/** Labels the control whose ID is given. IDs come from useId, as a dialog can repeat the names in the form behind it. */
export function Field({ id, label, hint, required, error, aside, children }: Omit<FieldProps, 'name'> & { id: string; aside?: ReactNode; children: ReactNode }) {
  const labelElement = (
    <label htmlFor={id} className="block text-sm font-medium text-ink">
      {label}
      {required && <> <span className="text-red-ink">*</span></>}
      {hint && <> <span className="ml-1.5 text-ink-muted font-normal text-xs">{hint}</span></>}
    </label>
  );
  return (
    <div>
      <div className="flex items-center justify-between mb-1.5">
        {labelElement}
        {aside}
      </div>
      {children}
      {error && <p id={`${id}-error`} className="mt-1.5 text-sm text-red-ink">{error}</p>}
    </div>
  );
}

type Shared = FieldProps & { ring: string };

const controlProps = (id: string, { name, required, error }: FieldProps) => ({
  id,
  name,
  required,
  'aria-invalid': error ? true : undefined,
  'aria-describedby': error ? `${id}-error` : undefined,
});

export function InputField({ ring, label, hint, error, ...input }: Shared & Omit<ComponentProps<'input'>, 'name'>) {
  const id = useId();
  const field = { name: input.name, label, hint, required: input.required, error };
  return (
    <Field {...field} id={id}>
      <input type="text" {...input} {...controlProps(id, field)} className={controlClass(ring)} />
    </Field>
  );
}

export function SelectField({ ring, options, label, hint, error, ...select }: Shared & { options: Record<string, string> } & Omit<ComponentProps<'select'>, 'name'>) {
  const id = useId();
  const field = { name: select.name, label, hint, required: select.required, error };
  return (
    <Field {...field} id={id}>
      <select {...select} {...controlProps(id, field)} className={controlClass(ring)}>
        {Object.entries(options).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
    </Field>
  );
}

export function TextAreaField({ ring, className = '', rows, placeholder, defaultValue, aside, ...field }: Shared & {
  className?: string;
  rows: number;
  placeholder?: string;
  defaultValue?: string;
  aside?: ReactNode;
}) {
  const id = useId();
  return (
    <Field {...field} id={id} aside={aside}>
      <textarea
        {...controlProps(id, field)}
        rows={rows}
        placeholder={placeholder}
        defaultValue={defaultValue}
        className={`${controlClass(ring)} resize-y ${className}`}
      />
    </Field>
  );
}

export function BodyField({ label, ...props }: { label: string; ring: string; placeholder?: string; defaultValue?: string; error?: string }) {
  return (
    <TextAreaField
      {...props}
      name="body"
      label={label}
      hint="markdown supported"
      rows={16}
      className="py-3 font-mono text-sm leading-relaxed"
      aside={<span className="text-xs text-ink-muted font-mono">*.md</span>}
    />
  );
}

/** Field errors from a failed save, by field name. */
export const fieldErrors = (error: Error | null): Record<string, string> =>
  error instanceof ApiError ? error.fields : {};

/** The card around the larger forms, with the alert, accent bar and buttons. Warns before unsaved changes are lost. */
export function FormCard({ accent, editing, submitLabel, cancelLabel = 'Cancel', pending, error, changed = false, guard = true, onSubmit, onCancel, children }: {
  accent: Accent;
  /** Heading shown when editing an existing item. */
  editing?: string;
  submitLabel: string;
  cancelLabel?: string;
  pending: boolean;
  error: Error | null;
  /** Whether something changed that sends no change event, such as removing a tag. */
  changed?: boolean;
  /** Whether to warn about unsaved changes. Only one form on a page can. */
  guard?: boolean;
  /** Call allowLeaving once saved, before going to another page. Later changes warn again. */
  onSubmit: (data: FormData, allowLeaving: () => void) => void;
  /** Without this, there is no cancel button. */
  onCancel?: () => void;
  children: ReactNode;
}) {
  const color = accents[accent];
  // Refs, as leaving can follow in the same event, before a render.
  const edited = useRef(false);
  const mayLeave = useRef(false);
  const allowLeaving = () => {
    mayLeave.current = true;
  };
  const hasFieldErrors = Object.keys(fieldErrors(error)).length > 0;
  return (
    <>
      {guard && <UnsavedGuard isUnsaved={() => !mayLeave.current && (edited.current || changed)} />}
      {error && <ErrorAlert message={hasFieldErrors ? 'Not saved. Check the highlighted fields.' : error.message} />}
      <form
        className="rounded-2xl border border-line bg-surface/50 overflow-hidden shadow-xl"
        onChange={() => {
          edited.current = true;
          mayLeave.current = false;
        }}
        onSubmit={e => {
          e.preventDefault();
          onSubmit(new FormData(e.currentTarget), allowLeaving);
        }}
      >
        <div className={`h-1 w-full ${color.bar}`} />
        <div className="p-6 md:p-8 space-y-6">
          {editing && (
            <div className="flex items-center gap-2 mb-1">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-amber-ink">
                <Icon name="edit" className="w-3.5 h-3.5" />
                {editing}
              </span>
            </div>
          )}
          {children}
          <div className="flex items-center justify-between pt-2">
            {onCancel && (
              <button
                type="button"
                onClick={() => {
                  allowLeaving();
                  onCancel();
                }}
                className="text-sm text-ink-muted hover:text-ink-strong transition-colors"
              >
                {cancelLabel}
              </button>
            )}
            <button
              type="submit"
              disabled={pending}
              className={`ml-auto inline-flex items-center gap-2 text-white text-sm font-semibold px-6 py-2.5 rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-surface disabled:opacity-50 disabled:cursor-not-allowed ${color.button}`}
            >
              {pending ? <Spinner /> : <Icon name="check" />}
              {submitLabel}
            </button>
          </div>
        </div>
      </form>
    </>
  );
}

export const Divider = () => <div className="border-t border-line" />;

/** Reads trimmed text from a form; blank becomes undefined, so it is left out of the request. */
export const optional = <T extends string = string>(data: FormData, name: string) =>
  ((data.get(name) as string).trim() || undefined) as T | undefined;
