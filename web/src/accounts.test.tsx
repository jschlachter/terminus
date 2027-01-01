import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { createQueryClient, type Event, type Issue, type User } from './api';
import { routes } from './routes';
import { sam, unseenApi } from './testing';
import { setTheme } from './theme';

const password = 'copper lantern drifts north';

const issue = (id: number, title: string, assignee?: string): Issue => ({
  id, title, assignee, date: '2026-07-01', status: 'open',
  createdAt: '2026-07-01T09:00:00-05:00', updatedAt: '2026-07-01T09:00:00-05:00',
});

/** An event at 09:00 in Chicago, as the API returns it in either zone. */
const standup = (timeZone: string): Event => ({
  id: 1, title: 'Standup', date: '2026-07-15', endDate: '2026-07-15', timeZone,
  ...(timeZone === 'Europe/Paris' ? { startTime: '16:00', endTime: '16:30' } : { startTime: '09:00', endTime: '09:30' }),
  createdAt: '2026-07-01T09:00:00-05:00', updatedAt: '2026-07-01T09:00:00-05:00',
});

/** The server: the one account it has, whether this browser is signed in to it, and what it was sent. */
let server: {
  account: User;
  signedIn: boolean;
  down: boolean;
  sent: { path: string; body: Record<string, unknown> }[];
};

const fail = (status: number, detail: string, field?: string) =>
  Response.json({ detail, errors: field && [{ location: `body.${field}`, message: detail }] }, { status });

function answer(path: string, method: string, body: Record<string, unknown>): Response {
  if (method !== 'GET' && server.down) return fail(500, 'The server is down');
  if (path === '/api/auth/register') {
    if (body.username === 'taken') return fail(422, 'This username is taken.', 'username');
    if (body.signupCode === 'wrong') return fail(422, 'This isn’t the code.', 'signupCode');
    const { firstName, lastName, username, email, theme, timeZone } = body as unknown as User;
    server.account = { ...sam, firstName, lastName, username, email, theme, timeZone };
    server.signedIn = true;
    return Response.json(server.account, { status: 201 });
  }
  if (path === '/api/auth/login') {
    if (body.password !== password) return fail(401, 'Wrong username, email address or password.');
    server.signedIn = true;
    return Response.json(server.account);
  }
  if (!server.signedIn) return fail(401, 'You’re signed out.');
  if (path === '/api/auth/logout') {
    server.signedIn = false;
    return new Response(null, { status: 204 });
  }
  if (path === '/api/me/password') {
    return body.currentPassword === password ? new Response(null, { status: 204 }) : fail(422, 'Not your password.', 'currentPassword');
  }
  if (path === '/api/me') {
    if (method === 'PATCH') server.account = { ...server.account, ...body };
    return Response.json(server.account);
  }
  if (path === '/api/issues' && method === 'GET') return Response.json([issue(1, 'Mine', 'Sam Lee'), issue(2, 'Other', 'Ana Ruiz')]);
  if (path === '/api/issues') return Response.json({ ...issue(3, ''), ...body }, { status: 201 });
  if (path === '/api/events') return Response.json([standup(server.account.timeZone)]);
  return unseenApi().answer(path) ?? Response.json([]);
}

beforeEach(() => {
  server = { account: sam, signedIn: true, down: false, sent: [] };
  vi.stubGlobal('fetch', async (input: string, init: RequestInit) => {
    const { pathname } = new URL(input, 'http://localhost');
    const body = init.body ? JSON.parse(init.body as string) : {};
    if (init.method !== 'GET') server.sent.push({ path: pathname, body });
    return answer(pathname, init.method!, body);
  });
  // jsdom doesn't implement scrolling or modal dialogs.
  vi.stubGlobal('scrollTo', () => {});
  Element.prototype.scrollIntoView = () => {};
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
});

afterEach(() => {
  cleanup();
  act(() => setTheme('system'));
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.doUnmock('./strength');
});

