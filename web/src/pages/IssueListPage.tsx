import { useQuery } from '@tanstack/react-query';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Link, useLocation, useNavigationType, useSearchParams } from 'react-router';
import { type Issue, issuesQuery, unseenQuery, useMe } from '../api';
import { Icon } from '../components/Icon';
import { IssueRow } from '../components/IssueRow';
import { useMessage } from '../components/Message';
import { backTo, LoadStatus, PageTitle } from '../components/page';
import { StatusMenu } from '../components/QuickEdit';
import { ResolveDialog } from '../components/ResolveDialog';
import { MarkAllSeen } from '../components/Unseen';
import { Updated } from '../components/Updated';
import { today } from '../dates';
import { assigneesOf, filterIssues, type IssueFilters, sortByAttention, sortNewest } from '../issues';
import { fullName } from '../me';

const statusOptions = {
  '': 'Active',
  open: 'Open',
  'in-progress': 'In Progress',
  resolved: 'Resolved',
  closed: 'Closed',
  all: 'All statuses',
};

const priorityOptions = {
  critical: 'Critical',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
  '': 'No priority',
};

// Stands for no priority or assignee parameter, because an empty one means none is set.
const any = '*';

const searchBoxId = 'issue-search';

/** Moves focus to the search box. Returns false if the list isn't open. */
export function focusIssueSearch() {
  const box = document.getElementById(searchBoxId);
  box?.focus();
  return box !== null;
}

