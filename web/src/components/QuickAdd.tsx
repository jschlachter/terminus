import { useQuery } from '@tanstack/react-query';
import { type Ref, useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { type IssueInput, issuesQuery, useSaveIssue } from '../api';
import { today } from '../dates';
import { useMyName } from '../myName';
import { accents, fieldErrors, InputField, SelectField } from './fields';
import { Icon, Spinner } from './Icon';
import { priorities } from './IssueForm';
import { MessageRegion, useMessage } from './Message';
import { CancelButton, Modal } from './Modal';
import { ErrorAlert } from './page';

/** What has been typed in the quick add dialog. Blank fields are empty strings. */
export interface IssueDraft {
  title: string;
  priority: string;
  assignee: string;
  dueDate: string;
}

export const emptyDraft: IssueDraft = { title: '', priority: '', assignee: '', dueDate: '' };

/** The header's "New issue" button and its dialog. */
export function QuickAdd({ draft, onChange }: { draft: IssueDraft; onChange: (draft: IssueDraft) => void }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const messages = useMessage();
  const reporter = useMyName();
  const [open, setOpen] = useState(false);
  // Kept here and not in the dialog, so that a save still finishes if the dialog is closed.
  const save = useSaveIssue();
  const saving = useRef(false);
  /** Whether the draft has changed since it was last submitted. */
  const edited = useRef(false);
  const title = useRef<HTMLInputElement>(null);

  useEffect(() => setOpen(false), [pathname]);

  const submit = (addAnother: boolean) => {
    // isPending only changes on the next render, too late for a double click.
    if (saving.current) return;
    saving.current = true;
    edited.current = false;
    messages.dismiss();
    const input: IssueInput = {
      title: draft.title.trim(),
      date: today(),
      status: 'open',
      priority: (draft.priority || undefined) as IssueInput['priority'],
      reporter,
      assignee: draft.assignee.trim() || undefined,
      dueDate: draft.dueDate || undefined,
    };
    save.mutate(input, {
      onSuccess: issue => {
        if (edited.current) {
          // Keep what was typed while saving.
        } else if (addAnother) {
          onChange({ ...draft, title: '', dueDate: '' });
          title.current?.focus();
        } else {
          onChange(emptyDraft);
          setOpen(false);
        }
        messages.show(<>Issue saved: <Link to={`/issues/${issue.id}`} className="font-semibold underline">{issue.title}</Link></>);
      },
      onError: () => setOpen(true), // It may have been closed while saving.
      onSettled: () => {
        saving.current = false;
      },
    });
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          messages.dismiss();
          if (!saving.current) save.reset(); // An old error may not fit the draft anymore.
          setOpen(true);
        }}
        className="ml-auto inline-flex items-center gap-1.5 text-sm font-semibold whitespace-nowrap bg-rose-600 hover:bg-rose-500 text-white px-3 py-1.5 rounded-lg transition-colors"
      >
        <Icon name="plus" />
        New issue
      </button>
      {open && (
        <QuickAddDialog
          draft={draft}
          reporter={reporter}
          titleRef={title}
          pending={save.isPending}
          error={save.error}
          onChange={changed => {
            edited.current = true;
            onChange(changed);
          }}
          onSubmit={submit}
          onMoreDetails={() => {
            setOpen(false);
            navigate('/issues/new', { state: { draft } });
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

function QuickAddDialog({ draft, reporter, titleRef, pending, error, onChange, onSubmit, onMoreDetails, onClose }: {
  draft: IssueDraft;
  reporter?: string;
  titleRef: Ref<HTMLInputElement>;
  pending: boolean;
  error: Error | null;
  onChange: (draft: IssueDraft) => void;
  onSubmit: (addAnother: boolean) => void;
  onMoreDetails: () => void;
  onClose: () => void;
}) {
  const { data: issues = [] } = useQuery(issuesQuery);
  const assignees = [...new Set(issues.flatMap(issue => issue.assignee ?? []))].sort();
  const assigneesId = useId();
  const errors = fieldErrors(error);
  const { ring } = accents.rose;

  /** Props that tie a field to the draft. */
  const field = (name: keyof IssueDraft) => ({
    name,
    ring,
    error: errors[name],
    value: draft[name],
    onChange: (e: { target: { value: string } }) => onChange({ ...draft, [name]: e.target.value }),
  });

  return (
    <Modal label="New issue" width="max-w-xl" onClose={onClose}>
      <div className="h-1 w-full bg-rose-500 rounded-t-2xl" />
      <div className="p-6">
        <h2 className="text-lg font-semibold text-white mb-5">New issue</h2>
        <form
          className="space-y-4"
          onSubmit={e => {
            e.preventDefault();
            onSubmit(false);
          }}
        >
          <InputField {...field('title')} label="Title" required ref={titleRef} autoComplete="off" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <SelectField {...field('priority')} label="Priority" options={priorities} />
            <InputField {...field('assignee')} label="Assignee" list={assigneesId} autoComplete="off" placeholder="Name or email" />
          </div>
          <InputField {...field('dueDate')} label="Due date" type="date" />
          <datalist id={assigneesId}>
            {assignees.map(name => <option key={name} value={name} />)}
          </datalist>
          {reporter && <p className="text-sm text-gray-400 wrap-anywhere">Reported by {reporter}</p>}
          {error && <ErrorAlert message={Object.keys(errors).length > 0 ? 'Not saved. Check the highlighted fields.' : error.message} />}
          <MessageRegion />
          <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
            <button type="button" onClick={onMoreDetails} className="mr-auto text-sm text-gray-400 hover:text-gray-200 transition-colors">
              More details
            </button>
            <CancelButton onClick={onClose} />
            {/* Not disabled while saving, which would drop keyboard focus. */}
            <button
              type="button"
              aria-disabled={pending}
              onClick={e => e.currentTarget.form!.reportValidity() && onSubmit(true)}
              className="px-4 py-2 text-sm rounded-lg border border-rose-500/40 text-rose-300 hover:bg-rose-500/10 font-semibold transition-colors aria-disabled:opacity-50"
            >
              Save and add another
            </button>
            <button
              type="submit"
              aria-disabled={pending}
              className="inline-flex items-center gap-2 px-5 py-2 text-sm rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold transition-colors aria-disabled:opacity-50"
            >
              {pending ? <Spinner /> : <Icon name="check" />}
              Save
            </button>
          </div>
        </form>
      </div>
    </Modal>
  );
}
