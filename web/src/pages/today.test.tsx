import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { Event, Issue } from '../api';
import { setMyName } from '../myName';
import { CalendarPage } from './CalendarPage';
import { EventPage } from './EventPage';
import { IssuePage } from './IssuePage';
import { TodayPage } from './TodayPage';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime('2026-07-15T14:30:00-05:00');
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const saved = '2026-07-15T14:25:00-05:00';

const event = (id: number, title: string, startTime: string, endTime: string): Event => ({
  id, title, date: '2026-07-15', startTime, endTime, createdAt: saved, updatedAt: saved,
});

const issue = (id: number, title: string, fields: Partial<Issue> = {}): Issue => ({
  id, title, date: '2026-07-01', status: 'open', createdAt: saved, updatedAt: saved, ...fields,
});

/** Opens the app at a path, with an API that holds these items. */
function open(path: string, { events = [], issues = [] }: { events?: Event[]; issues?: Issue[] }) {
  const api = { eventsDown: false };
  vi.stubGlobal('fetch', async (input: string, init?: RequestInit) => {
    const { pathname, searchParams } = new URL(input, 'http://localhost');
    if (api.eventsDown && pathname === '/api/events') return Response.json({ detail: 'Events are down' }, { status: 500 });
    const [, , kind, id] = pathname.split('/');
    const items: { id: number }[] = kind === 'events' ? events : issues;
    if (init?.method === 'DELETE') {
      items.splice(items.findIndex(item => item.id === Number(id)), 1);
      return new Response(null, { status: 204 });
    }
    if (id) return Response.json(items.find(item => item.id === Number(id)));
    if (kind === 'issues') return Response.json(issues);
    return Response.json(events.filter(e => e.date >= searchParams.get('from')! && e.date <= searchParams.get('to')!));
  });
  // jsdom doesn't implement modal dialogs.
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };

  const router = createMemoryRouter(
    [
      { path: '/', element: <TodayPage /> },
      { path: '/calendar', element: <CalendarPage /> },
      { path: '/events/:id', element: <EventPage /> },
      { path: '/issues/:id', element: <IssuePage /> },
    ],
    { initialEntries: [path] },
  );
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { user: userEvent.setup(), router, queryClient, api };
}

const section = (name: string) => within(screen.getByRole('region', { name }));

const day = () => [
  event(1, 'Standup', '09:00', '09:15'),
  event(2, 'Planning', '14:00', '15:00'),
  event(3, 'Demo', '16:00', '17:00'),
];

test('events leave the page when they end, and the one under way is marked', async () => {
  const { queryClient } = open('/', { events: day() });
  await screen.findByText('Demo');
  expect(screen.queryByText('Standup')).toBeNull();
  const rows = section('Events').getAllByRole('listitem').map(row => row.textContent);
  expect(rows).toEqual([expect.stringMatching(/Planning.*Now/), expect.not.stringContaining('Now')]);

  // The refresh brings no new data, only a later time.
  vi.setSystemTime('2026-07-15T17:00:00-05:00');
  await act(() => queryClient.refetchQueries());
  await screen.findByText('No more events today.');
});

const work = () => [
  issue(1, 'Critical outage', { priority: 'critical' }),
  issue(2, 'Late report', { dueDate: '2026-07-14', assignee: 'sam lee' }),
  issue(3, 'Someday', { assignee: 'Sam Lee' }),
];

test('without a name, all issues that need attention are in one list', async () => {
  open('/', { issues: work() });
  await waitFor(() => expect(section('Needs attention').getAllByRole('listitem').map(row => row.textContent)).toEqual([
    expect.stringContaining('Late report'),
    expect.stringContaining('Critical outage'),
  ]));
  expect(screen.queryByText('Assigned to you')).toBeNull();
});

test('with a name, your own issues come first and the others still show', async () => {
  setMyName('Sam Lee');
  open('/', { issues: work() });
  await screen.findByText('Everyone else');
  const [mine, others] = section('Needs attention').getAllByRole('list');
  expect(within(mine).getAllByRole('listitem').map(row => row.textContent)).toEqual([expect.stringContaining('Late report')]);
  expect(within(others).getAllByRole('listitem').map(row => row.textContent)).toEqual([expect.stringContaining('Critical outage')]);
  expect(screen.getByRole('link', { name: /All my issues/ }).getAttribute('href')).toBe('/issues?assignee=Sam+Lee');
});

test('recent changes say whether an issue was added or updated', async () => {
  open('/', {
    issues: [
      issue(1, 'Old', { createdAt: '2026-07-01T09:00:00-05:00', updatedAt: '2026-07-15T12:30:00-05:00', status: 'closed' }),
      issue(2, 'New'),
    ],
  });
  await waitFor(() => expect(section('Recently changed').getAllByRole('listitem').map(row => row.textContent)).toEqual([
    'OpenNewAdded 5 minutes ago',
    'ClosedOldUpdated 2 hours ago',
  ]));
});

test('issues still show when events fail, and a failed refresh keeps the events', async () => {
  const { api, queryClient } = open('/', { events: day(), issues: work() });
  await screen.findByText('Demo');
  api.eventsDown = true;
  await act(() => queryClient.refetchQueries());
  await section('Events').findByText(/may be out of date/);
  expect(screen.getByText('Demo')).toBeTruthy();

  await act(() => queryClient.resetQueries({ queryKey: ['events'] }));
  await section('Events').findByText('Events are down');
  expect(section('Needs attention').getByText('Critical outage')).toBeTruthy();
});

test.each(['Planning', 'Critical outage'])('going back from %s returns to Today', async title => {
  const { user, router } = open('/', { events: day(), issues: work() });
  await user.click((await screen.findAllByRole('link', { name: title }))[0]);
  await user.click(await screen.findByRole('link', { name: 'Back to today' }));
  expect(router.state.location.pathname).toBe('/');
});

test('deleting an issue opened from Today returns there', async () => {
  const { user, router } = open('/', { issues: work() });
  await user.click((await screen.findAllByRole('link', { name: 'Critical outage' }))[0]);
  await user.click(await screen.findByRole('button', { name: 'Delete' }));
  await waitFor(() => expect(screen.getAllByRole('button', { name: 'Delete' })).toHaveLength(2));
  await user.click(screen.getAllByRole('button', { name: 'Delete' })[1]);
  await waitFor(() => expect(router.state.location.pathname).toBe('/'));
});

test('an old link to a week opens the calendar', async () => {
  const { router } = open('/?date=2026-07-01', {});
  await screen.findByRole('heading', { level: 1, name: 'June 29 – July 3, 2026' });
  expect(router.state.location.pathname + router.state.location.search).toBe('/calendar?date=2026-07-01');
});
