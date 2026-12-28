import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router';
import { type Event, eventsQuery } from '../api';
import { EventRow } from '../components/EventRow';
import { Icon } from '../components/Icon';
import { LoadStatus } from '../components/page';
import { WeekPicker } from '../components/WeekPicker';
import { formatDate, formatDays, isDate, today, weekOf } from '../dates';
import { eventCategories } from '../styles';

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
