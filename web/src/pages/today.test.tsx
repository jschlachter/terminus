import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { Event, Issue, Unseen, User } from '../api';
import { isOn } from '../dates';
import { sam, signedInClient, unseenApi } from '../testing';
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

const event = (id: number, title: string, startTime: string, endTime: string, date = '2026-07-15', endDate = date): Event => ({
  id, title, date, startTime, endDate, endTime, timeZone: 'America/Chicago', createdAt: saved, updatedAt: saved,
});

const issue = (id: number, title: string, fields: Partial<Issue> = {}): Issue => ({
  id, title, date: '2026-07-01', status: 'open', createdAt: saved, updatedAt: saved, ...fields,
});

/** Opens Today, with an API that holds these items. */
function open({ events = [], issues = [], unseen, me = sam }: { events?: Event[]; issues?: Issue[]; unseen?: Partial<Unseen>; me?: User }) {
  const api = { eventsDown: false };
  const marks = unseenApi(unseen);
  vi.stubGlobal('fetch', async (input: string, init?: RequestInit) => {
    const { pathname, searchParams } = new URL(input, 'http://localhost');
    if (api.eventsDown && pathname === '/api/events') return Response.json({ detail: 'Events are down' }, { status: 500 });
    const marked = marks.answer(pathname, init);
    if (marked) return marked;
    const [, , kind, id] = pathname.split('/');
    const items: { id: number }[] = kind === 'events' ? events : issues;
    if (init?.method === 'DELETE') {
      items.splice(items.findIndex(item => item.id === Number(id)), 1);
      return new Response(null, { status: 204 });
    }
    if (id) return Response.json(items.find(item => item.id === Number(id)));
    if (kind === 'issues') return Response.json(issues);
    return Response.json(events.filter(e => isOn(e, searchParams.get('from')!)));
  });
  // jsdom doesn't implement modal dialogs.
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };

  const router = createMemoryRouter(
    [
      { path: '/today', element: <TodayPage /> },
      { path: '/events/:id', element: <EventPage /> },
      { path: '/issues/:id', element: <IssuePage /> },
    ],
    { initialEntries: ['/today'] },
  );
  const queryClient = signedInClient(me);
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { user: userEvent.setup(), router, queryClient, api, marks };
}

const section = (name: string) => within(screen.getByRole('region', { name }));

const day = () => [
  event(1, 'Standup', '09:00', '09:15'),
  event(2, 'Planning', '14:00', '15:00'),
  event(3, 'Demo', '16:00', '17:00'),
];

test('events leave the page when they end, and the one under way is marked', async () => {
  const { queryClient } = open({ events: day() });
  await screen.findByText('Demo');
  expect(screen.queryByText('Standup')).toBeNull();
  const rows = section('Events').getAllByRole('listitem').map(row => row.textContent);
  expect(rows).toEqual([expect.stringMatching(/Planning.*Now/), expect.not.stringContaining('Now')]);

  // The refresh brings no new data, only a later time.
  vi.setSystemTime('2026-07-15T17:00:00-05:00');
  await act(() => queryClient.refetchQueries());
  await screen.findByText('No more events today.');
});

test('an event that began yesterday shows until it ends', async () => {
  const { queryClient } = open({
    events: [
      event(1, 'Over', '20:00', '23:00', '2026-07-14'),
      event(2, 'Migration', '22:00', '15:00', '2026-07-14', '2026-07-15'),
      event(3, 'Night shift', '20:00', '04:00', '2026-07-15', '2026-07-16'),
    ],
  });
  await screen.findByText('Migration');
  const rows = () => section('Events').getAllByRole('listitem').map(row => row.textContent);
  expect(rows()).toEqual([expect.stringMatching(/Migration.*Now/), expect.stringMatching(/04:00 \+1 day.*Night shift/)]);
  expect(rows()[1]).not.toContain('Now');

  vi.setSystemTime('2026-07-15T21:00:00-05:00');
  await act(() => queryClient.refetchQueries());
  await waitFor(() => expect(rows()).toEqual([expect.stringMatching(/Night shift.*Now/)]));
});

