import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { type Event, type EventUpdate, meQuery } from '../api';
import { sam, signedInClient } from '../testing';
import { EventForm } from './EventForm';

const event: Event = {
  id: 1, title: 'Demo', date: '2026-07-15', startTime: '21:00', endDate: '2026-07-15', endTime: '23:00', timeZone: 'America/Chicago',
  createdAt: '2026-07-01T14:30:00Z', updatedAt: '2026-07-01T14:30:00Z',
};

/** The bodies of the saves. */
let sent: EventUpdate[];

beforeEach(() => {
  sent = [];
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime('2026-07-15T14:30:00-05:00');
  vi.stubGlobal('fetch', async (_path: string, init: RequestInit) => {
    sent.push(JSON.parse(init.body as string));
    return Response.json(event);
  });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function open(editing?: Event, me = sam) {
  const queryClient = signedInClient(me);
  const form = <EventForm event={editing} onSaved={() => {}} onCancel={() => {}} />;
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={createMemoryRouter([{ path: '/', element: form }])} />
    </QueryClientProvider>,
  );
  const changeZone = (timeZone: string) => act(() => queryClient.setQueryData(meQuery.queryKey, { ...me, timeZone }));
  return { user: userEvent.setup(), changeZone };
}

const field = (label: RegExp) => screen.getByLabelText<HTMLInputElement>(label);
const set = (label: RegExp, value: string) => fireEvent.change(field(label), { target: { value } });

test('the end date follows the date until it is set apart', () => {
  open();
  set(/^Date/, '2026-07-20');
  expect(field(/End date/).value).toBe('2026-07-20');
  set(/End date/, '2026-07-21');
  set(/^Date/, '2026-07-21');
  set(/^Date/, '2026-07-22');
  expect(field(/End date/).value).toBe('2026-07-21');
});

test('a new event starts on the account’s day, and is sent in the zone that the form opened with', async () => {
  const { user, changeZone } = open(undefined, { ...sam, timeZone: 'Asia/Kolkata' });
  expect(field(/^Date/).value).toBe('2026-07-16');
  await changeZone('America/Chicago');
  screen.getByText('Times are in the Asia/Kolkata time zone.');
  set(/Title/, 'Demo');
  set(/Start time/, '10:00');
  set(/End time/, '11:00');
  await user.click(screen.getByRole('button', { name: 'Create Event' }));
  await waitFor(() => expect(sent).toEqual([
    { title: 'Demo', date: '2026-07-16', startTime: '10:00', endDate: '2026-07-16', endTime: '11:00', timeZone: 'Asia/Kolkata' },
  ]));
});

test('an edit keeps the event’s zone when the account’s changes', async () => {
  const { user, changeZone } = open({ ...event, endDate: '2026-07-16', endTime: '01:00' });
  await changeZone('Asia/Kolkata');
  await user.click(screen.getByRole('button', { name: 'Save Changes' }));
  await waitFor(() => expect(sent).toHaveLength(1));
  expect(sent[0]).toMatchObject({ date: '2026-07-15', startTime: '21:00', endDate: '2026-07-16', endTime: '01:00', timeZone: 'America/Chicago' });
});
