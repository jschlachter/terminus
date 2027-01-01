import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, expect, test, vi } from 'vitest';
import type { Issue } from '../api';
import { IssueListPage } from '../pages/IssueListPage';
import { IssuePage } from '../pages/IssuePage';
import { unseenApi } from '../testing';
import { Layout } from './Layout';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const issue = (id: number, title: string, fields: Partial<Issue> = {}): Issue => ({
  id, title, date: '2026-07-01', status: 'open',
  createdAt: '2026-07-01T09:00:00-05:00', updatedAt: '2026-07-01T09:00:00-05:00',
  ...fields,
});

/** Opens the app at a path, with an API that holds these issues and can refuse changes. */
function setup(path: string, ...issues: Issue[]) {
  const api = { issues, failing: false };
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const marked = unseenApi().answer(url, init);
    if (marked) return marked;
    const id = Number(url.match(/^\/api\/issues\/(\d+)$/)?.[1]);
    if (init?.method === 'PATCH' || init?.method === 'PUT') {
      if (api.failing) return Response.json({ detail: 'Down' }, { status: 500 });
      const change = JSON.parse(init.body as string);
      // Like the real API, leave out fields that were cleared.
      const changed = (i: Issue) => JSON.parse(JSON.stringify({ ...i, ...change }, (_, value) => (value === '' ? undefined : value)));
      api.issues = api.issues.map(i => (i.id === id ? changed(i) : i));
    }
    return Response.json(id ? api.issues.find(i => i.id === id) : api.issues);
  });
  // jsdom doesn't implement scrolling or modal dialogs.
  vi.stubGlobal('scrollTo', () => {});
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };

  const router = createMemoryRouter(
    [{
      element: <Layout />,
      children: [
        { path: '/issues', element: <IssueListPage /> },
        { path: '/issues/:id', element: <IssuePage /> },
      ],
    }],
    { initialEntries: [path] },
  );
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { user: userEvent.setup(), api, refresh: () => act(() => queryClient.invalidateQueries()) };
}

test('a status can be chosen with the keyboard', async () => {
  const { user, api } = setup('/issues/1', issue(1, 'Login fails'));
  const button = await screen.findByRole('button', { name: 'Status: Open' });
  button.focus();
  await user.keyboard('{Enter}{ArrowDown}{Escape}');
  expect(screen.queryByRole('menu')).toBeNull();
  expect(document.activeElement).toBe(button);
  expect(api.issues[0].status).toBe('open');

  await user.keyboard('{Enter}{ArrowDown}{Enter}');
  await screen.findByRole('button', { name: 'Status: In Progress' });
  expect(document.activeElement).toBe(button);
  expect(api.issues[0].status).toBe('in-progress');
});

test('choosing Resolved asks for the outcome instead of saving', async () => {
  const { user, api } = setup('/issues/1', issue(1, 'Login fails'));
  await user.click(await screen.findByRole('button', { name: 'Status: Open' }));
  await user.click(screen.getByRole('menuitemradio', { name: 'Resolved' }));
  await screen.findByRole('heading', { name: 'Resolve issue' });
  expect(api.issues[0].status).toBe('open');
});

test('a failed save keeps the old status and says so', async () => {
  const { user, api } = setup('/issues/1', issue(1, 'Login fails'));
  api.failing = true;
  await user.click(await screen.findByRole('button', { name: 'Status: Open' }));
  await user.click(screen.getByRole('menuitemradio', { name: 'Closed' }));
  expect((await screen.findByRole('alert')).textContent).toContain('Status not saved');
  screen.getByRole('button', { name: 'Status: Open' });
});

test('reopening an issue hides its resolution', async () => {
  const { user } = setup('/issues/1', issue(1, 'Login fails', { status: 'resolved', resolvedBy: 'Jordan' }));
  await screen.findByRole('heading', { name: 'Resolution' });
  await user.click(screen.getByRole('button', { name: 'Status: Resolved' }));
  await user.click(screen.getByRole('menuitemradio', { name: 'Open' }));
  await waitFor(() => expect(screen.queryByRole('heading', { name: 'Resolution' })).toBeNull());
});

