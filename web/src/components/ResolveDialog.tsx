import { isConflict, type Issue, useMe, useSaveIssue } from '../api';
import { today } from '../dates';
import { resolutionTypes } from '../styles';
import { fieldErrors, InputField, optional, SelectField, TextAreaField } from './fields';
import { Icon, Spinner } from './Icon';
import { CancelButton, Modal } from './Modal';
import { ErrorAlert } from './page';

const typeOptions = {
  '': '— Select type —',
  ...Object.fromEntries(Object.entries(resolutionTypes).map(([value, { label }]) => [value, label])),
};

/** Appends the resolution and notes to an issue's Markdown body, skipping blank ones. */
export function resolvedBody(body = '', resolution = '', notes = ''): string {
  return [
    body.trim(),
    resolution.trim() && `## Resolution\n\n${resolution.trim()}`,
    notes.trim() && `## Notes\n\n${notes.trim()}`,
  ].filter(Boolean).join('\n\n');
}

export function ResolveDialog({ issue, onResolved, onClose }: {
  issue: Issue;
  onResolved: (issue: Issue) => void;
  onClose: () => void;
}) {
  const { timeZone } = useMe();
  const save = useSaveIssue(issue.id);
  const errors = fieldErrors(save.error);
  const ring = 'focus:ring-emerald-500';

  const onSubmit = (data: FormData) => {
    const { id: _id, createdAt: _createdAt, ...input } = issue;
    save.mutate(
      {
        ...input,
        status: 'resolved',
        body: resolvedBody(issue.body, optional(data, 'resolution'), optional(data, 'notes')),
        resolvedDate: optional(data, 'resolvedDate'),
        resolvedBy: optional(data, 'resolvedBy'),
        resolutionType: optional(data, 'resolutionType'),
      },
      { onSuccess: resolved => onResolved(resolved) },
    );
  };

  return (
    <Modal width="max-w-lg" onClose={onClose}>
      <div className="h-1 w-full bg-emerald-500 rounded-t-2xl" />
      <div className="p-6">
        <div className="flex items-center gap-2 mb-5">
          <Icon name="checkCircle" className="w-5 h-5 text-emerald-ink shrink-0" />
          <h2 className="text-lg font-semibold text-ink-strong">Resolve issue</h2>
        </div>
        <form
          className="space-y-4"
          onSubmit={e => {
            e.preventDefault();
            onSubmit(new FormData(e.currentTarget));
          }}
        >
          {/* A reopened issue keeps its resolution, so start from that. */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <InputField name="resolvedDate" label="Date resolved" type="date" required ring={ring} error={errors.resolvedDate} defaultValue={issue.resolvedDate ?? today(timeZone)} />
            <InputField name="resolvedBy" label="Resolved by" ring={ring} error={errors.resolvedBy} defaultValue={issue.resolvedBy ?? issue.assignee} placeholder="Name or team…" />
          </div>
          <SelectField name="resolutionType" label="Resolution type" ring={ring} error={errors.resolutionType} defaultValue={issue.resolutionType} options={typeOptions} />
          <TextAreaField name="resolution" label="Resolution" hint="what was done — markdown supported" ring={ring} rows={4} placeholder="Describe how the issue was resolved…" className="font-mono text-sm" />
          <TextAreaField name="notes" label="Notes" hint="optional" ring={ring} rows={3} placeholder="Any follow-up actions, references, or context…" className="text-sm" />
          {save.error && (
            <ErrorAlert
              message={
                isConflict(save.error) ? (
                  <>
                    Not saved: this issue has just changed. Check the{' '}
                    <a href={`/issues/${issue.id}`} target="_blank" className="underline hover:text-ink-strong">latest version</a>{' '}
                    (opens in a new tab), then try again.
                  </>
                ) : save.error.message
              }
            />
          )}
          <div className="flex justify-end gap-3 pt-1">
            <CancelButton onClick={onClose} />
            <button
              type="submit"
              disabled={save.isPending}
              className="inline-flex items-center gap-2 px-5 py-2 text-sm rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {save.isPending ? <Spinner /> : <Icon name="check" />}
              Mark as Resolved
            </button>
          </div>
        </form>
      </div>
    </Modal>
  );
}
