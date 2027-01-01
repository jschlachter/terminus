import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, expect, test, vi } from 'vitest';
import type { Event, Issue, Unseen } from '../api';
import { isOn, weekOf } from '../dates';
import { sam, signedInClient, unseenApi } from '../testing';
import { CalendarPage } from './CalendarPage';
import { EventPage } from './EventPage';
import { IssuePage } from './IssuePage';
import { NewEventPage } from './NewEventPage';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const event = (id: number, title: string, date: string): Event => ({
  id, title, date, startTime: '09:00', endDate: date, endTime: '10:00', timeZone: 'America/Chicago',
  createdAt: '2026-07-01T09:00:00-05:00', updatedAt: '2026-07-01T09:00:00-05:00',
});

const issue = (id: number, dueDate: string): Issue => ({
  id, title: `Issue ${id}`, date: '2026-07-01', status: 'open', dueDate,
  createdAt: '2026-07-01T09:00:00-05:00', updatedAt: '2026-07-01T09:00:00-05:00',
});

/** Opens the app at a path, with an API that holds these events and issues. */
function open(path: string, events: Event[], issues: Issue[] = [], me = sam, unseen: Partial<Unseen> = {}) {
  const marks = unseenApi(unseen);
  vi.stubGlobal('fetch', async (input: string, init?: RequestInit) => {
    const url = new URL(input, 'http://localhost');
    const marked = marks.answer(url.pathname, init);
    if (marked) return marked;
    if (init?.method === 'DELETE') return new Response(null, { status: 204 });
    if (url.pathname === '/api/issues') return Response.json(issues);
    const issueId = url.pathname.match(/^\/api\/issues\/(\d+)$/)?.[1];
    if (issueId) return Response.json(issues.find(i => i.id === Number(issueId)));
    const id = url.pathname.match(/^\/api\/events\/(\d+)$/)?.[1];
    if (id) return Response.json(events.find(e => e.id === Number(id)));
    const from = url.searchParams.get('from')!;
    return Response.json(events.filter(e => weekOf(from).some(day => isOn(e, day))));
  });
  // jsdom doesn't implement modal dialogs.
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
  // Nor scrolling.
  Element.prototype.scrollIntoView = () => {};

  const router = createMemoryRouter(
    [
      { path: '/calendar', element: <CalendarPage /> },
      { path: '/events/new', element: <NewEventPage /> },
      { path: '/events/:id', element: <EventPage /> },
      { path: '/issues/:id', element: <IssuePage /> },
    ],
    { initialEntries: [path] },
  );
  render(
    <QueryClientProvider client={signedInClient(me)}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return userEvent.setup();
}

const heading = (name: string) => screen.findByRole('heading', { level: 1, name });

test('a weekend day is shown only when it has events', async () => {
  open('/calendar?date=2026-07-15', [event(1, 'Standup', '2026-07-13'), event(2, 'Release', '2026-07-18')]);
  await screen.findByText('Release');
  expect(screen.getByText('Saturday, Jul 18')).toBeTruthy();
  expect(screen.queryByText('Sunday, Jul 19')).toBeNull();
  await heading('July 13 – July 18, 2026');
});

test('a week without weekend events shows Monday to Friday', async () => {
  open('/calendar?date=2026-07-15', [event(1, 'Standup', '2026-07-13'), event(2, 'Next week', '2026-07-20')]);
  await screen.findByText('Standup');
  expect(screen.getByText('Friday, Jul 17')).toBeTruthy();
  expect(screen.queryByText('Saturday, Jul 18')).toBeNull();
  expect(screen.queryByText('Next week')).toBeNull();
  await heading('July 13 – July 17, 2026');
});

test.each([
  ['America/Chicago', 'Wednesday, Jul 15'],
  ['Asia/Kolkata', 'Thursday, Jul 16'],
])('in %s, %s is today', async (timeZone, day) => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime('2026-07-15T14:30:00-05:00');
  open('/calendar', [], [], { ...sam, timeZone });
  expect((await screen.findByText('Today', { selector: 'span' })).previousSibling?.textContent).toBe(day);
});

const overnight = (title: string, date: string, endDate: string, endTime: string): Event =>
  ({ ...event(1, title, date), startTime: '22:00', endDate, endTime });

test('an event that ends the next day is listed on both days, and counted once', async () => {
  open('/calendar?date=2026-07-15', [overnight('Release', '2026-07-15', '2026-07-16', '02:00')]);
  const rows = (await screen.findAllByRole('link', { name: 'Release' })).map(link => link.closest('li')!.textContent);
  expect(rows).toEqual([
    expect.stringMatching(/^22:0002:00 \+1 day/),
    expect.stringMatching(/^Until02:00Release.*Continued from Wednesday, 22:00/),
  ]);
  expect(rows[1]).not.toContain('+1 day');
  screen.getByText('1 event scheduled');
  screen.getByText('Updated just now');
});

