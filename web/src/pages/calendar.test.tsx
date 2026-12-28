import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, expect, test, vi } from 'vitest';
import type { Event } from '../api';
import { CalendarPage } from './CalendarPage';
import { EventPage } from './EventPage';
import { NewEventPage } from './NewEventPage';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const event = (id: number, title: string, date: string): Event => ({
  id, title, date, startTime: '09:00', endTime: '10:00',
  createdAt: '2026-07-01T09:00:00-05:00', updatedAt: '2026-07-01T09:00:00-05:00',
});

/** Opens the app at a path, with an API that holds these events. */
function open(path: string, events: Event[]) {
  vi.stubGlobal('fetch', async (input: string, init?: RequestInit) => {
    const url = new URL(input, 'http://localhost');
    if (init?.method === 'DELETE') return new Response(null, { status: 204 });
    const id = url.pathname.match(/^\/api\/events\/(\d+)$/)?.[1];
    if (id) return Response.json(events.find(e => e.id === Number(id)));
    const from = url.searchParams.get('from')!;
    const to = url.searchParams.get('to')!;
    return Response.json(events.filter(e => e.date >= from && e.date <= to));
  });
  // jsdom doesn't implement modal dialogs.
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };

  const router = createMemoryRouter(
    [
      { path: '/calendar', element: <CalendarPage /> },
      { path: '/events/new', element: <NewEventPage /> },
      { path: '/events/:id', element: <EventPage /> },
    ],
    { initialEntries: [path] },
  );
  render(
    <QueryClientProvider client={new QueryClient()}>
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
