import { expect, test } from 'vitest';
import type { Issue } from './api';
import { dueBetween, filterIssues, isOverdue, namesOf, needsAttention, recentlyChanged, sortByAttention, suggest, tagsOf } from './issues';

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

test('due issues are the active ones in the range, by due date, priority, then oldest', () => {
  const issues = [
    issue(1, { dueDate: '2026-07-12' }),
    issue(2, { dueDate: '2026-07-19' }),
    issue(3, { dueDate: '2026-07-13', priority: 'low' }),
    issue(4, { dueDate: '2026-07-13', priority: 'high', date: '2026-07-02' }),
    issue(5, { dueDate: '2026-07-13', priority: 'high', status: 'in-progress' }),
    issue(6, { dueDate: '2026-07-14', status: 'resolved' }),
    issue(7, { dueDate: '2026-07-20' }),
    issue(8, { priority: 'critical' }),
  ];
  expect(ids(dueBetween(issues, '2026-07-13', '2026-07-19'))).toEqual([5, 4, 3, 2]);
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

test('an empty priority means issues without one', () => {
  const issues = [issue(1, { priority: 'high' }), issue(2), issue(3, { priority: 'low' })];
  expect(ids(filterIssues(issues, { priority: 'high' }))).toEqual([1]);
  expect(ids(filterIssues(issues, { priority: '' }))).toEqual([2]);
  expect(ids(filterIssues(issues, {}))).toEqual([1, 2, 3]);
});

test('every search word must match, in any searched field but not the body', () => {
  const issues = [
    issue(1, { title: 'Login fails', reporter: 'Sarah Chen', tags: ['auth'] }),
    issue(2, { title: 'Login is slow', body: 'Seen by Sarah' }),
  ];
  expect(ids(filterIssues(issues, { search: ' LOGIN  sarah auth #1 ' }))).toEqual([1]);
  expect(ids(filterIssues(issues, { search: 'login' }))).toEqual([1, 2]);
});

test('at most 5 values are suggested, best match first and then most used', () => {
  const issues = [
    issue(1, { tags: ['api', 'rapid', 'export', 'vpn', 'smtp', 'ui'] }),
    issue(2, { tags: ['rapid', 'export', 'vpn', 'API docs', 'capital'] }),
    issue(3, { tags: ['rapid', 'export', 'API docs', 'apiary', 'therapist'] }),
    issue(4, { tags: ['rapid'] }),
  ];
  const known = tagsOf(issues);
  expect(suggest(known, '')).toEqual(['rapid', 'export', 'API docs', 'vpn', 'api']);
  expect(suggest(known, 'Api')).toEqual(['API docs', 'api', 'apiary', 'rapid', 'capital']);
});

test('names count uses as reporter and assignee, ignoring case', () => {
  const issues = [
    issue(1, { reporter: 'Ana', assignee: 'Dev Team' }),
    issue(2, { reporter: 'Sam' }),
    issue(3, { reporter: 'dev team', assignee: 'Sam' }),
    issue(4, { assignee: 'Sam' }),
  ];
  expect(namesOf(issues)).toEqual(['Sam', 'dev team', 'Ana']);
});

test('active issues that are overdue, critical or due within 3 days need attention', () => {
  const issues = [
    issue(1, { dueDate: '2026-07-14' }),
    issue(2, { dueDate: '2026-07-15' }),
    issue(3, { dueDate: '2026-07-18' }),
    issue(4, { dueDate: '2026-07-19' }),
    issue(5, { priority: 'critical' }),
    issue(6, { priority: 'critical', status: 'resolved' }),
    issue(7, { priority: 'high' }),
  ];
  expect(ids(needsAttention(issues, today))).toEqual([1, 5, 2, 3]);
});

test('recent changes are the 5 latest, whatever their UTC offset', () => {
  const issues = [1, 2, 3, 4, 5, 6].map(id => issue(id, { updatedAt: `2026-07-0${id}T09:00:00-05:00` }));
  issues.push(issue(7, { updatedAt: '2026-07-06T13:00:00Z' })); // An hour before issue 6.
  expect(ids(recentlyChanged(issues))).toEqual([6, 7, 5, 4, 3]);
});