test('an event that ends at midnight is not on the next day', async () => {
  open('/calendar?date=2026-07-15', [overnight('Release', '2026-07-15', '2026-07-16', '00:00')]);
  expect(await screen.findAllByRole('link', { name: 'Release' })).toHaveLength(1);
});

test('an event from Sunday night is in the next week too, and leads back to it', async () => {
  const user = open('/calendar?date=2026-07-15', [overnight('Release', '2026-07-12', '2026-07-13', '02:00')]);
  await user.click(await screen.findByRole('link', { name: 'Release' }));
  await user.click(await screen.findByRole('link', { name: 'Back to calendar' }));
  await heading('July 13 – July 17, 2026');
});

test('going back from an event returns to its week', async () => {
  const user = open('/events/1', [event(1, 'Standup', '2026-07-13')]);
  await user.click(await screen.findByRole('link', { name: 'Back to calendar' }));
  await heading('July 13 – July 17, 2026');
});

test('deleting an event returns to its week', async () => {
  const user = open('/events/1', [event(1, 'Standup', '2026-07-13')]);
  await user.click(await screen.findByRole('button', { name: 'Delete' }));
  await waitFor(() => expect(screen.getAllByRole('button', { name: 'Delete' })).toHaveLength(2));
  await user.click(screen.getAllByRole('button', { name: 'Delete' })[1]);
  await heading('July 13 – July 17, 2026');
});

test.each(['link', 'button'] as const)('leaving a new event by the back %s returns to the week it was opened from', async role => {
  const user = open('/calendar?date=2026-07-15', []);
  await user.click(await screen.findByRole('link', { name: 'New event' }));
  await user.click(await screen.findByRole(role, { name: role === 'link' ? 'Back to calendar' : 'Cancel' }));
  await heading('July 13 – July 17, 2026');
});

test('issues due in the week are listed below it, and lead back to it', async () => {
  const user = open('/calendar?date=2026-07-15', [], [issue(1, '2026-07-14'), issue(2, '2026-07-19'), issue(3, '2026-07-20')]);
  const link = await screen.findByRole('link', { name: 'Issue 1' });
  // Sunday's issue counts toward this week, though the calendar has no row for that day.
  screen.getByRole('region', { name: 'Due July 13 – July 19, 2026' });
  screen.getByRole('link', { name: 'Issue 2' });
  expect(screen.queryByRole('link', { name: 'Issue 3' })).toBeNull();

  await user.click(link);
  await user.click(await screen.findByRole('link', { name: 'Back to calendar' }));
  await heading('July 13 – July 17, 2026');
});

test('a day\u2019s due count goes to its issues, even past the first 8', async () => {
  const issues = [...Array.from({ length: 8 }, (_, i) => issue(i + 1, '2026-07-13')), issue(9, '2026-07-16')];
  const user = open('/calendar?date=2026-07-15', [], issues);
  await screen.findByRole('button', { name: 'Show all 9' });
  expect(screen.queryByRole('link', { name: 'Issue 9' })).toBeNull();

  await user.click(await screen.findByRole('button', { name: '1 issue due Thursday, Jul 16' }));
  expect(document.activeElement).toBe(screen.getByRole('link', { name: 'Issue 9' }));
  expect(screen.queryByRole('button', { name: 'Show all 9' })).toBeNull();
});

test('the tab is titled after the week, then the event', async () => {
  // As in index.html. The page's own title has to win over it.
  document.head.innerHTML = '<title>Terminus</title>';
  const user = open('/calendar?date=2026-07-15', [event(1, 'Standup', '2026-07-13')]);
  await waitFor(() => expect(document.title).toBe('Calendar: July 13 – July 17, 2026 · Terminus'));
  await user.click(await screen.findByRole('link', { name: 'Standup' }));
  await waitFor(() => expect(document.title).toBe('Standup · Terminus'));
});

test('unseen events and due issues are marked, and opening the event clears its mark', async () => {
  const events = [event(1, 'Standup', '2026-07-13'), event(2, 'Demo', '2026-07-14')];
  const user = open('/calendar?date=2026-07-15', events, [issue(1, '2026-07-14'), issue(2, '2026-07-14')], sam, { events: [2], issues: [1] });
  const marked = () => screen.getAllByText('New').map(badge => within(badge.closest('li')!).getByRole('link').textContent);
  await waitFor(() => expect(marked()).toEqual(['Demo', 'Issue 1']));
  screen.getByRole('button', { name: 'Mark all as seen' });

  await user.click(screen.getByRole('link', { name: 'Demo' }));
  await user.click(await screen.findByRole('link', { name: 'Back to calendar' }));
  await heading('July 13 – July 17, 2026');
  await waitFor(() => expect(marked()).toEqual(['Issue 1']));
});
