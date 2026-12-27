import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router';
import { type Event, eventsQuery } from '../api';
import { Icon } from '../components/Icon';
import { LoadStatus } from '../components/page';
import { WeekPicker } from '../components/WeekPicker';
import { formatDate, formatDays, isDate, today, weekOf } from '../dates';
import { eventCategories, noEventCategory } from '../styles';

const count = (n: number) => `${n} event${n === 1 ? '' : 's'}`;

export function CalendarPage() {
  const [params, setParams] = useSearchParams();
  const dateParam = params.get('date') ?? '';
  const date = isDate(dateParam) ? dateParam : today();
  const week = weekOf(date);
  const { data: events, error } = useQuery(eventsQuery(week[0], week[6]));
  // Saturday and Sunday are only shown when something is on them.
  const days = week.filter((day, i) => i < 5 || events?.some(e => e.date === day));
  const label = formatDays(days);

  return (
    <>
      <div className="mb-8">
        <div className="flex items-center justify-between gap-2 mb-3">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-indigo-400">
            <Icon name="calendar" className="w-3.5 h-3.5" />
            Work Week
          </span>
          <Link
            to={`/events/new?week=${date}`}
            className="inline-flex items-center gap-1.5 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white px-3 py-1.5 rounded-lg transition-colors"
          >
            <Icon name="plus" className="w-3.5 h-3.5" />
            New event
          </Link>
        </div>
        <h1 className="text-4xl font-bold tracking-tight text-white">{label}</h1>
        <p className="mt-2 text-sm text-gray-500">{events ? `${count(events.length)} scheduled` : '\u00a0'}</p>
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
            <Day key={day} day={day} events={events.filter(e => e.date === day)} />
          ))}
        </div>
      ) : (
        <LoadStatus error={error} />
      )}
    </>
  );
}

function Day({ day, events }: { day: string; events: Event[] }) {
  const isToday = day === today();
  return (
    <div className={`rounded-2xl border overflow-hidden transition-all ${isToday ? 'border-indigo-500/40 shadow-lg shadow-indigo-950/50' : 'border-gray-800'}`}>
      <div className={`flex items-center gap-4 px-5 py-3 ${isToday ? 'bg-indigo-950/60' : 'bg-gray-900/60'} ${events.length > 0 ? 'border-b border-gray-800/60' : ''}`}>
        <div className={`flex flex-col items-center justify-center w-11 h-11 rounded-xl text-sm font-bold leading-none shrink-0 ${isToday ? 'bg-indigo-500 text-white shadow-md shadow-indigo-500/30' : 'bg-gray-800 text-gray-400'}`}>
          <span className="text-[9px] font-semibold uppercase tracking-wide opacity-80">{formatDate(day, { weekday: 'short' })}</span>
          <span className="text-lg mt-0.5">{formatDate(day, { day: 'numeric' })}</span>
        </div>
        <div className="flex items-center gap-2 flex-1 min-w-0">
          <span className={`font-semibold text-sm ${isToday ? 'text-indigo-200' : 'text-gray-300'}`}>
            {formatDate(day, { weekday: 'long', month: 'short', day: 'numeric' })}
          </span>
          {isToday && (
            <span className="text-[10px] font-bold uppercase tracking-wider bg-indigo-500/30 text-indigo-300 px-2 py-0.5 rounded-full">
              Today
            </span>
          )}
        </div>
        {events.length === 0 ? (
          <span className="text-xs text-gray-700 ml-auto">No events</span>
        ) : (
          <span className="text-xs text-gray-600 ml-auto tabular-nums">{count(events.length)}</span>
        )}
      </div>
      {events.length > 0 && (
        <ul className={`divide-y divide-gray-800/40 ${isToday ? 'bg-indigo-950/10' : 'bg-gray-900/20'}`}>
          {events.map(event => <EventRow key={event.id} event={event} />)}
        </ul>
      )}
    </div>
  );
}

function EventRow({ event }: { event: Event }) {
  const style = event.category ? eventCategories[event.category] : noEventCategory;
  return (
    <li className={`flex gap-4 px-5 py-4 border-l-2 ${style.border} hover:bg-white/2 transition-colors`}>
      <div className="flex flex-col items-end shrink-0 w-16 pt-0.5 tabular-nums">
        <span className="text-sm font-semibold text-gray-200">{event.startTime}</span>
        <span className="text-xs text-gray-600 mt-0.5">{event.endTime}</span>
      </div>
      <div className="flex flex-col items-center shrink-0">
        <div className={`w-2 h-2 rounded-full mt-1.5 ring-2 ring-gray-950 ${style.dot}`} />
        <div className="w-px flex-1 bg-gray-800 mt-1.5" />
      </div>
      <div className="flex-1 min-w-0 pb-1">
        <div className="flex items-start gap-2 flex-wrap">
          <Link to={`/events/${event.id}`} className="group/title">
            <h3 className="font-semibold text-white leading-snug group-hover/title:text-indigo-300 transition-colors">
              {event.title}
              <Icon name="external" className="inline-block w-3 h-3 ml-1 opacity-0 group-hover/title:opacity-60 -translate-y-px transition-opacity" />
            </h3>
          </Link>
          {event.category && (
            <span className={`mt-0.5 text-[11px] px-2 py-0.5 rounded-full border font-semibold capitalize shrink-0 ${style.badge}`}>
              {event.category}
            </span>
          )}
        </div>
        {event.location && (
          <div className="flex items-center gap-1 mt-1.5 text-xs text-gray-500">
            <Icon name="location" className="w-3 h-3 shrink-0" />
            {event.location}
          </div>
        )}
        {event.description && <p className="mt-2 text-sm text-gray-400 leading-relaxed">{event.description}</p>}
      </div>
    </li>
  );
}
