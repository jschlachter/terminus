import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { type Issue, issuesQuery } from '../api';
import { Icon } from '../components/Icon';
import { LoadStatus } from '../components/page';
import { formatDate } from '../dates';
import { issueCategories, issuePriorities, issueStatuses } from '../styles';

export function IssueListPage() {
  const { data: issues, error } = useQuery(issuesQuery);
  return (
    <>
      <div className="mb-8">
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
        <p className="mt-2 text-sm text-gray-500">
          {!issues
            ? '\u00a0'
            : issues.length === 0
              ? 'No issues yet. Submit one to get started.'
              : `${issues.length} issue${issues.length === 1 ? '' : 's'} — newest first`}
        </p>
      </div>

      {!issues ? (
        <LoadStatus error={error} />
      ) : issues.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-gray-800 bg-gray-900/30 px-8 py-16 text-center">
          <svg className="w-10 h-10 text-gray-700 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
          </svg>
          <p className="text-gray-600 text-sm">No issues found.</p>
          <Link to="/issues/new" className="mt-4 inline-flex items-center gap-1.5 text-sm text-rose-400 hover:text-rose-300 transition-colors">
            Submit the first issue →
          </Link>
        </div>
      ) : (
        <ul className="space-y-3">
          {issues.map(issue => <IssueRow key={issue.id} issue={issue} />)}
        </ul>
      )}
    </>
  );
}

function IssueRow({ issue }: { issue: Issue }) {
  const status = issueStatuses[issue.status];
  const category = issue.category && issueCategories[issue.category];
  return (
    <li>
      <Link
        to={`/issues/${issue.id}`}
        className="block rounded-xl border border-gray-800 bg-gray-900/50 hover:border-gray-700 hover:bg-gray-900 transition-colors px-5 py-4 group"
      >
        <div className="flex flex-wrap items-center gap-1.5 mb-2">
          <span className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full border font-semibold capitalize ${status.badge}`}>
            <span className={`w-1.5 h-1.5 rounded-full ${status.dot}`} />
            {issue.status}
          </span>
          {issue.priority && (
            <span className={`inline-flex items-center text-xs px-2 py-0.5 rounded-full border font-semibold capitalize ${issuePriorities[issue.priority]}`}>
              {issue.priority}
            </span>
          )}
          {category && (
            <span className={`inline-flex items-center text-xs px-2 py-0.5 rounded-full border font-semibold ${category.badge}`}>
              {category.label}
            </span>
          )}
        </div>
        <p className="text-sm font-semibold text-gray-100 group-hover:text-white transition-colors leading-snug mb-1.5">{issue.title}</p>
        {issue.description && <p className="text-xs text-gray-500 leading-relaxed mb-2 line-clamp-2">{issue.description}</p>}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-600">
          <span>Submitted {formatDate(issue.date, { month: 'short', day: 'numeric', year: 'numeric' })}</span>
          {issue.reporter && <span>By {issue.reporter}</span>}
          {issue.assignee && <span>Assigned to {issue.assignee}</span>}
          {issue.dueDate && <span>Due {issue.dueDate}</span>}
          {issue.tags && issue.tags.length > 0 && (
            <span className="flex items-center gap-1 flex-wrap">
              {issue.tags.map(tag => (
                <span key={tag} className="bg-gray-800 text-gray-400 px-1.5 py-0.5 rounded text-xs">{tag}</span>
              ))}
            </span>
          )}
        </div>
      </Link>
    </li>
  );
}
