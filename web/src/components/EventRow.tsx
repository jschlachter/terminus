import { Link } from 'react-router';
import type { Event } from '../api';
import { formatDate } from '../dates';
import { eventCategories, noEventCategory } from '../styles';
import { Icon } from './Icon';
import { backTo } from './page';
import { UnseenBadge } from './Unseen';

/** An event in a day's list, which it may have begun before. back is the page to return to. */
export function EventRow({ event, unseen, day, started, back }: { event: Event; unseen?: boolean; day: string; started?: boolean; back: string }) {
  const continued = event.date < day;
  const style = event.category ? eventCategories[event.category] : noEventCategory;
  return (
    <li className={`flex gap-4 px-5 py-4 border-l-2 ${style.border} hover:bg-raised/50 transition-colors`}>
      <div className="flex flex-col items-end shrink-0 w-16 pt-0.5 tabular-nums">
        <span className="text-sm font-semibold text-ink">{continued ? 'Until' : event.startTime}</span>
        <span className="text-xs text-ink-muted mt-0.5 text-right">
          {event.endTime}
          {event.endDate !== day && <> <span className="whitespace-nowrap">+1 day</span></>}
        </span>
      </div>
      <div className="flex flex-col items-center shrink-0">
        <div className={`w-2 h-2 rounded-full mt-1.5 ring-2 ring-page ${style.dot}`} />
        <div className="w-px flex-1 bg-line mt-1.5" />
      </div>
      <div className="flex-1 min-w-0 pb-1">
        <div className="flex items-start gap-2 flex-wrap">
          <Link to={`/events/${event.id}`} state={backTo(back)} className="group/title">
            <h3 className="font-semibold text-ink-strong leading-snug group-hover/title:text-indigo-ink transition-colors">
              {event.title}
              <Icon name="external" className="inline-block w-3 h-3 ml-1 opacity-0 group-hover/title:opacity-60 -translate-y-px transition-opacity" />
            </h3>
          </Link>
          {unseen && <UnseenBadge item={event} className="mt-0.5" />}
          {started && (
            <span className="mt-0.5 text-[11px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider shrink-0 bg-indigo-500/30 text-indigo-ink">
              Now
            </span>
          )}
          {event.category && (
            <span className={`mt-0.5 text-[11px] px-2 py-0.5 rounded-full border font-semibold capitalize shrink-0 ${style.badge}`}>
              {event.category}
            </span>
          )}
        </div>
        {continued && (
          <p className="mt-1 text-xs text-ink-muted">Continued from {formatDate(event.date, { weekday: 'long' })}, {event.startTime}</p>
        )}
        {event.location && (
          <div className="flex items-center gap-1 mt-1.5 text-xs text-ink-muted">
            <Icon name="location" className="w-3 h-3 shrink-0" />
            {event.location}
          </div>
        )}
        {event.description && <p className="mt-2 text-sm text-ink-muted leading-relaxed">{event.description}</p>}
      </div>
    </li>
  );
}
