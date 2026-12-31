import { useLocation, useNavigate, useOutletContext } from 'react-router';
import { Icon } from '../components/Icon';
import { IssueForm } from '../components/IssueForm';
import type { LayoutContext } from '../components/Layout';
import { BackLink, PageTitle } from '../components/page';
import type { IssueDraft } from '../components/QuickAdd';

export function NewIssuePage() {
  const navigate = useNavigate();
  const { clearDraft } = useOutletContext<LayoutContext>();
  // Set by "More details" in the quick add dialog.
  const { key, state } = useLocation();
  const draft = (state as { draft?: IssueDraft } | null)?.draft;
  return (
    <>
      <PageTitle>New issue</PageTitle>
      <div className="flex mb-8"><BackLink to="/issues">Back to issues</BackLink></div>
      <div className="mb-8">
        <div className="flex items-center gap-2 mb-3">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-rose-ink">
            <Icon name="plus" className="w-3.5 h-3.5" />
            New Issue
          </span>
        </div>
        <h1 className="text-4xl font-bold tracking-tight text-ink-strong">Submit an Issue</h1>
        <p className="mt-2 text-sm text-ink-muted">Describe the problem, request, or feedback below.</p>
      </div>
      <IssueForm
        key={key} // "More details" can be used on this page too.
        initial={draft}
        onSaved={issue => {
          if (draft) clearDraft();
          // Going back would otherwise fill in the saved draft again.
          navigate(`/issues/${issue.id}`, { replace: Boolean(draft) });
        }}
        onCancel={() => navigate('/issues')}
      />
    </>
  );
}
