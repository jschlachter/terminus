import { useQuery } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Link, useSearchParams } from 'react-router';
import { type Event, eventsQuery, issuesQuery, type Unseen, unseenQuery, useMe } from '../api';
import { EventRow } from '../components/EventRow';
import { Icon } from '../components/Icon';
import { IssueRow } from '../components/IssueRow';
import { backTo, LoadStatus, Nothing, PageTitle, Section } from '../components/page';
import { MarkAllSeen } from '../components/Unseen';
import { Updated } from '../components/Updated';
import { WeekPicker } from '../components/WeekPicker';
import { formatDate, formatDays, isDate, isOn, today, weekOf } from '../dates';
import { dueBetween } from '../issues';
import { eventCategories } from '../styles';

/** How many due issues to show before "Show all". */
const dueLimit = 8;

const count = (n: number) => `${n} event${n === 1 ? '' : 's'}`;
const dueCount = (n: number) => `${n} issue${n === 1 ? '' : 's'} due`;

export function CalendarPage() {
  const now = today(useMe().timeZone);
  const [params, setParams] = useSearchParams();
  const dateParam = params.get('date') ?? '';
  const date = isDate(dateParam) ? dateParam : now;
  const week = weekOf(date);
  const { data: events, dataUpdatedAt, error } = useQuery(eventsQuery(week[0], week[6]));
  // Saturday and Sunday are only shown when something is on them.
  const days = week.filter((day, i) => i < 5 || events?.some(e => isOn(e, day)));
  const label = formatDays(days);

  const issues = useQuery(issuesQuery);
  const { data: unseen } = useQuery(unseenQuery);
  const heading = useRef<HTMLHeadingElement>(null);
  const due = dueBetween(issues.data ?? [], week[0], week[6]);
  // Unlike the calendar, this includes a weekend day when only an issue is due on it.
  const dueDays = week.filter(day => days.includes(day) || due.some(issue => issue.dueDate === day));
  const [expandedWeek, setExpandedWeek] = useState('');
  const shown = expandedWeek === week[0] ? due : due.slice(0, dueLimit);

  const goToDue = (day: string) => {
    const { id } = due.find(issue => issue.dueDate === day)!;
    // Rendered right away, as the issue may be past the limit.
    if (!shown.some(issue => issue.id === id)) flushSync(() => setExpandedWeek(week[0]));
    const row = document.getElementById(`due-${id}`)!;
    row.querySelector('a')!.focus({ preventScroll: true });
    row.scrollIntoView({ block: 'center' });
  };

  return (
    <>
      <PageTitle>{`Calendar: ${label}`}</PageTitle>
      <div className="mb-8">
        <div className="flex items-center justify-between gap-2 mb-3">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-indigo-ink">
            <Icon name="calendar" className="w-3.5 h-3.5" />
            Work Week
          </span>
          <Link
            to={`/events/new?week=${date}`}
            className="inline-flex items-center gap-1.5 text-xs font-semibold bg-indigo-700 hover:bg-indigo-800 text-white px-3 py-1.5 rounded-lg transition-colors"
          >
            <Icon name="plus" className="w-3.5 h-3.5" />
            New event
          </Link>
        </div>
        <h1 ref={heading} tabIndex={-1} className="text-4xl font-bold tracking-tight text-ink-strong outline-none">{label}</h1>
        <p className="mt-2 flex flex-wrap gap-x-4 text-sm text-ink-muted">
          <span>{events ? `${count(events.length)} scheduled` : '\u00a0'}</span>
          {events && <Updated at={[dataUpdatedAt, issues.dataUpdatedAt]} />}
          <MarkAllSeen unseen={unseen} events={events} issues={shown} focusNext={heading} />
        </p>
      </div>

      <WeekPicker date={date} label={label} onChange={d => setParams({ date: d }, { preventScrollReset: true })} />

      <div className="flex flex-wrap gap-3 mb-8">
        {Object.entries(eventCategories).map(([category, style]) => (
          <span key={category} className={`inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full border font-medium capitalize ${style.badge}`}>
            <span className={`w-1.5 h-1.5 rounded-full ${style.dot}`} />
            {category}
          </span>
        ))}
      </div>

      {events ? (
        <div className="space-y-4">
          {days.map(day => (
            <Day
              key={day}
              day={day}
              isToday={day === now}
              events={events.filter(e => isOn(e, day))}
              unseen={unseen}
              due={due.filter(issue => issue.dueDate === day).length}
              onDue={() => goToDue(day)}
            />
          ))}
        </div>
      ) : (
        <LoadStatus error={error} />
      )}

      <div className="mt-10">
        <Section title={`Due ${formatDays(dueDays)}`} link={<Link to="/issues" className={linkClass}>All issues →</Link>} query={issues}>
          {due.length > 0 ? (
            <ul className="space-y-2">
              {shown.map(issue => (
                <IssueRow key={issue.id} id={`due-${issue.id}`} issue={issue} unseen={unseen?.issues.includes(issue.id)} today={now} state={backTo(`/calendar?date=${date}`)} />
              ))}
            </ul>
          ) : (
            <Nothing>No open issues are due this week.</Nothing>
          )}
          {shown.length < due.length && (
            <button type="button" onClick={() => setExpandedWeek(week[0])} className={`${linkClass} mt-3`}>
              Show all {due.length}
            </button>
          )}
        </Section>
      </div>
    </>
  );
}

