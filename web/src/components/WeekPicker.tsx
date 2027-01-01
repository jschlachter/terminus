import { useEffect, useState } from 'react';
import { useMe } from '../api';
import { addDays, today } from '../dates';
import { Icon } from './Icon';

const arrowClass = 'flex items-center justify-center w-8 h-8 rounded-lg bg-raised text-ink-muted hover:text-ink-strong transition-colors shrink-0';

export function WeekPicker({ date, label, onChange }: { date: string; label: string; onChange: (date: string) => void }) {
  const { timeZone } = useMe();
  // Typing a date passes through other valid dates, such as the year 0002, so
  // keep what is typed here and navigate once it settles.
  const [typed, setTyped] = useState(date);
  useEffect(() => setTyped(date), [date]);
  useEffect(() => {
    if (typed === date || typed < '1000') return;
    const timer = setTimeout(() => onChange(typed), 500);
    return () => clearTimeout(timer);
  }, [typed, date]);

  return (
    <div className="flex items-center gap-2 sm:gap-3 px-4 py-3 rounded-xl bg-surface/60 border border-line mb-8 flex-wrap">
      <button aria-label="Previous week" className={arrowClass} onClick={() => onChange(addDays(date, -7))}>
        <Icon name="chevronLeft" />
      </button>
      <div className="flex items-center gap-3 flex-1 min-w-0">
        <input
          type="date"
          aria-label="Week of"
          value={typed}
          onChange={e => setTyped(e.target.value)}
          className="bg-page border border-line-strong text-ink text-sm rounded-lg px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent shrink-0"
        />
        <span className="text-sm text-ink-muted hidden sm:block truncate">{label}</span>
      </div>
      <button
        className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-indigo-500/20 text-indigo-ink border border-indigo-500/30 hover:bg-indigo-500/30 transition-colors shrink-0"
        onClick={() => onChange(today(timeZone))}
      >
        Today
      </button>
      <button aria-label="Next week" className={arrowClass} onClick={() => onChange(addDays(date, 7))}>
        <Icon name="chevronRight" />
      </button>
    </div>
  );
}
