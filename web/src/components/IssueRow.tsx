import type { ReactNode } from 'react';
import { Link } from 'react-router';
import type { Issue } from '../api';
import { formatDate } from '../dates';
import { isOverdue } from '../issues';
import { issueCategories, issuePriorities, issueStatuses } from '../styles';
import { statuses } from './IssueForm';
import { UnseenBadge } from './Unseen';

export function StatusBadge({ status }: { status: Issue['status'] }) {
  const { badge, dot } = issueStatuses[status];
  return (
    <span className={`shrink-0 inline-flex items-center gap-1 px-2 py-0.5 text-xs rounded-full border font-semibold ${badge}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${dot}`} />
      {statuses[status]}
    </span>
  );
}

/** An issue in a list. The link state says where to go back to, and children replace the plain status. */
export function IssueRow({ issue, unseen, today, state, id, children = <StatusBadge status={issue.status} /> }: {
  issue: Issue;
  unseen?: boolean;
  today: string;
  state: object;
  id?: string;
  children?: ReactNode;
}) {
  const due = issue.dueDate && formatDate(issue.dueDate, { month: 'short', day: 'numeric', year: 'numeric' });
  return (
    <li
      id={id}
      className="relative rounded-xl border border-line bg-surface/50 hover:border-line-strong hover:bg-surface transition-colors px-4 py-2.5 group"
    >
      <div className="flex flex-wrap items-start gap-2 mb-1">
        {children}
        {/* The link covers the whole row. A status menu is above it. */}
        <Link
          to={`/issues/${issue.id}`}
          state={state}
          className="flex-1 min-w-0 wrap-anywhere text-sm font-semibold text-ink group-hover:text-ink-strong transition-colors leading-snug pt-0.5 outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:outline-2 after:outline-rose-500"
        >
          {issue.title}
        </Link>
        {unseen && <UnseenBadge item={issue} />}
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted">
        <span>#{issue.id}</span>
        {issue.priority && (
          <span className={`px-2 rounded-full border font-semibold capitalize ${issuePriorities[issue.priority]}`}>{issue.priority}</span>
        )}
        {issue.category && <span>{issueCategories[issue.category].label}</span>}
        <span className="min-w-0 wrap-anywhere">{issue.assignee ?? 'Unassigned'}</span>
        {due && (isOverdue(issue, today) ? <span className="font-semibold text-red-ink">Overdue, {due}</span> : <span>Due {due}</span>)}
      </div>
    </li>
  );
}
