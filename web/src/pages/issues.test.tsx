import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, expect, test, vi } from 'vitest';
import type { Issue, Unseen } from '../api';
import { sam, signedInClient, unseenApi } from '../testing';
import { IssueListPage } from './IssueListPage';
import { IssuePage } from './IssuePage';

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

const issue = (id: number, title: string, fields: Partial<Issue> = {}): Issue => ({
  id, title, date: '2026-07-01', status: 'open',
  createdAt: '2026-07-01T09:00:00-05:00', updatedAt: '2026-07-01T09:00:00-05:00',
  ...fields,
});

const samples = () => [
  issue(1, 'Login fails', { assignee: 'Dev Team' }),
  issue(2, 'Printer jam'),
  issue(3, 'Old outage', { assignee: 'Dev Team', status: 'closed' }),
];

/** Opens the app at a path, with an API that holds these issues. */
function open(path: string, issues = samples(), unseen: Partial<Unseen> = {}) {
  const api = { down: false };
  const marks = unseenApi(unseen);
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (api.down) return Response.json({ detail: 'Down' }, { status: 500 });
    const marked = marks.answer(url, init);
    if (marked) return marked;
    const id = Number(url.match(/^\/api\/issues\/(\d+)$/)?.[1]);
    const index = issues.findIndex(i => i.id === id);
    if (init?.method === 'DELETE') {
      issues.splice(index, 1);
      return new Response(null, { status: 204 });
    }
    if (!id) return Response.json(issues);
    return index < 0 ? Response.json({}, { status: 404 }) : Response.json(issues[index]);
  });
  // jsdom doesn't implement modal dialogs.
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };

  const router = createMemoryRouter(
    [
      { path: '/issues', element: <IssueListPage /> },
      { path: '/issues/:id', element: <IssuePage /> },
    ],
    { initialEntries: [path] },
  );
  const queryClient = signedInClient({ ...sam, firstName: 'Dev', lastName: 'Team' });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { user: userEvent.setup(), router, queryClient, api, marks };
}

/** Waits until the list shows exactly these titles, in order. */
const shows = (...titles: string[]) =>
  waitFor(() => {
    const rows = screen.queryAllByRole('listitem').map(row => row.textContent);
    expect(rows).toEqual(titles.map(title => expect.stringContaining(title)));
  });

const searchBox = () => screen.getByRole<HTMLInputElement>('searchbox', { name: 'Search issues' });

test('the default list has only active issues', async () => {
  open('/issues');
  await shows('Login fails', 'Printer jam');
  expect(screen.getByRole('status').textContent).toBe('Showing 2 of 3 issues');
});

test('a link with filters shows the matching issues and sets the toolbar', async () => {
  open('/issues?status=all&assignee=dev%20team&q=o&sort=newest');
  await shows('Old outage', 'Login fails');
  expect(searchBox().value).toBe('o');
  expect(screen.getByRole<HTMLSelectElement>('combobox', { name: 'Assignee' }).value).toBe('Dev Team');
});

test('filters go in the URL and can be cleared', async () => {
  const { user, router } = open('/issues');
  await shows('Login fails', 'Printer jam');
  await user.selectOptions(screen.getByRole('combobox', { name: 'Assignee' }), 'Unassigned');
  await shows('Printer jam');
  expect(router.state.location.search).toBe('?assignee=');
  await user.type(searchBox(), 'login');
  await screen.findByText('No issues match.');
  await user.click(screen.getAllByRole('button', { name: 'Clear filters' })[0]);
  await shows('Login fails', 'Printer jam');
  expect(router.state.location.search).toBe('');
  expect(searchBox().value).toBe('');
});

const prioritized = () => [
  issue(1, 'Login fails', { priority: 'high' }),
  issue(2, 'Printer jam'),
  issue(3, 'Slow page', { priority: 'low' }),
];
const prioritySelect = () => screen.getByRole<HTMLSelectElement>('combobox', { name: 'Priority' });

test('the priority filter goes in the URL, includes no priority, and can be cleared', async () => {
  const { user, router } = open('/issues', prioritized());
  await shows('Login fails', 'Slow page', 'Printer jam');
  await user.selectOptions(prioritySelect(), 'High');
  await shows('Login fails');
  expect(router.state.location.search).toBe('?priority=high');
  await user.selectOptions(prioritySelect(), 'No priority');
  await shows('Printer jam');
  expect(router.state.location.search).toBe('?priority=');
  await user.selectOptions(prioritySelect(), 'All priorities');
  await shows('Login fails', 'Slow page', 'Printer jam');
  expect(router.state.location.search).toBe('');
  await user.selectOptions(prioritySelect(), 'Low');
  await user.click(screen.getByRole('button', { name: 'Clear filters' }));
  await shows('Login fails', 'Slow page', 'Printer jam');
  expect(router.state.location.search).toBe('');
});

test.each([
  ['low', 'low', ['Slow page']],
  ['', '', ['Printer jam']],
  ['urgent', '*', ['Login fails', 'Slow page', 'Printer jam']],
])('a link with priority "%s" sets the filter, or is ignored if unknown', async (priority, selected, titles) => {
  open(`/issues?priority=${priority}`, prioritized());
  await shows(...titles);
  expect(prioritySelect().value).toBe(selected);
});

test('typing a search adds no history entries, and Back updates the search box', async () => {
  const { user, router } = open('/issues?q=login');
  await shows('Login fails');
  await user.selectOptions(screen.getByRole('combobox', { name: 'Status' }), 'All statuses');
  await user.clear(searchBox());
  await user.type(searchBox(), 'outage');
  await shows('Old outage');
  await act(() => router.navigate(-1));
  await shows('Login fails');
  expect(searchBox().value).toBe('login');
});

