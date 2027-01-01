import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { flushSync } from 'react-dom';
import { Navigate, useNavigate, useParams } from 'react-router';
import { type Issue, isMissing, issueQuery, useDelete, useMarkSeen } from '../api';
import { CopyLinkButton } from '../components/CopyLinkButton';
import { DeleteDialog } from '../components/DeleteDialog';
import { Icon } from '../components/Icon';
import { IssueForm } from '../components/IssueForm';
import { Markdown } from '../components/Markdown';
import { ActionButton, BackLink, LoadStatus, MetaItem, PageTitle, useBack } from '../components/page';
import { AssigneeEditor, PriorityMenu, StatusMenu } from '../components/QuickEdit';
import { ResolveDialog } from '../components/ResolveDialog';
import { daysBetween, formatLongDate } from '../dates';
import { issueCategories, issueStatuses, resolutionTypes } from '../styles';

/** The issue list, filtered as it was, or whichever page this issue was opened from. */
const useIssueBack = () => useBack('/issues', 'Back to issues');

export function IssuePage() {
  const back = useIssueBack();
  const { id = '' } = useParams();
  const { data: issue, error } = useQuery(issueQuery(id));
  if (isMissing(error)) return <Navigate to={back.to} replace />;
  if (!issue) return <LoadStatus error={error} />;
  return <IssueDetail key={issue.id} issue={issue} />;
}

function IssueDetail({ issue }: { issue: Issue }) {
  const navigate = useNavigate();
  const back = useIssueBack();
  const [editing, setEditing] = useState(false);
  const [dialog, setDialog] = useState<'delete' | 'resolve'>();
  const deletion = useDelete('issues', issue.id);

  const edit = (on: boolean) => {
    setEditing(on);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <>
      <PageTitle>{`#${issue.id} ${issue.title}`}</PageTitle>
      <div className="flex flex-wrap items-center justify-between gap-y-3 mb-8">
        <BackLink {...back} />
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
          onConfirm={() => deletion.mutate(undefined, {
            onSuccess: () => {
              flushSync(() => setEditing(false)); // An open edit form would warn about unsaved changes.
              navigate(back.to);
            },
          })}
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
        <IssueView issue={issue} onResolve={() => setDialog('resolve')} />
      )}
    </>
  );
}

function IssueView({ issue, onResolve }: { issue: Issue; onResolve: () => void }) {
  useMarkSeen('issues', issue); // Not in IssueDetail, as an open edit form doesn't show later changes.
  const status = issueStatuses[issue.status];
  const category = issue.category && issueCategories[issue.category];
  return (
    <>
      <div className="rounded-2xl border border-line bg-surface/50 mb-10 shadow-xl">
        {/* Clips the bar to the card's corners. The card can't, as that would cut off open menus. */}
        <div className="h-4 -mb-3 overflow-hidden rounded-t-2xl">
          <div className={`h-1 w-full ${status.bar}`} />
        </div>
        <div className="p-6 md:p-8">
          <div className="flex flex-wrap items-center gap-1.5 mb-4">
            <StatusMenu issue={issue} onResolve={onResolve} className="gap-1.5 px-2.5 py-1" />
            <PriorityMenu issue={issue} className="gap-1.5 px-2.5 py-1" />
            {category && (
              <span className={`inline-flex items-center text-xs px-2.5 py-1 rounded-full border font-semibold ${category.badge}`}>
                {category.label}
              </span>
            )}
          </div>
          <h1 className="text-3xl md:text-4xl font-bold text-ink-strong tracking-tight leading-tight mb-6">{issue.title}</h1>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <MetaItem icon="calendar" label="Submitted" accent={status.accent}>
              <div className="text-sm text-ink">{formatLongDate(issue.date)}</div>
            </MetaItem>
            {issue.dueDate && (
              <MetaItem icon="clock" label="Due" accent={status.accent}>
                <div className="text-sm text-ink">{formatLongDate(issue.dueDate)}</div>
              </MetaItem>
            )}
            {issue.reporter && (
              <MetaItem icon="person" label="Reporter" accent={status.accent}>
                <div className="text-sm text-ink">{issue.reporter}</div>
              </MetaItem>
            )}
            <MetaItem icon="shield" label="Assignee" accent={status.accent}>
              <AssigneeEditor issue={issue} />
            </MetaItem>
          </div>
          {issue.tags && issue.tags.length > 0 && (
            <div className="mt-4 pt-4 border-t border-line flex flex-wrap gap-1.5">
              {issue.tags.map(tag => (
                <span key={tag} className="bg-raised text-ink-muted px-2 py-0.5 rounded text-xs font-mono">{tag}</span>
              ))}
            </div>
          )}
          {issue.description && (
            <p className="mt-4 pt-4 border-t border-line text-ink-muted leading-relaxed">{issue.description}</p>
          )}
        </div>
      </div>
      {(issue.status === 'resolved' || issue.status === 'closed') && (issue.resolvedDate || issue.resolvedBy || issue.resolutionType) && <Resolution issue={issue} />}
      {issue.body && <Markdown body={issue.body} linkClass="prose-a:text-rose-ink" />}
    </>
  );
}

function Resolution({ issue }: { issue: Issue }) {
  const type = issue.resolutionType && resolutionTypes[issue.resolutionType];
  return (
    <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/5 overflow-hidden mb-10 shadow-xl">
      <div className="h-1 w-full bg-emerald-500" />
      <div className="p-6 md:p-8">
        <div className="flex items-center gap-2 mb-4">
          <Icon name="checkCircle" className="w-4 h-4 text-emerald-ink shrink-0" />
          <h2 className="text-sm font-semibold uppercase tracking-widest text-emerald-ink">Resolution</h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {issue.resolvedDate && (
            <MetaItem icon="calendar" label="Resolved" accent="text-emerald-ink" tile="bg-emerald-500/20">
              <div className="text-sm text-ink">{formatLongDate(issue.resolvedDate)}</div>
              <div className="text-xs text-emerald-ink mt-0.5">{timeToResolve(daysBetween(issue.date, issue.resolvedDate))}</div>
            </MetaItem>
          )}
          {issue.resolvedBy && (
            <MetaItem icon="person" label="Resolved by" accent="text-emerald-ink" tile="bg-emerald-500/20">
              <div className="text-sm text-ink">{issue.resolvedBy}</div>
            </MetaItem>
          )}
        </div>
        {type && (
          <div className="mt-4 pt-4 border-t border-emerald-500/30">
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
