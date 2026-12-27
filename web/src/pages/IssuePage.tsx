import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Navigate, useLocation, useNavigate, useParams } from 'react-router';
import { type Issue, isMissing, issueQuery, useDelete } from '../api';
import { CopyLinkButton } from '../components/CopyLinkButton';
import { DeleteDialog } from '../components/DeleteDialog';
import { Icon } from '../components/Icon';
import { IssueForm } from '../components/IssueForm';
import { Markdown } from '../components/Markdown';
import { ActionButton, BackLink, LoadStatus, MetaItem } from '../components/page';
import { ResolveDialog } from '../components/ResolveDialog';
import { daysBetween, formatLongDate } from '../dates';
import { issueCategories, issuePriorities, issueStatuses, resolutionTypes } from '../styles';

/** The issue list, filtered as it was when this issue was opened from it. */
const useListPath = () => `/issues${useLocation().state?.listSearch ?? ''}`;

export function IssuePage() {
  const listPath = useListPath();
  const { id = '' } = useParams();
  const { data: issue, error } = useQuery(issueQuery(id));
  if (isMissing(error)) return <Navigate to={listPath} replace />;
  if (!issue) return <LoadStatus error={error} />;
  return <IssueDetail key={issue.id} issue={issue} />;
}

function IssueDetail({ issue }: { issue: Issue }) {
  const navigate = useNavigate();
  const listPath = useListPath();
  const [editing, setEditing] = useState(false);
  const [dialog, setDialog] = useState<'delete' | 'resolve'>();
  const deletion = useDelete('issues', issue.id);

  const edit = (on: boolean) => {
    setEditing(on);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-y-3 mb-8">
        <BackLink to={listPath}>Back to issues</BackLink>
        <div className="flex flex-wrap items-center gap-2">
          <CopyLinkButton />
          {!editing && <ActionButton icon="edit" color="amber" onClick={() => edit(true)}>Edit</ActionButton>}
          {(issue.status === 'open' || issue.status === 'in-progress') && (
            <ActionButton icon="checkCircle" color="emerald" onClick={() => setDialog('resolve')}>Resolve</ActionButton>
          )}
          <ActionButton icon="trash" color="red" onClick={() => setDialog('delete')}>Delete</ActionButton>
        </div>
      </div>

      {dialog === 'delete' && (
        <DeleteDialog
          kind="issue"
          title={issue.title}
          pending={deletion.isPending}
          error={deletion.error}
          onConfirm={() => deletion.mutate(undefined, { onSuccess: () => navigate(listPath) })}
          onClose={() => {
            setDialog(undefined);
            deletion.reset();
          }}
        />
      )}
      {dialog === 'resolve' && (
        <ResolveDialog
          issue={issue}
          onResolved={() => {
            setDialog(undefined);
            setEditing(false); // An open edit form is now out of date and couldn't be saved.
          }}
          onClose={() => setDialog(undefined)}
        />
      )}

      {editing ? (
        <IssueForm issue={issue} onSaved={() => edit(false)} onCancel={() => edit(false)} />
      ) : (
        <IssueView issue={issue} />
      )}
    </>
  );
}

