import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { Issue, IssueUpdate } from '../api';
import { IssuePage } from '../pages/IssuePage';
import { signedInClient, unseenApi } from '../testing';

const original: Issue = {
  id: 1, title: 'Broken', date: '2026-07-18', status: 'open', body: 'Steps',
  createdAt: '2026-07-18T14:30:00Z', updatedAt: '2026-07-18T14:30:00.000001Z',
};
const changed: Issue = { ...original, body: 'Better steps', assignee: 'Dev', updatedAt: '2026-07-18T14:30:00.000002Z' };

/** What the server holds, and the updates it was sent. */
let stored: Issue;
let sent: IssueUpdate[];
let marks: ReturnType<typeof unseenApi>;

beforeEach(() => {
  stored = original;
  sent = [];
  marks = unseenApi();
  vi.stubGlobal('scrollTo', () => {});
  Element.prototype.scrollIntoView = () => {};
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
  vi.stubGlobal('fetch', async (path: string, init: RequestInit) => {
    const marked = marks.answer(path, init);
    if (marked) return marked;
    if (path === '/api/issues') return Response.json([stored]);
    if (init.method !== 'PUT') return Response.json(stored);
    const update: IssueUpdate = JSON.parse(init.body as string);
    sent.push(update);
    if (update.updatedAt !== stored.updatedAt) return Response.json({ detail: 'changed' }, { status: 409 });
    stored = { ...original, ...update, updatedAt: '2026-07-18T14:30:00.000003Z' };
    return Response.json(stored);
  });
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

function setup() {
  const queryClient = signedInClient();
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={createMemoryRouter([{ path: '/issues/:id', element: <IssuePage /> }], { initialEntries: ['/issues/1'] })} />
    </QueryClientProvider>,
  );
  return { user: userEvent.setup(), refresh: () => act(() => queryClient.invalidateQueries()) };
}

test('an edit is refused, and kept, when the issue changed while the form was open', async () => {
  const { user, refresh } = setup();
  await user.click(await screen.findByRole('button', { name: 'Edit' }));
  const title = screen.getByLabelText<HTMLInputElement>(/Title/);
  await user.clear(title);
  await user.type(title, 'My title');

  stored = changed;
  await refresh();
  await user.click(screen.getByRole('button', { name: 'Save Changes' }));

  const link = await screen.findByRole('link', { name: 'latest version' });
  expect(link.getAttribute('href')).toBe('/issues/1');
  expect(sent.map(update => update.updatedAt)).toEqual([original.updatedAt]);
  expect(title.value).toBe('My title');
  expect(stored).toBe(changed);
});

test('resolving after a conflict keeps the typed text and builds on the latest version', async () => {
  const { user } = setup();
  await user.click(await screen.findByRole('button', { name: 'Resolve' }));
  await user.type(screen.getByLabelText(/^Resolution what/), 'Restarted it.');

  stored = changed;
  const submit = screen.getByRole('button', { name: 'Mark as Resolved' });
  await user.click(submit);
  await screen.findByRole('link', { name: 'latest version' });
  expect(stored).toBe(changed);

  await user.click(submit);
  await screen.findByText('Restarted it.');
  expect(stored).toMatchObject({
    status: 'resolved', assignee: 'Dev', body: 'Better steps\n\n## Resolution\n\nRestarted it.',
  });
});

test('editing an issue without a reporter does not fill in your name', async () => {
  const { user } = setup();
  await user.click(await screen.findByRole('button', { name: 'Edit' }));
  expect(screen.getByLabelText<HTMLInputElement>('Reporter').value).toBe('');
  await user.click(screen.getByRole('button', { name: 'Save Changes' }));
  await screen.findByRole('button', { name: 'Edit' });
  expect(sent).toHaveLength(1);
  expect(sent[0].reporter).toBeUndefined();
});

test('each version is marked as seen once its details show, but not while the form covers them', async () => {
  const { user, refresh } = setup();
  const seen = () => marks.sent.map(({ body }) => (body as { updatedAt: string }).updatedAt);
  await user.click(await screen.findByRole('button', { name: 'Edit' }));
  expect(seen()).toEqual([original.updatedAt]);

  stored = changed;
  await refresh();
  expect(seen()).toEqual([original.updatedAt]);
  await user.click(screen.getByRole('button', { name: 'Cancel' }));
  await screen.findByText('Better steps');
  await waitFor(() => expect(seen()).toEqual([original.updatedAt, changed.updatedAt]));

  stored = { ...changed, updatedAt: '2026-07-18T14:30:00.000009Z' };
  await refresh();
  await waitFor(() => expect(seen()).toEqual([original.updatedAt, changed.updatedAt, stored.updatedAt]));
});
