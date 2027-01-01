import { useEffect, useState } from 'react';
import { timeAgo } from '../dates';

/** Says how long ago the page's data was loaded. Takes each query's dataUpdatedAt, and goes by the oldest. */
export function Updated({ at }: { at: number[] }) {
  // Keeps counting when refreshes fail or pause, which is when it matters most.
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => tick(n => n + 1), 10_000);
    return () => clearInterval(timer);
  }, []);

  const loaded = at.filter(time => time > 0); // 0 until a query has data.
  if (loaded.length === 0) return null;
  return <span>Updated {timeAgo(new Date(Math.min(...loaded)).toISOString())}</span>;
}
