import { Link } from 'react-router';
import type { Event } from '../api';
import { eventCategories, noEventCategory } from '../styles';
import { Icon } from './Icon';
import { backTo } from './page';

/** An event in a day's list. back is the page to return to, if not the calendar. */
export function EventRow({ event, started, back }: { event: Event; started?: boolean; back?: string }) {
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
          <Link to={`/events/${event.id}`} state={back && backTo(back)} className="group/title">
            <h3 className="font-semibold text-white leading-snug group-hover/title:text-indigo-300 transition-colors">
              {event.title}
              <Icon name="external" className="inline-block w-3 h-3 ml-1 opacity-0 group-hover/title:opacity-60 -translate-y-px transition-opacity" />
            </h3>
          </Link>
          {started && (
            <span className="mt-0.5 text-[11px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider shrink-0 bg-indigo-500/30 text-indigo-300">
              Now
            </span>
          )}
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
