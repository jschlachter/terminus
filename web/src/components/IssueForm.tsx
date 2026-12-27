import { useQuery } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { isConflict, type Issue, type IssueInput, issuesQuery, useSaveIssue } from '../api';
import { today } from '../dates';
import { peopleOf, tagsOf } from '../issues';
import { useMyName } from '../myName';
import { issueCategories } from '../styles';
import { accents, BodyField, Divider, Field, fieldErrors, FormCard, InputField, optional, SelectField, TextAreaField } from './fields';
import { ConflictAlert } from './page';
import type { IssueDraft } from './QuickAdd';
import { TagInput } from './TagInput';

export const statuses = { open: 'Open', 'in-progress': 'In Progress', resolved: 'Resolved', closed: 'Closed' };
export const priorities = { '': '— None —', low: 'Low', medium: 'Medium', high: 'High', critical: 'Critical' };
const categories = {
  '': '— None —',
  ...Object.fromEntries(Object.entries(issueCategories).map(([value, { label }]) => [value, label])),
};

/** Creates an issue, starting from any initial values, or edits the one given. */
export function IssueForm({ issue: latest, initial, onSaved, onCancel }: {
  issue?: Issue;
  initial?: IssueDraft;
  onSaved: (issue: Issue) => void;
  onCancel: () => void;
}) {
  // The prop refreshes in the background. Keep the version that editing began
  // from, so that saving over someone else's change is refused.
  const [issue] = useState(latest);
  const save = useSaveIssue(issue?.id);
  const [tags, setTags] = useState(issue?.tags ?? []);
  const tagsId = useId();
  const peopleId = useId();
  const myName = useMyName();
  const { data: issues = [] } = useQuery(issuesQuery);
  const values = issue ?? initial;
  const errors = fieldErrors(save.error);
  const accent = issue ? 'amber' : 'rose';
  const { ring } = accents[accent];

  const onSubmit = (data: FormData) => {
    const input: IssueInput = {
      title: optional(data, 'title') ?? '',
      date: optional(data, 'date') ?? '',
      status: data.get('status') as Issue['status'],
      priority: optional(data, 'priority'),
      category: optional(data, 'category'),
      reporter: optional(data, 'reporter'),
      assignee: optional(data, 'assignee'),
      dueDate: optional(data, 'dueDate'),
      tags,
      description: optional(data, 'description'),
      body: optional(data, 'body'),
      // Set by the resolve dialog and not shown here, so keep them as they are.
      resolvedDate: issue?.resolvedDate,
      resolvedBy: issue?.resolvedBy,
      resolutionType: issue?.resolutionType,
    };
    save.mutate(issue ? { ...input, updatedAt: issue.updatedAt } : input, { onSuccess: onSaved });
  };

  const conflict = isConflict(save.error);

  return (
    <FormCard
      accent={accent}
      editing={issue && 'Editing Issue'}
      submitLabel={issue ? 'Save Changes' : save.isPending ? 'Submitting…' : 'Submit Issue'}
      pending={save.isPending}
      error={conflict ? null : save.error}
      onSubmit={onSubmit}
      onCancel={onCancel}
    >
      {conflict && <ConflictAlert kind="issue" href={`/issues/${issue?.id}`} />}
      <InputField name="title" label="Title" required ring={ring} error={errors.title} defaultValue={values?.title} placeholder="e.g. Login page throws 500 on invalid credentials" />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <InputField name="date" label="Date submitted" type="date" required ring={ring} error={errors.date} defaultValue={issue?.date ?? today()} />
        <SelectField name="status" label="Status" required ring={ring} error={errors.status} defaultValue={issue?.status} options={statuses} />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <SelectField name="priority" label="Priority" ring={ring} error={errors.priority} defaultValue={values?.priority} options={priorities} />
        <SelectField name="category" label="Category" ring={ring} error={errors.category} defaultValue={issue?.category} options={categories} />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <InputField name="reporter" label="Reporter" ring={ring} error={errors.reporter} defaultValue={issue ? issue.reporter : myName} list={peopleId} autoComplete="off" placeholder="Name or email" />
        <InputField name="assignee" label="Assignee" ring={ring} error={errors.assignee} defaultValue={values?.assignee} list={peopleId} autoComplete="off" placeholder="Name or email" />
        <datalist id={peopleId}>
          {peopleOf(issues).map(name => <option key={name} value={name} />)}
        </datalist>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <InputField name="dueDate" label="Due date" type="date" ring={ring} error={errors.dueDate} defaultValue={values?.dueDate} />
        <Field id={tagsId} label="Tags" hint="comma or Enter to add" error={errors.tags}>
          <TagInput id={tagsId} tags={tags} onChange={setTags} suggestions={tagsOf(issues)} accent={accent} />
        </Field>
      </div>
      <TextAreaField name="description" label="Short description" hint="shown at the top of the issue" ring={ring} error={errors.description} rows={3} defaultValue={issue?.description} placeholder="Brief one-or-two sentence summary of the issue…" />
      <Divider />
      <BodyField
        label="Issue details"
        ring={ring}
        error={errors.body}
        defaultValue={issue?.body}
        placeholder={'## Steps to Reproduce\n\n1. Navigate to…\n2. Click…\n3. Observe…\n\n## Expected Behaviour\n\n## Actual Behaviour\n\n## Additional Context'}
      />
    </FormCard>
  );
}