/** Opens the whole app at a path. */
function open(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const queryClient = createQueryClient();
  render(<QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider>);
  const at = (expected: string) =>
    waitFor(() => expect(router.state.location.pathname + router.state.location.search).toBe(expected));
  return { user: userEvent.setup(), router, queryClient, at };
}

type Typist = ReturnType<typeof userEvent.setup>;

const field = (label: RegExp) => screen.getByLabelText<HTMLInputElement>(label);
const button = (name: string) => screen.getByRole('button', { name });
const applied = () => document.documentElement.dataset.theme;

async function signIn(user: Typist, typed = password) {
  await user.type(await screen.findByLabelText(/Username or email/), 'sam');
  await user.type(field(/^Password/), typed);
  await user.click(button('Sign in'));
}

async function fillRegistration(user: Typist, { username = 'samlee', chosen = password } = {}) {
  await user.type(field(/First name/), 'Sam');
  await user.type(field(/Last name/), 'Lee');
  await user.type(field(/Username/), username);
  await user.type(field(/Email/), 'sam@example.com');
  await user.type(field(/^Password/), chosen);
  await user.type(field(/Confirm password/), chosen);
}

async function openMenu(user: Typist) {
  await user.click(await screen.findByRole('button', { name: 'Open navigation menu' }));
}

test('someone who isn’t signed in is sent to sign in, and then to the page they wanted', async () => {
  server.signedIn = false;
  const { user, at } = open('/issues?status=all');
  await at('/login?next=%2Fissues%3Fstatus%3Dall');
  await signIn(user, 'wrong');
  expect((await screen.findByRole('alert')).textContent).toBe('Wrong username, email address or password.');
  await user.clear(field(/Username or email/));
  await user.clear(field(/^Password/));
  await signIn(user);
  await at('/issues?status=all');
  await screen.findByText('Other');
});

test.each(['https://evil.example/', '//evil.example/', '/\\evil.example', '/.//evil.example', 'javascript:alert(1)'])(
  'signing in ignores a next page of %s',
  async next => {
    server.signedIn = false;
    const { user, at } = open(`/login?${new URLSearchParams({ next })}`);
    await signIn(user);
    await at('/today');
  },
);

test('registering shows errors beside their fields, and a password is sent exactly as typed', async () => {
  server.signedIn = false;
  const { user, at } = open('/register');
  const spaced = '  spaces at both ends  ';
  await fillRegistration(user, { username: 'taken', chosen: spaced });
  await user.click(button('Create account'));
  const error = await screen.findByText('This username is taken.');
  expect(field(/Username/).getAttribute('aria-describedby')).toBe(error.id);

  await user.clear(field(/Username/));
  await user.type(field(/Username/), 'samlee');
  await user.type(field(/Sign-up code/), 'wrong');
  await user.click(button('Create account'));
  const codeError = await screen.findByText('This isn’t the code.');
  expect(field(/Sign-up code/).getAttribute('aria-describedby')).toBe(codeError.id);

  await user.clear(field(/Sign-up code/));
  await user.click(button('Create account'));
  await at('/profile');
  expect(server.sent.at(-1)!.body).toEqual({
    firstName: 'Sam', lastName: 'Lee', username: 'samlee', email: 'sam@example.com', password: spaced, theme: 'system',
    timeZone: 'Asia/Tokyo', // The one that the tests run in.
  });
});

test('the meter rates a new password, explains how to improve it, and counts personal details against it', async () => {
  const { user } = open('/register');
  const meter = (text: string | RegExp) => screen.findByText(text, { selector: '[role=status]' }, { timeout: 5000 });
  const type = async (text: string) => {
    await user.clear(field(/^Password/));
    await user.type(field(/^Password/), text);
  };
  await type('elevenchars');
  await meter('Password too short');
  await type('Password1234!');
  await meter(/^Password strength: (Very weak|Weak)\. .*commonly used password/);
  await type(password);
  await meter('Password strength: Strong.');

  await type('xq7zarquonvv');
  await meter(/^Password strength: (Good|Strong)/);
  await user.type(field(/Username/), 'xq7zarquonvv');
  await meter(/^Password strength: Very weak.*personal/);
}, 20_000);

