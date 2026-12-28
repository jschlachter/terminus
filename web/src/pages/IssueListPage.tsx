import { useQuery } from '@tanstack/react-query';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Link, useLocation, useNavigationType, useSearchParams } from 'react-router';
import { type Issue, issuesQuery } from '../api';
import { Icon } from '../components/Icon';
import { useMessage } from '../components/Message';
import { MyNameDialog } from '../components/MyName';
import { LoadStatus } from '../components/page';
import { StatusMenu } from '../components/QuickEdit';
import { ResolveDialog } from '../components/ResolveDialog';
import { formatDate, today } from '../dates';
import { assigneesOf, filterIssues, type IssueFilters, isOverdue, sortByAttention, sortNewest } from '../issues';
import { useMyName } from '../myName';
import { issueCategories, issuePriorities } from '../styles';

const statusOptions = {
  '': 'Active',
  open: 'Open',
  'in-progress': 'In Progress',
  resolved: 'Resolved',
  closed: 'Closed',
  all: 'All statuses',
};

// Stands for no assignee parameter, because an empty one means unassigned.
const everyone = '*';

export function IssueListPage() {
  // Render after every refresh, even one without changes, so that issues become overdue at midnight.
  const { data: issues, error, isPaused } = useQuery({ ...issuesQuery, notifyOnChangeProps: 'all' });
  const [params, setParams] = useSearchParams();
  const searchBox = useRef<HTMLInputElement>(null);
  const messages = useMessage();
  // The dialog is here and not in the row, which a refresh can remove while someone is typing.
  const [resolving, setResolving] = useState<Issue>();

  const myName = useMyName();
  const [naming, setNaming] = useState(false);

  const status = params.get('status') ?? '';
  const search = params.get('q') ?? '';
  const filters: IssueFilters = {
    status: status && Object.hasOwn(statusOptions, status) ? (status as IssueFilters['status']) : undefined,
    assignee: params.get('assignee') ?? undefined,
    search,
  };
  const mine = myName !== undefined && filters.assignee?.toLowerCase() === myName.toLowerCase();
  const newest = params.get('sort') === 'newest';
  const filtered = filters.status !== undefined || filters.assignee !== undefined || search.trim() !== '';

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
    update({ status: undefined, assignee: undefined, q: undefined });
    searchBox.current?.focus(); // The button that was pressed goes away.
  };

  // The URL updates slightly after each keystroke, so the box keeps its own text while
  // typing, which replaces the URL. Any other navigation, such as Back, sets the text.
  const navigationType = useNavigationType();
  useEffect(() => {
    if (navigationType !== 'REPLACE') searchBox.current!.value = search;
  }, [search, navigationType]);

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
        <Link to={`/issues/${issue.id}`} state={{ listSearch: params.size ? `?${params}` : '' }} className="font-semibold underline">{issue.title}</Link>
      </>,
    );
  };

  const now = today();
  const matching = filterIssues(issues ?? [], filters);
  const shown = newest ? sortNewest(matching) : sortByAttention(matching, now);

  const assignees = assigneesOf(issues ?? []);
  let assignee = filters.assignee ?? everyone;
  if (assignee && assignee !== everyone) {
    const known = assignees.find(name => name.toLowerCase() === assignee.toLowerCase());
    if (known) assignee = known;
    else assignees.push(assignee); // A bookmarked name that has no issues now.
  }

  return (
    <>
      <div className="mb-6">
        <div className="flex items-center justify-between gap-2 mb-3">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-rose-400">
            <Icon name="alert" className="w-3.5 h-3.5" />
            Issues
          </span>
          <Link
            to="/issues/new"
            className="inline-flex items-center gap-1.5 text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white px-3 py-1.5 rounded-lg transition-colors"
          >
            <Icon name="plus" className="w-3.5 h-3.5" />
            New Issue
          </Link>
        </div>
        <h1 className="text-4xl font-bold tracking-tight text-white">Issue Tracker</h1>
      </div>

      <div role="search" className="grid grid-cols-2 sm:flex gap-2">
        <input
          ref={searchBox}
          type="search"
          aria-label="Search issues"
          placeholder="Search issues"
          defaultValue={search}
          onChange={e => update({ q: e.target.value.trim() ? e.target.value : undefined }, true)}
          className={`${controlClass} col-span-2 grow min-w-0 placeholder-gray-400 scheme-dark`}
        />
        <Select label="Status" value={filters.status ?? ''} onChange={value => update({ status: value || undefined })}>
          {Object.entries(statusOptions).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </Select>
        <Select label="Assignee" value={assignee} onChange={value => update({ assignee: value === everyone ? undefined : value })}>
          <option value={everyone}>Everyone</option>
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
          onClick={() => (myName ? update({ assignee: mine ? undefined : myName }) : setNaming(true))}
          className="shrink-0 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-300 hover:bg-gray-800 aria-pressed:bg-rose-500/20 aria-pressed:border-rose-500/40 aria-pressed:text-rose-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 transition-colors"
        >
          My issues
        </button>
      </div>

      <div className="flex items-center justify-between gap-4 min-h-10 text-sm text-gray-400">
        <div role="status">
          {issues && issues.length > 0 && <p>Showing {shown.length} of {issues.length} issue{issues.length === 1 ? '' : 's'}</p>}
          {issues && (error || isPaused) && <p className="text-amber-300">Couldn’t refresh. This list may be out of date.</p>}
        </div>
        {filtered && <button type="button" onClick={clear} className={`${linkClass} shrink-0`}>Clear filters</button>}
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
          {shown.map(issue => <IssueRow key={issue.id} issue={issue} overdue={isOverdue(issue, now)} onResolve={() => setResolving(issue)} onSaved={onSaved} />)}
        </ul>
      )}

      {naming && (
        <MyNameDialog onSaved={name => name && update({ assignee: name })} onClose={() => setNaming(false)} />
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

const linkClass = 'text-sm text-rose-400 hover:text-rose-300 transition-colors';
const controlClass =
  'bg-gray-950 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-100 focus:outline-none focus:ring-2 focus:ring-rose-500 focus:border-transparent transition-colors';

function Select({ label, value, onChange, children }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
}) {
  return (
    <select aria-label={label} value={value} onChange={e => onChange(e.target.value)} className={`${controlClass} min-w-0 sm:max-w-44`}>
      {children}
    </select>
  );
}

function Empty({ message, children }: { message: string; children: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-gray-800 bg-gray-900/30 px-8 py-16 text-center">
      <p className="text-gray-400 text-sm mb-4">{message}</p>
      {children}
    </div>
  );
}

const rowId = (issue: Issue) => `issue-${issue.id}`;

function IssueRow({ issue, overdue, onResolve, onSaved }: {
  issue: Issue;
  overdue: boolean;
  onResolve: () => void;
  onSaved: (issue: Issue) => void;
}) {
  const { search } = useLocation();
  const due = issue.dueDate && formatDate(issue.dueDate, { month: 'short', day: 'numeric', year: 'numeric' });
  return (
    <li
      id={rowId(issue)}
      className="relative rounded-xl border border-gray-800 bg-gray-900/50 hover:border-gray-700 hover:bg-gray-900 transition-colors px-4 py-2.5 group"
    >
      <div className="flex flex-wrap items-start gap-2 mb-1">
        <StatusMenu issue={issue} label={`Status of ${issue.title}`} onResolve={onResolve} onSaved={onSaved} className="gap-1 px-2 py-0.5" />
        {/* The link covers the whole row. The status menu is above it. */}
        <Link
          to={`/issues/${issue.id}`}
          state={{ listSearch: search }}
          className="flex-1 min-w-0 wrap-anywhere text-sm font-semibold text-gray-100 group-hover:text-white transition-colors leading-snug pt-0.5 outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:outline-2 after:outline-rose-500"
        >
          {issue.title}
        </Link>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-400">
        <span>#{issue.id}</span>
        {issue.priority && (
          <span className={`px-2 rounded-full border font-semibold capitalize ${issuePriorities[issue.priority]}`}>{issue.priority}</span>
        )}
        {issue.category && <span>{issueCategories[issue.category].label}</span>}
        <span className="min-w-0 wrap-anywhere">{issue.assignee ?? 'Unassigned'}</span>
        {due && (overdue ? <span className="font-semibold text-red-300">Overdue, {due}</span> : <span>Due {due}</span>)}
      </div>
    </li>
  );
}
