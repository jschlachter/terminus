import { useQuery } from '@tanstack/react-query';
import { useRef } from 'react';
import { Link } from 'react-router';
import { eventsQuery, type Issue, issuesQuery, type Unseen, unseenQuery, useMe } from '../api';
import { EventRow } from '../components/EventRow';
import { Icon } from '../components/Icon';
import { IssueRow, StatusBadge } from '../components/IssueRow';
import { backTo, Nothing, PageTitle, Section } from '../components/page';
import { MarkAllSeen, UnseenBadge } from '../components/Unseen';
import { Updated } from '../components/Updated';
import { formatDate, timeAgo, timeNow, today } from '../dates';
import { needsAttention, recentlyChanged } from '../issues';
import { fullName } from '../me';

const back = backTo('/today');

export function TodayPage() {
  const me = useMe();
  const date = today(me.timeZone);
  const now = `${date} ${timeNow(me.timeZone)}`;
  const myName = fullName(me);
  // Render after every refresh, even one without changes, so that events end and the day changes on time.
  const events = useQuery({ ...eventsQuery(date, date), notifyOnChangeProps: 'all' });
  const issues = useQuery({ ...issuesQuery, notifyOnChangeProps: 'all' });
  const { data: unseen } = useQuery(unseenQuery);
  const heading = useRef<HTMLHeadingElement>(null);

  const remaining = events.data?.filter(event => `${event.endDate} ${event.endTime}` > now);
  const attention = needsAttention(issues.data ?? [], date);
  const recent = recentlyChanged(issues.data ?? []);
  const isMine = (issue: Issue) => issue.assignee?.toLowerCase() === myName.toLowerCase();

  return (
    <>
      <PageTitle>Today</PageTitle>
      <span className="inline-flex items-center gap-1.5 mb-3 text-xs font-semibold uppercase tracking-widest text-indigo-ink">
        <Icon name="clock" className="w-3.5 h-3.5" />
        Today
      </span>
      <h1 ref={heading} tabIndex={-1} className="text-4xl font-bold tracking-tight text-ink-strong outline-none">
        {formatDate(date, { weekday: 'long', month: 'long', day: 'numeric' })}
      </h1>
      <p className="mt-2 mb-8 min-h-5 flex flex-wrap gap-x-4 text-sm text-ink-muted">
        <Updated at={[events.dataUpdatedAt, issues.dataUpdatedAt]} />
        <MarkAllSeen unseen={unseen} events={remaining} issues={[...attention, ...recent]} focusNext={heading} />
      </p>

      <Section title="Events" link={<Link to="/calendar" className={linkClass}>Calendar →</Link>} query={events}>
        {remaining?.length ? (
          <ul className="rounded-2xl border border-line overflow-hidden divide-y divide-line bg-surface/20">
            {remaining.map(event => <EventRow key={event.id} event={event} unseen={unseen?.events.includes(event.id)} day={date} started={`${event.date} ${event.startTime}` <= now} back="/today" />)}
          </ul>
        ) : (
          <Nothing>{events.data?.length ? 'No more events today.' : 'No events today.'}</Nothing>
        )}
      </Section>

      <Section title="Needs attention" link={<Link to="/issues" className={linkClass}>All issues →</Link>} query={issues}>
        <div className="flex items-baseline justify-between gap-4 mb-2">
          <h3 className="text-sm font-semibold text-ink">Assigned to you</h3>
          <Link to={`/issues?${new URLSearchParams({ assignee: myName })}`} className={linkClass}>All my issues →</Link>
        </div>
        <IssueRows issues={attention.filter(isMine)} unseen={unseen} today={date} />
        <h3 className="text-sm font-semibold text-ink mt-5 mb-2">Everyone else</h3>
        <IssueRows issues={attention.filter(issue => !isMine(issue))} unseen={unseen} today={date} />
      </Section>

      <Section title="Recently changed" query={issues}>
        {recent.length ? (
          <ul className="divide-y divide-line">
            {recent.map(issue => (
              <li key={issue.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm">
                <StatusBadge status={issue.status} />
                <Link to={`/issues/${issue.id}`} state={back} className="flex-1 min-w-32 wrap-anywhere text-ink hover:text-ink-strong hover:underline">
                  {issue.title}
                </Link>
                {unseen?.issues.includes(issue.id) && <UnseenBadge item={issue} />}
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

function IssueRows({ issues, unseen, today }: { issues: Issue[]; unseen?: Unseen; today: string }) {
  if (issues.length === 0) return <Nothing>Nothing needs attention.</Nothing>;
  return (
    <ul className="space-y-2">
      {issues.map(issue => <IssueRow key={issue.id} issue={issue} unseen={unseen?.issues.includes(issue.id)} today={today} state={back} />)}
    </ul>
  );
}