test('a weak password of 12 characters is accepted', async () => {
  server.signedIn = false;
  const { user, at } = open('/register');
  await fillRegistration(user, { chosen: 'password1234' });
  await screen.findByText(/^(Very weak|Weak)$/);
  await user.click(button('Create account'));
  await at('/profile');
  expect(server.sent.at(-1)!.body.password).toBe('password1234');
});

test('registering works without the meter when the strength library fails to load', async () => {
  vi.resetModules();
  const load = vi.fn(() => { throw new Error('not loaded'); });
  vi.doMock('./strength', load);
  server.signedIn = false;
  const { user, at } = open('/register');
  await fillRegistration(user);
  await waitFor(() => expect(load).toHaveBeenCalled());
  expect(screen.queryByText('Strong')).toBeNull();
  await user.click(button('Create account'));
  await at('/profile');
});

test('Show password reveals what was typed', async () => {
  const { user } = open('/register');
  await user.type(field(/^Password/), password);
  expect(field(/^Password/).type).toBe('password');
  await user.click(button('Show password'));
  expect(field(/^Password/).type).toBe('text');
});

test('signing out ends the session and forgets what was loaded', async () => {
  const { user, at, queryClient } = open('/issues');
  await screen.findByText('Other');
  await openMenu(user);
  await user.click(screen.getByRole('menuitem', { name: 'Sign out' }));
  await at('/login');
  expect(server.signedIn).toBe(false);
  expect(queryClient.getQueryCache().getAll()).toHaveLength(0);
});

test('signing out with unsaved changes warns while still signed in', async () => {
  const { user, at } = open('/issues/new');
  await user.type(await screen.findByLabelText(/Title/), 'Half-written');
  await openMenu(user);
  await user.click(screen.getByRole('menuitem', { name: 'Sign out' }));
  await user.click(button('Keep editing'));
  expect(server.signedIn).toBe(true);
  expect(field(/Title/).value).toBe('Half-written');
  await openMenu(user);
  await user.click(screen.getByRole('menuitem', { name: 'Sign out' }));
  await user.click(button('Leave without saving'));
  await at('/login');
  expect(server.signedIn).toBe(false);
});

test('when the session ends, a half-written issue stays and can be saved after signing in again', async () => {
  const { user, at, queryClient } = open('/issues/new');
  await user.type(await screen.findByLabelText(/Title/), 'Half-written');
  server.signedIn = false;
  await user.click(button('Submit Issue'));
  const link = await screen.findByRole('link', { name: 'Sign in again' });
  expect(link.getAttribute('target')).toBe('_blank');
  expect(field(/Title/).value).toBe('Half-written');

  // Signed in again in another tab. Coming back to this one refreshes its queries.
  server.signedIn = true;
  await act(() => queryClient.refetchQueries());
  await waitFor(() => expect(screen.queryByRole('link', { name: 'Sign in again' })).toBeNull());
  await user.click(button('Submit Issue'));
  await at('/issues/3');
});

test('when someone else signs in from another tab, nothing of the last person stays', async () => {
  const { user, queryClient } = open('/profile');
  await user.type(await screen.findByLabelText(/First name/), ' typed');
  await user.click(button('New issue'));
  await user.type(within(screen.getByRole('dialog')).getByLabelText(/Title/), 'Sam’s draft');
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));

  server.account = { ...sam, username: 'ana', email: 'ana@example.com', firstName: 'Ana', lastName: 'Ruiz' };
  await act(() => queryClient.refetchQueries());
  await screen.findByText('Signed in as Ana Ruiz.');
  expect(field(/First name/).value).toBe('Ana');
  expect(field(/Email/).value).toBe('ana@example.com');
  await user.click(button('New issue'));
  expect(within(screen.getByRole('dialog')).getByLabelText<HTMLInputElement>(/Title/).value).toBe('');
});

