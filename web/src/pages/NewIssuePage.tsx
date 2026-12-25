import { useNavigate } from 'react-router';
import { Icon } from '../components/Icon';
import { IssueForm } from '../components/IssueForm';
import { BackLink } from '../components/page';

export function NewIssuePage() {
  const navigate = useNavigate();
  return (
    <>
      <div className="flex mb-8"><BackLink to="/issues">Back to issues</BackLink></div>
      <div className="mb-8">
        <div className="flex items-center gap-2 mb-3">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-rose-400">
            <Icon name="plus" className="w-3.5 h-3.5" />
            New Issue
          </span>
        </div>
        <h1 className="text-4xl font-bold tracking-tight text-white">Submit an Issue</h1>
        <p className="mt-2 text-sm text-gray-500">Describe the problem, request, or feedback below.</p>
      </div>
      <IssueForm onSaved={issue => navigate(`/issues/${issue.id}`)} onCancel={() => navigate('/issues')} />
    </>
  );
}
