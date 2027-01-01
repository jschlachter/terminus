import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, expect, test, vi } from 'vitest';
import type { Event } from '../api';
import { EventPage } from '../pages/EventPage';
import { signedInClient, unseenApi } from '../testing';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test('an edit is refused, and kept, when the event changed while the form was open', async () => {
  const original: Event = {
    id: 1, title: 'Demo', date: '2026-07-16', startTime: '10:00', endDate: '2026-07-16', endTime: '11:00', timeZone: 'America/Chicago',
    createdAt: '2026-07-01T14:30:00Z', updatedAt: '2026-07-01T14:30:00.000001Z',
  };
  const changed: Event = { ...original, location: 'Zoom', updatedAt: '2026-07-01T14:30:00.000002Z' };
  let stored = original;
  const marks = unseenApi();
  vi.stubGlobal('scrollTo', () => {});
  Element.prototype.scrollIntoView = () => {};
  vi.stubGlobal('fetch', async (path: string, init: RequestInit) => {
    const marked = marks.answer(path, init);
    if (marked) return marked;
    if (init.method !== 'PUT') return Response.json(stored);
    const update = JSON.parse(init.body as string);
    if (update.updatedAt !== stored.updatedAt) return Response.json({ detail: 'changed' }, { status: 409 });
    stored = { ...original, ...update };
    return Response.json(stored);
  });

  const queryClient = signedInClient();
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={createMemoryRouter([{ path: '/events/:id', element: <EventPage /> }], { initialEntries: ['/events/1'] })} />
    </QueryClientProvider>,
  );
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: 'Edit' }));
  const title = screen.getByLabelText<HTMLInputElement>(/Title/);
  await user.clear(title);
  await user.type(title, 'My title');

  // The background refresh must not make the stale edit look current.
  stored = changed;
  await act(() => queryClient.invalidateQueries());
  await user.click(screen.getByRole('button', { name: 'Save Changes' }));

  const link = await screen.findByRole('link', { name: 'latest version' });
  expect(link.getAttribute('href')).toBe('/events/1');
  expect(title.value).toBe('My title');
  expect(stored).toBe(changed);
});