test('saving the profile sends only what changed, and applies the theme', async () => {
  const { user } = open('/profile');
  const lastName = await screen.findByLabelText<HTMLInputElement>(/Last name/);
  await user.clear(lastName);
  await user.type(lastName, 'Park');
  await user.selectOptions(screen.getByRole('combobox', { name: 'Theme' }), 'dark');
  await user.click(button('Save'));
  await screen.findByText('Profile and preferences saved.');
  expect(server.sent).toEqual([{ path: '/api/me', body: { lastName: 'Park', theme: 'dark' } }]);
  expect(applied()).toBe('dark');
  screen.getByText('Signed in as Sam Park.');
});

test('after changing the time zone, events never show their old times', async () => {
  const { user, router } = open('/calendar?date=2026-07-15');
  await screen.findByText('09:00');
  await act(() => router.navigate('/profile'));
  await user.selectOptions(await screen.findByRole('combobox', { name: /Time zone/ }), 'Europe/Paris');
  await user.click(button('Save'));
  await screen.findByText('Profile and preferences saved.');
  expect(server.sent).toEqual([{ path: '/api/me', body: { timeZone: 'Europe/Paris' } }]);

  await act(() => router.navigate('/calendar?date=2026-07-15'));
  expect(screen.queryByText('09:00')).toBeNull();
  await screen.findByText('16:00');
});

test('a time zone that the browser doesn’t list is kept', async () => {
  const supported = Intl.supportedValuesOf('timeZone').filter(zone => zone !== 'America/Chicago');
  vi.spyOn(Intl, 'supportedValuesOf').mockReturnValue(supported);
  const { user } = open('/profile');
  expect((await screen.findByRole<HTMLSelectElement>('combobox', { name: /Time zone/ })).value).toBe('America/Chicago');
  await user.type(field(/Last name/), 'son');
  await user.click(button('Save'));
  await screen.findByText('Profile and preferences saved.');
  expect(server.sent).toEqual([{ path: '/api/me', body: { lastName: 'Leeson' } }]);
});

test('a new account keeps the browser’s theme, and skipping its preferences goes to the start page', async () => {
  server.signedIn = false;
  act(() => setTheme('dark'));
  const { user, at } = open('/register');
  await fillRegistration(user);
  await user.click(button('Create account'));
  await screen.findByRole('heading', { name: 'Welcome, Sam' });
  expect(server.account.theme).toBe('dark');
  expect(applied()).toBe('dark');
  await user.click(button('Skip for now'));
  await at('/today');
  expect(server.sent).toHaveLength(1);
});

test('changing the password reports a wrong current one beside its field, then clears the form', async () => {
  const { user } = open('/profile');
  await user.type(await screen.findByLabelText(/Current password/), 'wrong');
  await user.type(field(/New password/), 'seven quiet otters paint');
  await user.type(field(/Confirm new password/), 'seven quiet otters paint');
  await user.click(button('Change password'));
  const error = await screen.findByText('Not your password.');
  expect(field(/Current password/).getAttribute('aria-describedby')).toBe(error.id);

  await user.clear(field(/Current password/));
  await user.type(field(/Current password/), password);
  await user.click(button('Change password'));
  await screen.findByText(/^Password changed/);
  expect(field(/New password/).value).toBe('');
  expect(field(/Confirm new password/).value).toBe('');
  expect(server.sent.at(-1)!.body).toEqual({ currentPassword: password, newPassword: 'seven quiet otters paint' });
});

