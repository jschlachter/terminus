import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { createQueryClient, type User } from '../api';
import { routes } from '../routes';
import { sam, unseenApi } from '../testing';

/** The signed-in account on the server, and whether saving to it fails. */
let account: User;
let down: boolean;

beforeEach(() => {
  account = sam;
  down = false;
  vi.stubGlobal('fetch', async (path: string, { method, body }: RequestInit) => {
    if (path !== '/api/me') return unseenApi().answer(path) ?? Response.json([]);
    if (method === 'PATCH') {
      if (down) return Response.json({ detail: 'The server is down' }, { status: 500 });
      account = { ...account, ...JSON.parse(body as string) };
    }
    return Response.json(account);
  });
  // jsdom doesn't implement scrolling or modal dialogs.
  vi.stubGlobal('scrollTo', () => {});
  Element.prototype.scrollIntoView = () => {};
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** Opens the whole app at a path. */
async function open(path = '/today') {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<QueryClientProvider client={createQueryClient()}><RouterProvider router={router} /></QueryClientProvider>);
  await screen.findByRole('navigation');
  const at = (expected: string) =>
    waitFor(() => expect(router.state.location.pathname + router.state.location.search).toBe(expected));
  return { user: userEvent.setup(), router, at };
}

const dialog = (name: string) => screen.queryByRole('dialog', { name });
const button = (name: string) => screen.getByRole('button', { name });
const searchBox = () => screen.findByRole<HTMLInputElement>('searchbox', { name: 'Search issues' });
const options = () => screen.queryAllByRole('option').map(option => option.textContent);
const selected = () => screen.getByRole('option', { selected: true }).textContent;

test('C opens the quick add dialog with its draft, and doesn’t type the letter', async () => {
  const { user } = await open();
  await user.keyboard('c');
  const title = () => within(dialog('New issue')!).getByLabelText<HTMLInputElement>(/Title/);
  await user.type(title(), 'Printer jam');
  await user.click(button('Cancel'));
  await user.keyboard('c');
  expect(title().value).toBe('Printer jam');
});

test('/ opens the account’s issue list with focus in an empty search box, and going back there leaves focus alone', async () => {
  account = { ...sam, issueView: 'mine' };
  const { user, router, at } = await open();
  await user.keyboard('/');
  await at('/issues?assignee=Sam+Lee');
  expect(document.activeElement).toBe(await searchBox());
  expect((await searchBox()).value).toBe('');

  await act(() => router.navigate('/calendar'));
  await act(() => router.navigate(-1));
  expect(document.activeElement).not.toBe(await searchBox());
});

test.each([
  ['t', '/today'],
  ['l', '/calendar'],
  ['i', '/issues?assignee=Sam+Lee'],
])('%s opens %s, and again there adds nothing to go back through', async (key, path) => {
  account = { ...sam, issueView: 'mine' };
  const { user, router, at } = await open('/profile');
  await user.keyboard(`{Shift>}${key.toUpperCase()}{/Shift}`);
  await at('/profile');
  await user.keyboard(key);
  await at(path);
  await user.keyboard(key);
  await act(() => router.navigate(-1));
  await at('/profile');
});

test('/ on the issue list keeps its filters', async () => {
  const { user, at } = await open('/issues?status=closed&q=printer');
  await user.keyboard('/');
  expect(document.activeElement).toBe(await searchBox());
  expect((await searchBox()).value).toBe('printer');
  await at('/issues?status=closed&q=printer');
});

test('in a field, the single keys are typed and the command menu still opens', async () => {
  const { user, at } = await open('/issues');
  await user.type(await searchBox(), 'c/?');
  expect((await searchBox()).value).toBe('c/?');
  expect(screen.queryByRole('dialog')).toBeNull();
  await at('/issues?q=c%2F%3F');
  await user.keyboard('{Control>}k{/Control}');
  expect(dialog('Command menu')).not.toBeNull();
});

test('shortcuts do nothing behind an open dialog', async () => {
  const { user, at } = await open();
  await user.keyboard('?');
  within(dialog('Keyboard shortcuts')!).getByRole('button', { name: 'Close' }).focus();
  await user.keyboard('c/{Control>}k{/Control}');
  expect(screen.getAllByRole('dialog')).toHaveLength(1);
  await at('/today');
});

test('the single keys do nothing while focus is in an open menu', async () => {
  const { user, at } = await open();
  await user.click(button('Open navigation menu'));
  screen.getByRole('menuitem', { name: 'Command menu' }).focus();
  await user.keyboard('c/?');
  expect(screen.queryByRole('dialog')).toBeNull();
  await at('/today');
});

test('browser shortcuts that share a letter are left alone', async () => {
  const { user } = await open();
  await user.keyboard('{Control>}c{/Control}{Meta>}c{/Meta}{Alt>}c{/Alt}{Meta>}k{/Meta}');
  expect(screen.queryByRole('dialog')).toBeNull();
});

test('on a Mac, the command menu opens with ⌘K and not Ctrl+K', async () => {
  vi.spyOn(navigator, 'platform', 'get').mockReturnValue('MacIntel');
  const { user } = await open();
  await user.keyboard('{Control>}k{/Control}');
  expect(screen.queryByRole('dialog')).toBeNull();
  await user.keyboard('{Meta>}k{/Meta}');
  expect(dialog('Command menu')).not.toBeNull();
});

test('turning the single keys off is saved and leaves the command menu, and the header menu turns them on again', async () => {
  const { user, at } = await open();
  const toggle = () => screen.getByRole('switch', { name: 'Single-key shortcuts' });
  await user.keyboard('?');
  await user.click(toggle());
  await waitFor(() => expect(account.singleKeyShortcuts).toBe(false));
  await user.click(button('Close'));
  await user.keyboard('c/?');
  expect(screen.queryByRole('dialog')).toBeNull();
  await at('/today');

  await user.keyboard('{Control>}k{/Control}');
  expect(options()).toContain('New issue'); // Without its key.
  await user.type(screen.getByRole('combobox', { name: 'Find a command' }), 'shortcuts{Enter}');
  await user.click(button('Close'));

  await user.click(button('Open navigation menu'));
  await user.click(screen.getByRole('menuitem', { name: 'Keyboard shortcuts' }));
  await user.click(toggle());
  await waitFor(() => expect(account.singleKeyShortcuts).toBe(true));
  await user.click(button('Close'));
  await user.keyboard('?');
  expect(dialog('Keyboard shortcuts')).not.toBeNull();
});

test('a failure to save the switch is shown in the dialog, and the keys stay on', async () => {
  down = true;
  const { user } = await open();
  await user.keyboard('?');
  await user.click(screen.getByRole('switch'));
  expect((await screen.findByRole('alert')).textContent).toMatch('The server is down');
  expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe('true');
});

test('the command menu narrows to names with every word, and Enter opens the page', async () => {
  const { user, at } = await open();
  await user.keyboard('{Control>}k{/Control}');
  const field = screen.getByRole('combobox', { name: 'Find a command' });
  await user.type(field, 'zebra');
  expect(options()).toEqual([]);
  screen.getByText('No commands match.');
  await user.keyboard('{Enter}');
  expect(dialog('Command menu')).not.toBeNull();

  await user.clear(field);
  await user.type(field, 'PREF prof');
  expect(options()).toEqual(['Profile and preferences']);
  await user.keyboard('{Enter}');
  await at('/profile');
  expect(screen.queryByRole('dialog')).toBeNull();
});

test('the arrow keys move through the commands and wrap, and typing selects the first match', async () => {
  const { user } = await open();
  await user.keyboard('{Control>}k{/Control}');
  const field = screen.getByRole('combobox', { name: 'Find a command' });
  await user.type(field, '{ArrowUp}');
  expect(selected()).toBe('Sign out');
  expect(field.getAttribute('aria-activedescendant')).toBe(screen.getByRole('option', { selected: true }).id);
  await user.keyboard('{ArrowDown}{ArrowDown}');
  expect(selected()).toBe('New event');
  await user.keyboard('issues');
  expect(selected()).toMatch('Search issues');
});

test('the command menu runs actions: a new issue, by click, and a search', async () => {
  const { user, at } = await open();
  await user.click(button('Open navigation menu'));
  await user.click(screen.getByRole('menuitem', { name: 'Command menu' }));
  await user.click(screen.getByRole('option', { name: /New issue/ }));
  expect(dialog('Command menu')).toBeNull();
  expect(dialog('New issue')).not.toBeNull();
  await user.click(button('Cancel'));

  await user.keyboard('{Control>}k{/Control}');
  await user.type(screen.getByRole('combobox', { name: 'Find a command' }), 'search{Enter}');
  await at('/issues');
  expect(document.activeElement).toBe(await searchBox());
});

test('choosing a page from the command menu asks first when a form has unsaved changes', async () => {
  const { user, at } = await open('/issues/new');
  const title = await screen.findByLabelText<HTMLInputElement>(/Title/);
  await user.type(title, 'Half-written');
  await user.keyboard('{Control>}k{/Control}');
  await user.type(screen.getByRole('combobox', { name: 'Find a command' }), 'calendar{Enter}');
  await user.click(button('Keep editing'));
  expect(title.value).toBe('Half-written');
  await at('/issues/new');
});