export function IssueListPage() {
  // Render after every refresh, even one without changes, so that issues become overdue at midnight.
  const { data: issues, dataUpdatedAt, error, isPaused } = useQuery({ ...issuesQuery, notifyOnChangeProps: 'all' });
  const { data: unseen } = useQuery(unseenQuery);
  const [params, setParams] = useSearchParams();
  const searchBox = useRef<HTMLInputElement>(null);
  const messages = useMessage();
  // The dialog is here and not in the row, which a refresh can remove while someone is typing.
  const [resolving, setResolving] = useState<Issue>();

  const me = useMe();
  const myName = fullName(me);

  const back = backTo(params.size ? `/issues?${params}` : '/issues');

  const status = params.get('status') ?? '';
  const priority = params.get('priority');
  const search = params.get('q') ?? '';
  const filters: IssueFilters = {
    status: status && Object.hasOwn(statusOptions, status) ? (status as IssueFilters['status']) : undefined,
    priority: priority !== null && Object.hasOwn(priorityOptions, priority) ? (priority as IssueFilters['priority']) : undefined,
    assignee: params.get('assignee') ?? undefined,
    search,
  };
  const mine = filters.assignee?.toLowerCase() === myName.toLowerCase();
  const newest = params.get('sort') === 'newest';
  const filtered =
    filters.status !== undefined || filters.priority !== undefined || filters.assignee !== undefined || search.trim() !== '';

  /** Sets URL parameters, or removes those that are undefined. */
  const update = (changes: Record<string, string | undefined>, replace = false) => {
    const next = new URLSearchParams(params);
    for (const [name, value] of Object.entries(changes)) {
      if (value === undefined) next.delete(name);
      else next.set(name, value);
    }
    setParams(next, { replace, preventScrollReset: true });
  };

  const clear = () => {
    update({ status: undefined, priority: undefined, assignee: undefined, q: undefined });
    searchBox.current?.focus(); // The button that was pressed goes away.
  };

  // The URL updates slightly after each keystroke, so the box keeps its own text while
  // typing, which replaces the URL. Any other navigation, such as Back, sets the text.
  const navigationType = useNavigationType();
  useEffect(() => {
    if (navigationType !== 'REPLACE') searchBox.current!.value = search;
  }, [search, navigationType]);

  // Opened to search. Coming back to the list later is a POP, which leaves focus alone.
  const { state } = useLocation();
  useEffect(() => {
    if (state?.search && navigationType === 'PUSH') searchBox.current!.focus();
  }, []);

  /** Closes the resolve dialog. If the change removes the issue from this view, says where it went and moves focus on. */
  const onSaved = (issue: Issue) => {
    // Found first, because closing the dialog also shows the saved change, which can remove the row.
    const row = document.getElementById(rowId(issue));
    const neighbor = row?.nextElementSibling ?? row?.previousElementSibling;
    const resolved = resolving?.id === issue.id;
    const focused = resolved || row?.contains(document.activeElement);
    if (resolved) flushSync(() => setResolving(undefined));

    if (filterIssues([issue], filters).length > 0) return;
    if (focused) (neighbor?.querySelector('button') ?? searchBox.current!).focus();
    messages.show(
      <>
        Moved to {statusOptions[issue.status]}:{' '}
        <Link to={`/issues/${issue.id}`} state={back} className="font-semibold underline">{issue.title}</Link>
      </>,
    );
  };

  const now = today(me.timeZone);
  const matching = filterIssues(issues ?? [], filters);
  const shown = newest ? sortNewest(matching) : sortByAttention(matching, now);

  const assignees = assigneesOf(issues ?? []);
  let assignee = filters.assignee ?? any;
  if (assignee && assignee !== any) {
    const known = assignees.find(name => name.toLowerCase() === assignee.toLowerCase());
    if (known) assignee = known;
    else assignees.push(assignee); // A bookmarked name that has no issues now.
  }

  return (
    <>
      <PageTitle>Issues</PageTitle>
      <div className="mb-6">
        <div className="flex items-center justify-between gap-2 mb-3">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-rose-ink">
            <Icon name="alert" className="w-3.5 h-3.5" />
            Issues
          </span>
          <Link
            to="/issues/new"
            className="inline-flex items-center gap-1.5 text-xs font-semibold bg-rose-700 hover:bg-rose-800 text-white px-3 py-1.5 rounded-lg transition-colors"
          >
            <Icon name="plus" className="w-3.5 h-3.5" />
            New Issue
          </Link>
        </div>
        <h1 className="text-4xl font-bold tracking-tight text-ink-strong">Issue Tracker</h1>
      </div>

      <div role="search" className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2">
        <input
          ref={searchBox}
          id={searchBoxId}
          type="search"
          aria-label="Search issues"
          placeholder="Search issues"
          defaultValue={search}
          onChange={e => update({ q: e.target.value.trim() ? e.target.value : undefined }, true)}
          className={`${controlClass} scroll-mt-28 col-span-2 sm:basis-full min-w-0 placeholder-ink-muted`}
        />
        <Select label="Status" value={filters.status ?? ''} onChange={value => update({ status: value || undefined })}>
          {Object.entries(statusOptions).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </Select>
        <Select label="Priority" value={filters.priority ?? any} onChange={value => update({ priority: value === any ? undefined : value })}>
          <option value={any}>All priorities</option>
          {Object.entries(priorityOptions).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </Select>
        <Select label="Assignee" value={assignee} onChange={value => update({ assignee: value === any ? undefined : value })}>
          <option value={any}>Everyone</option>
          <option value="">Unassigned</option>
          {assignees.map(name => <option key={name}>{name}</option>)}
        </Select>
        <Select label="Sort" value={newest ? 'newest' : ''} onChange={value => update({ sort: value || undefined })}>
          <option value="">Attention first</option>
          <option value="newest">Newest first</option>
        </Select>
        <button
          type="button"
          aria-pressed={mine}
          onClick={() => update({ assignee: mine ? undefined : myName })}
          className="col-span-2 shrink-0 border border-line-strong rounded-lg px-3 py-2 text-sm text-ink hover:bg-raised aria-pressed:bg-rose-500/20 aria-pressed:border-rose-500/40 aria-pressed:text-rose-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 transition-colors"
        >
          My issues
        </button>
      </div>

      <div className="flex items-center justify-between gap-4 min-h-10 text-sm text-ink-muted">
        <div role="status">
          {issues && issues.length > 0 && <p>Showing {shown.length} of {issues.length} issue{issues.length === 1 ? '' : 's'}</p>}
          {issues && (error || isPaused) && <p className="text-amber-ink">Couldn’t refresh. This list may be out of date.</p>}
        </div>
        {/* Outside the status, so that screen readers don't announce it as it counts. */}
        <div className="shrink-0 flex flex-col sm:flex-row items-end sm:gap-4">
          <Updated at={[dataUpdatedAt]} />
          <MarkAllSeen unseen={unseen} issues={shown} focusNext={searchBox} />
          {filtered && <button type="button" onClick={clear} className={linkClass}>Clear filters</button>}
        </div>
      </div>

      {!issues ? (
        <LoadStatus error={error} />
      ) : issues.length === 0 ? (
        <Empty message="No issues yet.">
          <Link to="/issues/new" className={linkClass}>Submit the first issue →</Link>
        </Empty>
      ) : shown.length === 0 ? (
        filtered ? (
          <Empty message="No issues match.">
            <button type="button" onClick={clear} className={linkClass}>Clear filters</button>
          </Empty>
        ) : (
          <Empty message="No active issues.">
            <button type="button" onClick={() => update({ status: 'all' })} className={linkClass}>Show all issues</button>
          </Empty>
        )
      ) : (
        <ul className="space-y-2">
          {shown.map(issue => (
            <IssueRow key={issue.id} id={rowId(issue)} issue={issue} unseen={unseen?.issues.includes(issue.id)} today={now} state={back}>
              <StatusMenu issue={issue} label={`Status of ${issue.title}`} onResolve={() => setResolving(issue)} onSaved={onSaved} className="gap-1 px-2 py-0.5" />
            </IssueRow>
          ))}
        </ul>
      )}

      {resolving && (
        <ResolveDialog
          issue={issues?.find(issue => issue.id === resolving.id) ?? resolving}
          onResolved={onSaved}
          onClose={() => setResolving(undefined)}
        />
      )}
    </>
  );
}

const linkClass = 'text-sm text-rose-ink hover:underline';
const controlClass =
  'bg-page border border-line-strong rounded-lg px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-rose-500 focus:border-transparent transition-colors';

function Select({ label, value, onChange, children }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
}) {
  return (
    <select aria-label={label} value={value} onChange={e => onChange(e.target.value)} className={`${controlClass} min-w-0 sm:grow sm:max-w-44`}>
      {children}
    </select>
  );
}

function Empty({ message, children }: { message: string; children: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-line bg-surface/30 px-8 py-16 text-center">
      <p className="text-ink-muted text-sm mb-4">{message}</p>
      {children}
    </div>
  );
}

const rowId = (issue: Issue) => `issue-${issue.id}`;