test('going back from an issue returns to the filtered list', async () => {
  const { user } = open('/issues?status=closed');
  await user.click(await screen.findByRole('link', { name: /Old outage/ }));
  await user.click(await screen.findByRole('link', { name: 'Back to issues' }));
  await shows('Old outage');
});

test('deleting an issue returns to the filtered list', async () => {
  const { user, router } = open('/issues?status=all');
  await user.click(await screen.findByRole('link', { name: /Printer jam/ }));
  await user.click(await screen.findByRole('button', { name: 'Delete' }));
  await waitFor(() => expect(screen.getAllByRole('button', { name: 'Delete' })).toHaveLength(2));
  await user.click(screen.getAllByRole('button', { name: 'Delete' })[1]);
  await shows('Login fails', 'Old outage');
  expect(router.state.location.search).toBe('?status=all');
});

test('an issue opened directly goes back to the default list', async () => {
  const { user } = open('/issues/3');
  await user.click(await screen.findByRole('link', { name: 'Back to issues' }));
  await shows('Login fails', 'Printer jam');
});

test('a failed refresh keeps the list and says it may be out of date', async () => {
  const { queryClient, api } = open('/issues');
  await shows('Login fails', 'Printer jam');
  screen.getByText('Updated just now');
  api.down = true;
  await act(() => queryClient.refetchQueries());
  await screen.findByText(/may be out of date/);
  await shows('Login fails', 'Printer jam');
});

const myIssues = () => screen.getByRole('button', { name: 'My issues' });

test('My issues turns the assignee filter on and off, and keeps other filters', async () => {
  const { user, router } = open('/issues?status=all');
  await shows('Login fails', 'Printer jam', 'Old outage');
  expect(myIssues().getAttribute('aria-pressed')).toBe('false');
  await user.click(myIssues());
  await shows('Login fails', 'Old outage');
  expect(router.state.location.search).toBe('?status=all&assignee=Dev+Team');
  expect(myIssues().getAttribute('aria-pressed')).toBe('true');
  await user.click(myIssues());
  await shows('Login fails', 'Printer jam', 'Old outage');
  expect(router.state.location.search).toBe('?status=all');
});

test('My issues appears pressed for a bookmark with the name in another case', async () => {
  open('/issues?assignee=dev%20team');
  await shows('Login fails');
  expect(myIssues().getAttribute('aria-pressed')).toBe('true');
});

test('the tab is titled after the list, then the issue, and the list again after going back', async () => {
  const { user, router } = open('/issues');
  await waitFor(() => expect(document.title).toBe('Issues · Terminus'));
  await user.click(await screen.findByRole('link', { name: 'Printer jam' }));
  await waitFor(() => expect(document.title).toBe('#2 Printer jam · Terminus'));
  await act(() => router.navigate(-1));
  await waitFor(() => expect(document.title).toBe('Issues · Terminus'));
});

/** Waits until the list marks exactly these issues. */
const marks = (expected: Record<string, 'New' | 'Updated'>) =>
  waitFor(() => {
    const found = screen.getAllByText(/^(New|Updated)$/).map(badge => [within(badge.closest('li')!).getByRole('link').textContent, badge.textContent]);
    expect(Object.fromEntries(found)).toEqual(expected);
  });

const markAll = () => screen.queryByRole('button', { name: 'Mark all as seen' });

test('only unseen issues are marked, and opening one clears its mark', async () => {
  const updatedAt = '2026-07-02T14:00:00.123456Z';
  const issues = [issue(1, 'Login fails', { updatedAt }), issue(2, 'Printer jam'), issue(3, 'Slow page')];
  const { user, marks: server } = open('/issues', issues, { issues: [1, 2] });
  await marks({ 'Login fails': 'Updated', 'Printer jam': 'New' });

  await user.click(screen.getByRole('link', { name: 'Login fails' }));
  await waitFor(() => expect(server.sent).toEqual([{ path: '/api/issues/1/seen', body: { updatedAt } }]));
  await user.click(await screen.findByRole('link', { name: 'Back to issues' }));
  await marks({ 'Printer jam': 'New' });
});

test('Mark all as seen clears the marks and itself, and moves focus to the search box', async () => {
  const { user, marks: server } = open('/issues', samples(), { issues: [1, 2] });
  await marks({ 'Login fails': 'New', 'Printer jam': 'New' });
  await user.click(markAll()!);
  await waitFor(() => expect(markAll()).toBeNull());
  expect(screen.queryByText('New')).toBeNull();
  expect(server.sent).toEqual([{ path: '/api/seen', body: { asOf: server.unseen.asOf } }]);
  expect(document.activeElement).toBe(searchBox());
});

test('Mark all as seen is left out when only issues that the filters hide are marked', async () => {
  const { user } = open('/issues', samples(), { issues: [3] });
  await shows('Login fails', 'Printer jam');
  expect(markAll()).toBeNull();
  await user.selectOptions(screen.getByRole('combobox', { name: 'Status' }), 'All statuses');
  await screen.findByRole('button', { name: 'Mark all as seen' });
});

test('a failed Mark all as seen says so and keeps the marks', async () => {
  const { user, marks: server } = open('/issues', samples(), { issues: [1] });
  await marks({ 'Login fails': 'New' });
  server.down = true;
  await user.click(markAll()!);
  expect((await screen.findByRole('alert')).textContent).toBe('Not marked. Marks are down');
  await marks({ 'Login fails': 'New' });
});

test('the list still shows when the marks fail to load', async () => {
  const { marks: server, queryClient } = open('/issues', samples(), { issues: [1] });
  server.down = true;
  await act(() => queryClient.resetQueries({ queryKey: ['unseen'] }));
  await shows('Login fails', 'Printer jam');
  expect(screen.queryByText('New')).toBeNull();
});