const linkClass = 'shrink-0 text-sm text-rose-ink hover:underline';

function Day({ day, isToday, events, unseen, due, onDue }: {
  day: string;
  isToday: boolean;
  events: Event[];
  unseen?: Unseen;
  /** How many issues are due. */
  due: number;
  /** Goes to those issues. */
  onDue: () => void;
}) {
  return (
    <div className={`rounded-2xl border overflow-hidden transition-all ${isToday ? 'border-indigo-500/40' : 'border-line'}`}>
      <div className={`flex items-center gap-4 px-5 py-3 ${isToday ? 'bg-indigo-500/15' : 'bg-surface/60'} ${events.length > 0 ? 'border-b border-line' : ''}`}>
        <div className={`flex flex-col items-center justify-center w-11 h-11 rounded-xl text-sm font-bold leading-none shrink-0 ${isToday ? 'bg-indigo-700 text-white' : 'bg-raised text-ink-muted'}`}>
          <span className="text-[9px] font-semibold uppercase tracking-wide">{formatDate(day, { weekday: 'short' })}</span>
          <span className="text-lg mt-0.5">{formatDate(day, { day: 'numeric' })}</span>
        </div>
        <div className="flex items-center gap-2 flex-1 min-w-0">
          <span className={`font-semibold text-sm ${isToday ? 'text-indigo-ink' : 'text-ink'}`}>
            {formatDate(day, { weekday: 'long', month: 'short', day: 'numeric' })}
          </span>
          {isToday && (
            <span className="text-[10px] font-bold uppercase tracking-wider bg-indigo-500/30 text-indigo-ink px-2 py-0.5 rounded-full">
              Today
            </span>
          )}
        </div>
        {/* On two lines on phones, which have no room for both counts beside "Today". */}
        <div className="shrink-0 flex flex-col sm:flex-row items-end sm:gap-1 text-xs text-ink-muted tabular-nums">
          <span>{events.length === 0 ? 'No events' : count(events.length)}</span>
          {due > 0 && (
            <>
              <span className="hidden sm:inline">·</span>
              <button
                type="button"
                aria-label={`${dueCount(due)} ${formatDate(day, { weekday: 'long', month: 'short', day: 'numeric' })}`}
                onClick={onDue}
                className="font-semibold text-rose-ink hover:underline"
              >
                {dueCount(due)}
              </button>
            </>
          )}
        </div>
      </div>
      {events.length > 0 && (
        <ul className={`divide-y divide-line ${isToday ? 'bg-indigo-500/5' : 'bg-surface/20'}`}>
          {events.map(event => <EventRow key={event.id} event={event} unseen={unseen?.events.includes(event.id)} day={day} back={`/calendar?date=${day}`} />)}
        </ul>
      )}
    </div>
  );
}
