import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { Event, Issue } from '../api';
import { EventPage } from '../pages/EventPage';
import { IssuePage } from '../pages/IssuePage';
import { NewEventPage } from '../pages/NewEventPage';
import { NewIssuePage } from '../pages/NewIssuePage';
import { sam, unseenApi } from '../testing';
import { Layout } from './Layout';

const stamps = { createdAt: '2026-07-18T14:30:00Z', updatedAt: '2026-07-18T14:30:00.000001Z' };
const issue: Issue = { id: 1, title: 'Broken', date: '2026-07-18', status: 'open', tags: ['printer', 'lobby'], ...stamps };
const event: Event = { id: 1, title: 'Demo', date: '2026-07-16', startTime: '10:00', endDate: '2026-07-16', endTime: '11:00', timeZone: 'America/Chicago', ...stamps };

/** The status that saving answers with. */
let saveStatus: number;

beforeEach(() => {
  saveStatus = 200;
  // jsdom doesn't implement scrolling or modal dialogs.
  vi.stubGlobal('scrollTo', () => {});
  Element.prototype.scrollIntoView = () => {};
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
  vi.stubGlobal('fetch', async (path: string, init: RequestInit) => {
    const { method, body } = init;
    if (path === '/api/me') return Response.json(sam);
    const marked = unseenApi().answer(path, init);
    if (marked) return marked;
    const item = path.startsWith('/api/issues') ? issue : event;
    if (method === 'DELETE') return new Response(null, { status: 204 });
    if (method === 'GET') return Response.json(path.endsWith('/1') ? item : []);
    if (saveStatus !== 200) return Response.json({ detail: 'Not saved' }, { status: saveStatus });
    return Response.json({ ...item, ...JSON.parse(body as string) });
  });
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

/** Opens a form, having come from the home page. */
async function setup(path: string) {
  const router = createMemoryRouter(
    [{
      element: <Layout />,
      children: [
        { path: '/today', element: <p>Home</p> },
        { path: '/calendar', element: <p>Calendar page</p> },
        { path: '/issues', element: <p>Issue list</p> },
        { path: '/events/new', element: <NewEventPage /> },
        { path: '/events/:id', element: <EventPage /> },
        { path: '/issues/new', element: <NewIssuePage /> },
        { path: '/issues/:id', element: <IssuePage /> },
      ],
    }],
    { initialEntries: ['/today', path] },
  );
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  await screen.findByRole('navigation');
  const user = userEvent.setup();
  if (path.endsWith('/1')) await user.click(await screen.findByRole('button', { name: 'Edit' }));
  return { user, router };
}

const title = () => screen.getByLabelText<HTMLInputElement>(/Title/);
const warning = () => screen.queryByRole('dialog', { name: 'Leave without saving?' });
const button = (name: string) => screen.getByRole('button', { name });
const tab = (name: string) => screen.getByRole('link', { name });
/** Whether the browser would ask before closing the tab. */
const tabIsGuarded = () => !window.dispatchEvent(new window.Event('beforeunload', { cancelable: true }));

test.each(['/issues/new', '/issues/1', '/events/new', '/events/1'])('%s warns, and staying keeps the text while leaving goes on', async path => {
  const { user, router } = await setup(path);
  expect(tabIsGuarded()).toBe(false);
  await user.type(title(), ' typed');
  const typed = title().value;
  expect(tabIsGuarded()).toBe(true);

  await user.click(tab('Today'));
  expect(warning()).not.toBeNull();
  await user.click(button('Keep editing'));
  expect(warning()).toBeNull();
  expect(router.state.location.pathname).toBe(path);
  expect(title().value).toBe(typed);

  await user.click(tab('Calendar'));
  await user.click(button('Leave without saving'));
  await screen.findByText('Calendar page');
  expect(warning()).toBeNull();
  expect(tabIsGuarded()).toBe(false);
});

test('going back warns, and leaving goes back', async () => {
  const { user, router } = await setup('/events/new');
  await user.type(title(), 'typed');
  await act(() => router.navigate(-1));
  expect(router.state.location.pathname).toBe('/events/new');
  await user.click(button('Leave without saving'));
  await screen.findByText('Home');
});

test.each(['/issues/new', '/issues/1', '/events/new', '/events/1'])('an untouched %s does not warn', async path => {
  const { user } = await setup(path);
  expect(tabIsGuarded()).toBe(false);
  await user.click(tab('Today'));
  await screen.findByText('Home');
});

test('more details warns over an edited form, and its prefilled form does not warn', async () => {
  const { user } = await setup('/issues/new');
  await user.type(title(), 'Long report');
  await user.click(button('New issue'));
  const quickAdd = within(screen.getByRole('dialog', { name: 'New issue' }));
  await user.type(quickAdd.getByLabelText(/Title/), 'Quick one');
  await user.click(quickAdd.getByRole('button', { name: 'More details' }));
  expect(warning()).not.toBeNull();
  expect(title().value).toBe('Long report');

  await user.click(button('Leave without saving'));
  await waitFor(() => expect(title().value).toBe('Quick one'));
  expect(tabIsGuarded()).toBe(false);
  await user.click(tab('Today'));
  await screen.findByText('Home');
});

test('a change to only the tags warns', async () => {
  const { user } = await setup('/issues/1');
  await user.click(button('Remove lobby'));
  expect(tabIsGuarded()).toBe(true);
  await user.click(tab('Today'));
  expect(warning()).not.toBeNull();
});

test.each([
  ['/issues/new', 'Submit Issue', '/issues/1'],
  ['/events/new', 'Create Event', '/calendar'],
])('saving %s does not warn', async (path, submit, next) => {
  const { user, router } = await setup(path);
  await user.type(title(), 'typed');
  if (path === '/events/new') {
    await user.type(screen.getByLabelText(/Start time/), '10:00');
    await user.type(screen.getByLabelText(/End time/), '11:00');
  }
  await user.click(button(submit));
  await waitFor(() => expect(router.state.location.pathname).toBe(next));
  expect(warning()).toBeNull();
  expect(tabIsGuarded()).toBe(false);
});

test.each([500, 409])('a save that fails with %d still warns', async status => {
  saveStatus = status;
  const { user } = await setup('/issues/1');
  await user.type(title(), ' typed');
  await user.click(button('Save Changes'));
  await screen.findByText(/^Not saved/);
  expect(tabIsGuarded()).toBe(true);
  await user.click(tab('Today'));
  expect(warning()).not.toBeNull();
});

test.each([
  ['/issues/new', 'Issue list'],
  ['/events/new', 'Calendar page'],
])('canceling %s does not warn', async (path, next) => {
  const { user } = await setup(path);
  await user.type(title(), 'typed');
  await user.click(button('Cancel'));
  await screen.findByText(next);
});

test.each([
  ['/issues/1', 'Issue list'],
  ['/events/1', 'Calendar page'],
])('deleting %s while editing does not warn', async (path, next) => {
  const { user } = await setup(path);
  await user.type(title(), ' typed');
  await user.click(button('Delete'));
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));
  await screen.findByText(next);
});
