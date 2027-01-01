// Dates are YYYY-MM-DD strings. They are only turned into Date objects at UTC
// midnight and formatted in UTC, so the browser's time zone never shifts them.

const parse = (date: string) => new Date(`${date}T00:00:00Z`);

export const isDate = (value: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(parse(value).getTime());

/** Today in a time zone, normally the account's. */
export const today = (timeZone: string) =>
  new Intl.DateTimeFormat('sv-SE', { timeZone }).format(new Date());

/** The time now in a time zone, as HH:MM like event times. */
export const timeNow = (timeZone: string) =>
  new Intl.DateTimeFormat('sv-SE', { timeZone, hour: '2-digit', minute: '2-digit' }).format(new Date());

/** Whether an event takes place on a day. One that ends at midnight isn't on the day that begins then. */
export const isOn = (event: { date: string; endDate: string; endTime: string }, day: string) =>
  event.date === day || (event.date < day && `${event.endDate} ${event.endTime}` > `${day} 00:00`);

/** How long ago a timestamp was, such as "5 minutes ago". */
export function timeAgo(timestamp: string): string {
  const minutes = Math.floor((Date.now() - Date.parse(timestamp)) / 60_000);
  if (minutes < 1) return 'just now';
  const format = new Intl.RelativeTimeFormat('en-US');
  if (minutes < 60) return format.format(-minutes, 'minute');
  if (minutes < 24 * 60) return format.format(-Math.floor(minutes / 60), 'hour');
  return format.format(-Math.floor(minutes / (24 * 60)), 'day');
}

export function addDays(date: string, days: number): string {
  const d = parse(date);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Monday to Sunday of the week containing date. */
export function weekOf(date: string): string[] {
  const day = parse(date).getUTCDay();
  const monday = addDays(date, day === 0 ? -6 : 1 - day);
  return [0, 1, 2, 3, 4, 5, 6].map(i => addDays(monday, i));
}

export const formatDate = (date: string, options: Intl.DateTimeFormatOptions) =>
  parse(date).toLocaleDateString('en-US', { ...options, timeZone: 'UTC' });

export const formatLongDate = (date: string) =>
  formatDate(date, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });

/** The range from the first to the last of the given days. */
export const formatDays = (days: string[]) =>
  `${formatDate(days[0], { month: 'long', day: 'numeric' })} – ${formatDate(days[days.length - 1], { month: 'long', day: 'numeric', year: 'numeric' })}`;

export const daysBetween = (from: string, to: string) =>
  (parse(to).getTime() - parse(from).getTime()) / 86_400_000;