test('events that ended yesterday don’t count as today’s', async () => {
  open({ events: [event(1, 'Over', '20:00', '23:00', '2026-07-14')] });
  await screen.findByText('No events today.');
});

test.each([
  ['America/Chicago', 'Wednesday, July 15', 'Due Jul 15, 2026'],
  ['Asia/Kolkata', 'Thursday, July 16', 'Overdue, Jul 15, 2026'],
])('in %s, today is %s and decides what is overdue', async (timeZone, heading, due) => {
  open({ issues: [issue(1, 'Late report', { dueDate: '2026-07-15' })], me: { ...sam, timeZone } });
  await screen.findByRole('heading', { level: 1, name: heading });
  await screen.findByText(due);
});

const work = () => [
  issue(1, 'Critical outage', { priority: 'critical' }),
  issue(2, 'Late report', { dueDate: '2026-07-14', assignee: 'sam lee' }),
  issue(3, 'Someday', { assignee: 'Sam Lee' }),
];

test('your own issues come first and the others still show', async () => {
  open({ issues: work() });
  await screen.findByText('Everyone else');
  const [mine, others] = section('Needs attention').getAllByRole('list');
  expect(within(mine).getAllByRole('listitem').map(row => row.textContent)).toEqual([expect.stringContaining('Late report')]);
  expect(within(others).getAllByRole('listitem').map(row => row.textContent)).toEqual([expect.stringContaining('Critical outage')]);
  expect(screen.getByRole('link', { name: /All my issues/ }).getAttribute('href')).toBe('/issues?assignee=Sam+Lee');
});

test('recent changes say whether an issue was added or updated', async () => {
  open({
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
  const { api, queryClient } = open({ events: day(), issues: work() });
  await screen.findByText('Demo');
  screen.getByText('Updated just now');
  api.eventsDown = true;
  vi.setSystemTime('2026-07-15T14:35:00-05:00');
  await act(() => queryClient.refetchQueries());
  await section('Events').findByText(/may be out of date/);
  expect(screen.getByText('Demo')).toBeTruthy();
  screen.getByText('Updated 5 minutes ago'); // The issues did refresh, but the events are older.

  await act(() => queryClient.resetQueries({ queryKey: ['events'] }));
  await section('Events').findByText('Events are down');
  expect(section('Needs attention').getByText('Critical outage')).toBeTruthy();
});

test.each(['Planning', 'Critical outage'])('going back from %s returns to Today', async title => {
  const { user, router } = open({ events: day(), issues: work() });
  await user.click((await screen.findAllByRole('link', { name: title }))[0]);
  await user.click(await screen.findByRole('link', { name: 'Back to today' }));
  expect(router.state.location.pathname).toBe('/today');
});

test('deleting an issue opened from Today returns there', async () => {
  const { user, router } = open({ issues: work() });
  await user.click((await screen.findAllByRole('link', { name: 'Critical outage' }))[0]);
  await user.click(await screen.findByRole('button', { name: 'Delete' }));
  await waitFor(() => expect(screen.getAllByRole('button', { name: 'Delete' })).toHaveLength(2));
  await user.click(screen.getAllByRole('button', { name: 'Delete' })[1]);
  await waitFor(() => expect(router.state.location.pathname).toBe('/today'));
});

test('unseen events and issues are marked in every section until Mark all as seen', async () => {
  const { user, marks } = open({ events: day(), issues: work(), unseen: { events: [3], issues: [1] } });
  await screen.findByText('Demo');
  await screen.findByRole('button', { name: 'Mark all as seen' });
  const marked = (name: string) =>
    section(name).getAllByText('New').map(badge => within(badge.closest('li')!).getByRole('link').textContent);
  expect(marked('Events')).toEqual(['Demo']);
  expect(marked('Needs attention')).toEqual(['Critical outage']);
  expect(marked('Recently changed')).toEqual(['Critical outage']);

  await user.click(screen.getByRole('button', { name: 'Mark all as seen' }));
  await waitFor(() => expect(screen.queryByText('New')).toBeNull());
  expect(screen.queryByRole('button', { name: 'Mark all as seen' })).toBeNull();
  expect(marks.sent).toEqual([{ path: '/api/seen', body: { asOf: marks.unseen.asOf } }]);
  expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1 }));
});