test('resolving a reopened issue again keeps its earlier resolution', async () => {
  const resolution = { resolvedDate: '2026-07-10', resolvedBy: 'Jordan', resolutionType: 'workaround' } as const;
  const { user, api } = setup('/issues/1', issue(1, 'Login fails', { assignee: 'Dev Team', ...resolution }));
  await user.click(await screen.findByRole('button', { name: 'Status: Open' }));
  await user.click(screen.getByRole('menuitemradio', { name: 'Resolved' }));
  await user.click(screen.getByRole('button', { name: 'Mark as Resolved' }));
  await screen.findByRole('button', { name: 'Status: Resolved' });
  expect(api.issues[0]).toMatchObject(resolution);
});

test('closing an issue in the default list removes its row, links to it and moves focus on', async () => {
  const { user } = setup('/issues', issue(1, 'Login fails'), issue(2, 'Printer jam'));
  await user.click(await screen.findByRole('button', { name: 'Status of Login fails: Open' }));
  await user.click(screen.getByRole('menuitemradio', { name: 'Closed' }));

  const link = await screen.findByRole('link', { name: 'Login fails' });
  await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(1));
  expect(link.closest('[role=status]')?.textContent).toBe('Moved to Closed: Login fails');
  expect(link.getAttribute('href')).toBe('/issues/1');
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Status of Printer jam: Open' }));
});

test('resolving an issue in the default list moves focus to the next row', async () => {
  const { user } = setup('/issues', issue(1, 'Login fails'), issue(2, 'Printer jam'));
  await user.click(await screen.findByRole('button', { name: 'Status of Login fails: Open' }));
  await user.click(screen.getByRole('menuitemradio', { name: 'Resolved' }));
  await user.click(screen.getByRole('button', { name: 'Mark as Resolved' }));
  await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(1));
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Status of Printer jam: Open' }));
});

test('a resolution being typed in the list survives the issue leaving the view', async () => {
  const { user, api, refresh } = setup('/issues', issue(1, 'Login fails'), issue(2, 'Printer jam'));
  await user.click(await screen.findByRole('button', { name: 'Status of Login fails: Open' }));
  await user.click(screen.getByRole('menuitemradio', { name: 'Resolved' }));
  const resolution = screen.getByLabelText<HTMLTextAreaElement>(/^Resolution what/);
  await user.type(resolution, 'Restarted it.');

  api.issues = api.issues.map(i => (i.id === 1 ? { ...i, status: 'closed' } : i));
  await refresh();
  await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(1));
  expect(resolution.isConnected).toBe(true);
  expect(resolution.value).toBe('Restarted it.');
});

test('priority can be set and cleared', async () => {
  const { user, api } = setup('/issues/1', issue(1, 'Login fails'));
  await user.click(await screen.findByRole('button', { name: 'Priority: None' }));
  await user.click(screen.getByRole('menuitemradio', { name: 'High' }));
  await user.click(await screen.findByRole('button', { name: 'Priority: High' }));
  await user.click(screen.getByRole('menuitemradio', { name: 'None' }));
  await screen.findByRole('button', { name: 'Priority: None' });
  expect(api.issues[0].priority).toBeUndefined();
});

test('the assignee can be set, cancelled and cleared', async () => {
  const { user, api } = setup('/issues/1', issue(1, 'Login fails'));
  await user.click(await screen.findByRole('button', { name: 'Assignee: Unassigned' }));
  await user.keyboard('Dev Team{Enter}');
  const assigned = await screen.findByRole('button', { name: 'Assignee: Dev Team' });
  expect(document.activeElement).toBe(assigned);

  await user.keyboard('{Enter}Someone else{Escape}');
  await user.click(screen.getByRole('button', { name: 'Assignee: Dev Team' }));
  expect(api.issues[0].assignee).toBe('Dev Team');

  await user.keyboard('{Backspace}{Enter}'); // The name starts out selected.
  await screen.findByRole('button', { name: 'Assignee: Unassigned' });
  expect(api.issues[0].assignee).toBeUndefined();
});

test('an assignee that fails to save stays as typed', async () => {
  const { user, api } = setup('/issues/1', issue(1, 'Login fails'));
  api.failing = true;
  await user.click(await screen.findByRole('button', { name: 'Assignee: Unassigned' }));
  await user.keyboard('Dev Team{Enter}');
  await screen.findByRole('alert');
  expect(screen.getByRole<HTMLInputElement>('combobox', { name: 'Assignee' }).value).toBe('Dev Team');
});
