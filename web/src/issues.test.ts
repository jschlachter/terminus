import { expect, test } from 'vitest';
import type { Issue } from './api';
import { filterIssues, isOverdue, sortByAttention } from './issues';

const today = '2026-07-15';

const issue = (id: number, fields: Partial<Issue> = {}): Issue => ({
  id, title: `Issue ${id}`, date: '2026-07-01', status: 'open',
  createdAt: '2026-07-01T09:00:00-05:00', updatedAt: '2026-07-01T09:00:00-05:00',
  ...fields,
});

const ids = (issues: Issue[]) => issues.map(i => i.id);

test('attention order is overdue, priority, oldest, then finished issues newest first', () => {
  const issues = [
    issue(1, { status: 'closed', date: '2026-06-01', priority: 'critical' }),
    issue(2, { status: 'resolved', date: '2026-06-20' }),
    issue(3),
    issue(4, { priority: 'low' }),
    issue(5, { priority: 'medium' }),
    issue(6, { priority: 'high', date: '2026-07-10' }),
    issue(7, { priority: 'high', date: '2026-07-02', status: 'in-progress' }),
    issue(8, { priority: 'critical' }),
    issue(9, { dueDate: '2026-07-14' }),
    issue(10, { dueDate: '2026-07-14', priority: 'low' }),
  ];
  expect(ids(sortByAttention(issues, today))).toEqual([10, 9, 8, 7, 6, 5, 4, 3, 2, 1]);
});

test.each([
  ['due yesterday is overdue', { dueDate: '2026-07-14' }, true],
  ['due today is not overdue', { dueDate: '2026-07-15' }, false],
  ['resolved after its due date is not overdue', { dueDate: '2026-07-14', status: 'resolved' }, false],
  ['without a due date is not overdue', {}, false],
] as const)('an issue %s', (_, fields, overdue) => {
  expect(isOverdue(issue(1, fields), today)).toBe(overdue);
});

test('an empty assignee means unassigned, and names ignore case', () => {
  const issues = [issue(1, { assignee: 'Dev Team' }), issue(2)];
  expect(ids(filterIssues(issues, { assignee: '' }))).toEqual([2]);
  expect(ids(filterIssues(issues, { assignee: 'dev team' }))).toEqual([1]);
  expect(ids(filterIssues(issues, {}))).toEqual([1, 2]);
});

test('every search word must match, in any searched field but not the body', () => {
  const issues = [
    issue(1, { title: 'Login fails', reporter: 'Sarah Chen', tags: ['auth'] }),
    issue(2, { title: 'Login is slow', body: 'Seen by Sarah' }),
  ];
  expect(ids(filterIssues(issues, { search: ' LOGIN  sarah auth #1 ' }))).toEqual([1]);
  expect(ids(filterIssues(issues, { search: 'login' }))).toEqual([1, 2]);
});
