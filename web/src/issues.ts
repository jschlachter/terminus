import type { Issue } from './api';

// Which issues the list shows, and in what order. Dates are YYYY-MM-DD strings, so they compare as text.

export interface IssueFilters {
  /** A single status, or undefined for active issues. */
  status?: Issue['status'] | 'all';
  /** A name in any case, '' for unassigned, or undefined for everyone. */
  assignee?: string;
  search?: string;
}

const priorities = ['critical', 'high', 'medium', 'low', undefined];

const isActive = (issue: Issue) => issue.status === 'open' || issue.status === 'in-progress';

export const isOverdue = (issue: Issue, today: string) =>
  isActive(issue) && issue.dueDate !== undefined && issue.dueDate < today;

export function filterIssues(issues: Issue[], { status, assignee, search = '' }: IssueFilters): Issue[] {
  const words = search.toLowerCase().split(/\s+/);
  return issues.filter(issue => {
    if (status === undefined ? !isActive(issue) : status !== 'all' && issue.status !== status) return false;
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

/** The names in order. Names that differ only in case are one person. */
const uniqueNames = (names: (string | undefined)[]) =>
  [...new Map(names.flatMap(name => (name ? [[name.toLowerCase(), name]] : []))).values()]
    .sort((a, b) => a.localeCompare(b));

/** Everyone with an issue, by name. */
export const assigneesOf = (issues: Issue[]) => uniqueNames(issues.map(issue => issue.assignee));

/** Everyone who has reported or been assigned an issue, by name. */
export const peopleOf = (issues: Issue[]) => uniqueNames(issues.flatMap(issue => [issue.reporter, issue.assignee]));

export const tagsOf = (issues: Issue[]) =>
  [...new Set(issues.flatMap(issue => issue.tags ?? []))].sort((a, b) => a.localeCompare(b));
