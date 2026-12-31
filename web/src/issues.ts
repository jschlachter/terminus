import type { Issue } from './api';
import { addDays } from './dates';

// Which issues the list shows, and in what order. Dates are YYYY-MM-DD strings, so they compare as text.

export interface IssueFilters {
  /** A single status, or undefined for active issues. */
  status?: Issue['status'] | 'all';
  /** A single priority, '' for issues without one, or undefined for all. */
  priority?: Issue['priority'] | '';
  /** A name in any case, '' for unassigned, or undefined for everyone. */
  assignee?: string;
  search?: string;
}

const priorities = ['critical', 'high', 'medium', 'low', undefined];

const isActive = (issue: Issue) => issue.status === 'open' || issue.status === 'in-progress';

export const isOverdue = (issue: Issue, today: string) =>
  isActive(issue) && issue.dueDate !== undefined && issue.dueDate < today;

export function filterIssues(issues: Issue[], { status, priority, assignee, search = '' }: IssueFilters): Issue[] {
  const words = search.toLowerCase().split(/\s+/);
  return issues.filter(issue => {
    if (status === undefined ? !isActive(issue) : status !== 'all' && issue.status !== status) return false;
    if (priority !== undefined && (issue.priority ?? '') !== priority) return false;
    if (assignee !== undefined && (issue.assignee ?? '').toLowerCase() !== assignee.toLowerCase()) return false;
    const text = [issue.title, issue.description, ...(issue.tags ?? []), issue.reporter, issue.assignee, `#${issue.id}`]
      .join('\n')
      .toLowerCase();
    return words.every(word => text.includes(word));
  });
}

const newestFirst = (a: Issue, b: Issue) => b.date.localeCompare(a.date) || b.id - a.id;

export const sortNewest = (issues: Issue[]) => [...issues].sort(newestFirst);

/** Active issues first: overdue, then by priority, then oldest. Finished issues follow, newest first. */
export const sortByAttention = (issues: Issue[], today: string) =>
  [...issues].sort((a, b) => {
    if (isActive(a) !== isActive(b)) return isActive(a) ? -1 : 1;
    if (!isActive(a)) return newestFirst(a, b);
    return (
      Number(isOverdue(b, today)) - Number(isOverdue(a, today)) ||
      priorities.indexOf(a.priority) - priorities.indexOf(b.priority) ||
      newestFirst(b, a)
    );
  });

/** Active issues due from one day to another, by due date, then priority, then oldest. */
export const dueBetween = (issues: Issue[], from: string, to: string) =>
  issues
    .filter(issue => isActive(issue) && issue.dueDate !== undefined && issue.dueDate >= from && issue.dueDate <= to)
    .sort((a, b) =>
      a.dueDate!.localeCompare(b.dueDate!) ||
      priorities.indexOf(a.priority) - priorities.indexOf(b.priority) ||
      newestFirst(b, a),
    );

/** Active issues that are overdue, critical or due within 3 days, so that Friday's include Monday's. */
export function needsAttention(issues: Issue[], today: string) {
  const soon = addDays(today, 3);
  return sortByAttention(
    issues.filter(issue => isActive(issue) && (issue.priority === 'critical' || (issue.dueDate !== undefined && issue.dueDate <= soon))),
    today,
  );
}

/** The 5 issues added or updated last, latest first. */
export const recentlyChanged = (issues: Issue[]) =>
  [...issues].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt) || b.id - a.id).slice(0, 5);

/** Everyone with an issue, by name. Names that differ only in case are one person. */
export const assigneesOf = (issues: Issue[]) =>
  [...new Map(issues.flatMap(({ assignee }) => (assignee ? [[assignee.toLowerCase(), assignee]] : []))).values()]
    .sort((a, b) => a.localeCompare(b));

/** The distinct values, most used first, then alphabetically. Those that differ only in case are one. */
function byUse(values: (string | undefined)[]) {
  const uses = new Map<string, { value: string; count: number }>();
  for (const value of values) {
    if (value) uses.set(value.toLowerCase(), { value, count: (uses.get(value.toLowerCase())?.count ?? 0) + 1 });
  }
  return [...uses.values()].sort((a, b) => b.count - a.count || a.value.localeCompare(b.value)).map(({ value }) => value);
}

/** Everyone who has reported or been assigned an issue, most used first. */
export const namesOf = (issues: Issue[]) => byUse(issues.flatMap(issue => [issue.reporter, issue.assignee]));

/** Every tag, most used first. */
export const tagsOf = (issues: Issue[]) => byUse(issues.flatMap(issue => issue.tags ?? []));

/** Up to 5 known values that match the text: those that start with it, then those that contain it. */
export function suggest(known: string[], text: string) {
  const typed = text.toLowerCase();
  const matches = known.filter(value => value.toLowerCase().includes(typed));
  const starts = (value: string) => value.toLowerCase().startsWith(typed);
  return [...matches.filter(starts), ...matches.filter(value => !starts(value))].slice(0, 5);
}
