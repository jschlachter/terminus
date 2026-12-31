import { useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { type Issue, usePatchIssue } from '../api';
import { issuePriorities, issueStatuses } from '../styles';
import { priorities, statuses } from './IssueForm';
import { Menu } from './Menu';
import { NameList } from './NameField';

// Controls that change one field of an issue in place.

/** Why a change wasn't saved, on its own line at the end of a wrapping flex row. */
function SaveError({ field, error }: { field: string; error: Error | null }) {
  return error && <p role="alert" className="order-last basis-full text-xs text-red-ink">{field} not saved. {error.message}</p>;
}

/** The status badge, as a menu. Choosing Resolved calls onResolve instead of saving. */
export function StatusMenu({ issue, label = 'Status', className, onResolve, onSaved }: {
  issue: Issue;
  label?: string;
  className: string;
  onResolve: () => void;
  onSaved?: (issue: Issue) => void;
}) {
  const patch = usePatchIssue(issue.id, onSaved);
  const { badge, dot } = issueStatuses[issue.status];
  return (
    <>
      <Menu
        label={label}
        value={issue.status}
        options={statuses}
        pending={patch.isPending}
        onChoose={status => {
          patch.reset();
          if (status === 'resolved') onResolve();
          else patch.mutate({ status });
        }}
        className={`${badge} ${className}`}
      >
        <span className={`w-1.5 h-1.5 rounded-full ${dot}`} />
        {statuses[issue.status]}
      </Menu>
      <SaveError field="Status" error={patch.error} />
    </>
  );
}

export function PriorityMenu({ issue, className }: { issue: Issue; className: string }) {
  const patch = usePatchIssue(issue.id);
  return (
    <>
      <Menu
        label="Priority"
        value={issue.priority ?? ''}
        options={{ ...priorities, '': 'None' }}
        pending={patch.isPending}
        onChoose={priority => patch.mutate({ priority })}
        className={`${issue.priority ? issuePriorities[issue.priority] : 'border-dashed border-line-strong text-ink-muted'} ${className}`}
      >
        {issue.priority ? `${priorities[issue.priority]} priority` : 'No priority'}
      </Menu>
      <SaveError field="Priority" error={patch.error} />
    </>
  );
}

/** The assignee, as a button that becomes a text field. Enter saves and Escape cancels. */
export function AssigneeEditor({ issue }: { issue: Issue }) {
  const [editing, setEditing] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();
  const current = issue.assignee ?? '';
  const [text, setText] = useState(current);

  const close = () => {
    const focused = document.activeElement === input.current;
    flushSync(() => setEditing(false));
    if (focused) button.current!.focus();
  };
  const patch = usePatchIssue(issue.id, close);

  if (!editing) {
    return (
      <button
        ref={button}
        type="button"
        aria-label={`Assignee: ${current || 'Unassigned'}`}
        onClick={() => {
          patch.reset();
          setText(current);
          setEditing(true);
        }}
        className={`text-left text-sm wrap-anywhere underline decoration-dotted decoration-ink-muted underline-offset-4 hover:text-ink-strong ${current ? 'text-ink' : 'text-ink-muted'}`}
      >
        {current || 'Unassigned'}
      </button>
    );
  }
  return (
    <form
      onSubmit={e => {
        e.preventDefault();
        if (patch.isPending) return;
        const assignee = input.current!.value.trim();
        if (assignee === current) close();
        else patch.mutate({ assignee });
      }}
    >
      <input
        ref={input}
        autoFocus
        aria-label="Assignee"
        list={listId}
        autoComplete="off"
        enterKeyHint="done"
        placeholder="Name or email"
        defaultValue={current}
        readOnly={patch.isPending}
        onChange={e => setText(e.target.value)}
        onFocus={e => e.target.select()}
        onKeyDown={e => {
          if (e.key === 'Escape' && !patch.isPending) close();
        }}
        // Clicking away closes the field, unless that would lose what was typed.
        onBlur={e => {
          if (e.target.value.trim() === current) setEditing(false);
        }}
        className="w-full bg-page border border-line-strong rounded-lg px-2 py-1 text-sm text-ink placeholder-ink-muted focus:outline-none focus:ring-2 focus:ring-rose-500 focus:border-transparent read-only:opacity-50"
      />
      <NameList id={listId} text={text} />
      <SaveError field="Assignee" error={patch.error} />
    </form>
  );
}