test.each([
  { form: 'sign-up', path: '/register', confirm: /Confirm password/, submit: 'Create account', next: '/profile' },
  { form: 'change password', path: '/profile', confirm: /Confirm new password/, submit: 'Change password', next: undefined },
])('the $form form is only sent once the confirmation matches', async ({ path, confirm, submit, next }) => {
  server.signedIn = !next;
  const { user, at } = open(path);
  if (next) {
    await fillRegistration(user);
  } else {
    await user.type(await screen.findByLabelText(/Current password/), password);
    await user.type(field(/New password/), password);
    await user.type(field(confirm), password);
  }
  await user.type(field(confirm), 'x');
  await user.click(button(submit));
  const error = await screen.findByText('The passwords don’t match.');
  expect(field(confirm).getAttribute('aria-describedby')).toBe(error.id);
  expect(document.activeElement).toBe(field(confirm));
  expect(server.sent).toEqual([]);

  await user.type(field(confirm), '{Backspace}');
  expect(screen.queryByText('The passwords don’t match.')).toBeNull();
  await user.click(button(submit));
  if (next) await at(next);
  else await screen.findByText(/^Password changed/);
  expect(server.sent).toHaveLength(1);
});

test('a theme chosen in another tab applies here too', async () => {
  const { user } = open('/today');
  await openMenu(user);
  act(() => {
    localStorage.setItem('terminus.theme', 'light');
    window.dispatchEvent(new StorageEvent('storage', { key: 'terminus.theme' }));
  });
  expect(screen.getByRole('menuitemradio', { checked: true }).textContent).toBe('Light');
  expect(applied()).toBe('light');
});

test('the account’s theme replaces the one in this browser', async () => {
  act(() => setTheme('light'));
  server.account = { ...sam, theme: 'dark' };
  open('/today');
  await waitFor(() => expect(applied()).toBe('dark'));
  expect(localStorage.getItem('terminus.theme')).toBe('dark');
});

test('a theme from the menu is saved to the account, and undone with a message if that fails', async () => {
  const { user } = open('/today');
  await openMenu(user);
  await user.click(screen.getByRole('menuitemradio', { name: 'Dark' }));
  expect(applied()).toBe('dark');
  await waitFor(() => expect(server.account.theme).toBe('dark'));
  await user.click(screen.getByRole('menuitemradio', { name: 'System' }));
  expect(applied()).toBeUndefined();
  expect(localStorage.getItem('terminus.theme')).toBeNull();
  await user.click(screen.getByRole('menuitemradio', { name: 'Dark' }));
  await waitFor(() => expect(server.account.theme).toBe('dark'));

  server.down = true;
  await user.click(screen.getByRole('menuitemradio', { name: 'Light' }));
  await screen.findByText(/^Your theme was not saved/);
  expect(applied()).toBe('dark');
  expect(screen.getByRole('menuitemradio', { checked: true }).textContent).toBe('Dark');
});

test.each<[Partial<User>, string]>([
  [{ startPage: 'today' }, '/today'],
  [{ startPage: 'calendar' }, '/calendar'],
  [{ startPage: 'issues' }, '/issues'],
  [{ startPage: 'issues', issueView: 'mine' }, '/issues?assignee=Sam+Lee'],
])('with %o, the app starts at %s', async (preferences, path) => {
  server.account = { ...sam, ...preferences };
  const { at } = open('/');
  await at(path);
});

test('an old link to a week opens the calendar', async () => {
  server.account = { ...sam, startPage: 'issues' };
  const { at } = open('/?date=2026-07-01');
  await at('/calendar?date=2026-07-01');
  await screen.findByRole('heading', { level: 1, name: 'June 29 – July 3, 2026' });
});

test('with "My issues", the Issues tab filters by name, and plain /issues still shows everyone’s', async () => {
  server.account = { ...sam, issueView: 'mine' };
  const { user, at } = open('/issues');
  await screen.findByText('Other');
  await user.click(within(screen.getByRole('navigation')).getByRole('link', { name: 'Issues' }));
  await at('/issues?assignee=Sam+Lee');
  await waitFor(() => expect(screen.queryByRole('link', { name: 'Other' })).toBeNull());
  screen.getByRole('link', { name: 'Mine' });
});