function IssueView({ issue }: { issue: Issue }) {
  const status = issueStatuses[issue.status];
  const category = issue.category && issueCategories[issue.category];
  return (
    <>
      <div className="rounded-2xl border border-gray-800 bg-gray-900/50 overflow-hidden mb-10 shadow-xl">
        <div className={`h-1 w-full ${status.bar}`} />
        <div className="p-6 md:p-8">
          <div className="flex flex-wrap items-center gap-1.5 mb-4">
            <span className={`inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full border font-semibold capitalize ${status.badge}`}>
              <span className={`w-1.5 h-1.5 rounded-full ${status.dot}`} />
              {issue.status}
            </span>
            {issue.priority && (
              <span className={`inline-flex items-center text-xs px-2.5 py-1 rounded-full border font-semibold capitalize ${issuePriorities[issue.priority]}`}>
                {issue.priority} priority
              </span>
            )}
            {category && (
              <span className={`inline-flex items-center text-xs px-2.5 py-1 rounded-full border font-semibold ${category.badge}`}>
                {category.label}
              </span>
            )}
          </div>
          <h1 className="text-3xl md:text-4xl font-bold text-white tracking-tight leading-tight mb-6">{issue.title}</h1>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <MetaItem icon="calendar" label="Submitted" accent={status.accent}>
              <div className="text-sm text-gray-200">{formatLongDate(issue.date)}</div>
            </MetaItem>
            {issue.dueDate && (
              <MetaItem icon="clock" label="Due" accent={status.accent}>
                <div className="text-sm text-gray-200">{formatLongDate(issue.dueDate)}</div>
              </MetaItem>
            )}
            {issue.reporter && (
              <MetaItem icon="person" label="Reporter" accent={status.accent}>
                <div className="text-sm text-gray-200">{issue.reporter}</div>
              </MetaItem>
            )}
            {issue.assignee && (
              <MetaItem icon="shield" label="Assignee" accent={status.accent}>
                <div className="text-sm text-gray-200">{issue.assignee}</div>
              </MetaItem>
            )}
          </div>
          {issue.tags && issue.tags.length > 0 && (
            <div className="mt-4 pt-4 border-t border-gray-800 flex flex-wrap gap-1.5">
              {issue.tags.map(tag => (
                <span key={tag} className="bg-gray-800 text-gray-400 px-2 py-0.5 rounded text-xs font-mono">{tag}</span>
              ))}
            </div>
          )}
          {issue.description && (
            <p className="mt-4 pt-4 border-t border-gray-800 text-gray-400 leading-relaxed">{issue.description}</p>
          )}
        </div>
      </div>
      {(issue.resolvedDate || issue.resolvedBy || issue.resolutionType) && <Resolution issue={issue} />}
      {issue.body && <Markdown body={issue.body} linkClass="prose-a:text-rose-400" />}
    </>
  );
}

function Resolution({ issue }: { issue: Issue }) {
  const type = issue.resolutionType && resolutionTypes[issue.resolutionType];
  return (
    <div className="rounded-2xl border border-emerald-800/50 bg-emerald-950/20 overflow-hidden mb-10 shadow-xl">
      <div className="h-1 w-full bg-emerald-500" />
      <div className="p-6 md:p-8">
        <div className="flex items-center gap-2 mb-4">
          <Icon name="checkCircle" className="w-4 h-4 text-emerald-400 shrink-0" />
          <h2 className="text-sm font-semibold uppercase tracking-widest text-emerald-400">Resolution</h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {issue.resolvedDate && (
            <MetaItem icon="calendar" label="Resolved" accent="text-emerald-400" tile="bg-emerald-900/40">
              <div className="text-sm text-gray-200">{formatLongDate(issue.resolvedDate)}</div>
              <div className="text-xs text-emerald-500 mt-0.5">{timeToResolve(daysBetween(issue.date, issue.resolvedDate))}</div>
            </MetaItem>
          )}
          {issue.resolvedBy && (
            <MetaItem icon="person" label="Resolved by" accent="text-emerald-400" tile="bg-emerald-900/40">
              <div className="text-sm text-gray-200">{issue.resolvedBy}</div>
            </MetaItem>
          )}
        </div>
        {type && (
          <div className="mt-4 pt-4 border-t border-emerald-800/40">
            <span className={`inline-flex items-center text-xs px-2.5 py-1 rounded-full border font-semibold ${type.badge}`}>{type.label}</span>
          </div>
        )}
      </div>
    </div>
  );
}

function timeToResolve(days: number) {
  if (days === 0) return 'Same day';
  return days === 1 ? '1 day to resolve' : `${days} days to resolve`;
}
