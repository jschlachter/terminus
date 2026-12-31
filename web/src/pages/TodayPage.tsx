import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { Link, Navigate, useLocation, useSearchParams } from 'react-router';
import { eventsQuery, type Issue, issuesQuery } from '../api';
import { EventRow } from '../components/EventRow';
import { Icon } from '../components/Icon';
import { IssueRow, StatusBadge } from '../components/IssueRow';
import { backTo } from '../components/page';
import { formatDate, timeAgo, timeNow, today } from '../dates';
import { needsAttention, recentlyChanged } from '../issues';
import { useMyName } from '../myName';

const back = backTo('/');

export function TodayPage() {
  const [params] = useSearchParams();
  const { search } = useLocation();
  // The calendar used to be here, and links to its weeks may still be around.
  if (params.has('date')) return <Navigate to={`/calendar${search}`} replace />;
  return <Today />;
}

function Today() {
  const date = today();
  const now = timeNow();
  const myName = useMyName();
  // Render after every refresh, even one without changes, so that events end and the day changes on time.
  const events = useQuery({ ...eventsQuery(date, date), notifyOnChangeProps: 'all' });
  const issues = useQuery({ ...issuesQuery, notifyOnChangeProps: 'all' });

  const remaining = events.data?.filter(event => event.endTime > now);
  const attention = needsAttention(issues.data ?? [], date);
  const isMine = (issue: Issue) => issue.assignee?.toLowerCase() === myName?.toLowerCase();

  return (
    <>
      <span className="inline-flex items-center gap-1.5 mb-3 text-xs font-semibold uppercase tracking-widest text-indigo-ink">
        <Icon name="clock" className="w-3.5 h-3.5" />
        Today
      </span>
      <h1 className="text-4xl font-bold tracking-tight text-ink-strong mb-8">
        {formatDate(date, { weekday: 'long', month: 'long', day: 'numeric' })}
      </h1>

      <Section title="Events" link={<Link to="/calendar" className={linkClass}>Calendar →</Link>} query={events}>
        {remaining?.length ? (
          <ul className="rounded-2xl border border-line overflow-hidden divide-y divide-line bg-surface/20">
            {remaining.map(event => <EventRow key={event.id} event={event} started={event.startTime <= now} back="/" />)}
          </ul>
        ) : (
          <Nothing>{events.data?.length ? 'No more events today.' : 'No events today.'}</Nothing>
        )}
      </Section>

      <Section title="Needs attention" link={<Link to="/issues" className={linkClass}>All issues →</Link>} query={issues}>
        {myName ? (
          <>
            <div className="flex items-baseline justify-between gap-4 mb-2">
              <h3 className="text-sm font-semibold text-ink">Assigned to you</h3>
              <Link to={`/issues?${new URLSearchParams({ assignee: myName })}`} className={linkClass}>All my issues →</Link>
            </div>
            <IssueRows issues={attention.filter(isMine)} today={date} />
            <h3 className="text-sm font-semibold text-ink mt-5 mb-2">Everyone else</h3>
            <IssueRows issues={attention.filter(issue => !isMine(issue))} today={date} />
          </>
        ) : (
          <IssueRows issues={attention} today={date} />
        )}
      </Section>

      <Section title="Recently changed" query={issues}>
        {issues.data?.length ? (
          <ul className="divide-y divide-line">
            {recentlyChanged(issues.data).map(issue => (
              <li key={issue.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm">
                <StatusBadge status={issue.status} />
                <Link to={`/issues/${issue.id}`} state={back} className="flex-1 min-w-0 wrap-anywhere text-ink hover:text-ink-strong hover:underline">
                  {issue.title}
                </Link>
                <span className="text-xs text-ink-muted">
                  {issue.createdAt === issue.updatedAt ? 'Added' : 'Updated'} {timeAgo(issue.updatedAt)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <Nothing>No issues yet.</Nothing>
        )}
      </Section>
    </>
  );
}

const linkClass = 'shrink-0 text-sm text-rose-ink hover:underline';

/** A titled part of the page. It loads and fails on its own, and keeps its last data if a refresh fails. */
function Section({ title, link, query, children }: {
  title: string;
  link?: ReactNode;
  query: { data?: unknown; error: Error | null; isPaused: boolean };
  children: ReactNode;
}) {
  return (
    <section aria-label={title} className="mb-10">
      <div className="flex items-baseline justify-between gap-4 mb-3">
        <h2 className="text-lg font-semibold text-ink-strong">{title}</h2>
        {link}
      </div>
      <div role="status">
        {query.data !== undefined && (query.error || query.isPaused) && (
          <p className="mb-3 text-sm text-amber-ink">Couldn’t refresh. This may be out of date.</p>
        )}
      </div>
      {/* Not LoadStatus, whose error scrolls into view and would move the rest of the page. */}
      {query.data !== undefined ? children : query.error ? (
        <p role="alert" className="text-sm text-red-ink">{query.error.message}</p>
      ) : (
        <Nothing>Loading…</Nothing>
      )}
    </section>
  );
}

function IssueRows({ issues, today }: { issues: Issue[]; today: string }) {
  if (issues.length === 0) return <Nothing>Nothing needs attention.</Nothing>;
  return (
    <ul className="space-y-2">
      {issues.map(issue => <IssueRow key={issue.id} issue={issue} today={today} state={back} />)}
    </ul>
  );
}

const Nothing = ({ children }: { children: ReactNode }) => <p className="text-sm text-ink-muted">{children}</p>;
