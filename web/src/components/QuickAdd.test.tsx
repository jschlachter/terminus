import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, expect, test, vi } from 'vitest';
import type { IssueInput } from '../api';
import { today } from '../dates';
import { setMyName } from '../myName';
import { IssuePage } from '../pages/IssuePage';
import { NewIssuePage } from '../pages/NewIssuePage';
import { Layout } from './Layout';

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

/** Opens the app at a path, with an API that stores issues and rejects a title of "bad". */
function setup(path = '/', saveDelay = 0) {
  const saved: IssueInput[] = [];
  vi.stubGlobal('fetch', async (input: string, init?: RequestInit) => {
    if (init?.method === 'POST') {
      await new Promise(resolve => setTimeout(resolve, saveDelay));
      const issue = JSON.parse(init.body as string) as IssueInput;
      if (issue.title === 'bad') {
        return Response.json({ detail: 'validation failed', errors: [{ location: 'body.title', message: 'Pick another title' }] }, { status: 422 });
      }
      saved.push(issue);
      return Response.json({ ...issue, id: saved.length });
    }
    const id = input.match(/^\/api\/issues\/(\d+)$/)?.[1];
    return Response.json(id ? { ...saved[Number(id) - 1], id: Number(id) } : []);
  });
  // jsdom doesn't implement scrolling or modal dialogs.
  Element.prototype.scrollIntoView = () => {};
  window.scrollTo = () => {};
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };

  const router = createMemoryRouter(
    [{
      element: <Layout />,
      children: [
        { path: '/', element: <p>Home</p> },
        { path: '/issues/new', element: <NewIssuePage /> },
        { path: '/issues/:id', element: <IssuePage /> },
      ],
    }],
    { initialEntries: [path] },
  );
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { user: userEvent.setup(), saved, router };
}

const openButton = () => screen.getByRole('button', { name: 'New issue' });
const dialog = () => within(screen.getByRole('dialog', { name: 'New issue' }));
const field = (label: RegExp) => dialog().getByLabelText<HTMLInputElement>(label);
const values = () => [/Title/, /Priority/, /Assignee/, /Due date/].map(label => field(label).value);

async function fill(user: ReturnType<typeof userEvent.setup>, title: string) {
  await user.click(openButton());
  await user.type(field(/Title/), title);
  await user.selectOptions(field(/Priority/), 'high');
  await user.type(field(/Assignee/), 'Dev Team');
  await user.type(field(/Due date/), '2026-08-01');
}

test('Enter saves an open issue submitted today, closes the dialog and links to the issue', async () => {
  const { user, saved } = setup();
  await fill(user, 'Printer jam');
  expect(dialog().queryByText(/Reported by/)).toBeNull();
  await user.type(field(/Title/), '{Enter}');
  const link = await within(await screen.findByRole('status')).findByRole('link', { name: 'Printer jam' });
  expect(link.getAttribute('href')).toBe('/issues/1');
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(saved).toEqual([
    { title: 'Printer jam', date: today(), status: 'open', priority: 'high', assignee: 'Dev Team', dueDate: '2026-08-01' },
  ]);

  await user.click(openButton());
  expect(values()).toEqual(['', '', '', '']);
});

test('an issue added from Today links back there', async () => {
  const { user } = setup();
  await fill(user, 'Printer jam');
  await user.type(field(/Title/), '{Enter}');
  await user.click(await screen.findByRole('link', { name: 'Printer jam' }));
  expect((await screen.findByRole('link', { name: 'Back to today' })).getAttribute('href')).toBe('/');
});

test('save and add another keeps priority and assignee, and announces the save in the dialog', async () => {
  const { user, saved } = setup();
  await fill(user, 'Printer jam');
  const button = dialog().getByRole('button', { name: 'Save and add another' });
  // Both clicks land before the first save finishes.
  fireEvent.click(button);
  fireEvent.click(button);
  await within(dialog().getByRole('status')).findByText('Printer jam');
  expect(values()).toEqual(['', 'high', 'Dev Team', '']);
  expect(document.activeElement).toBe(field(/Title/));
  expect(saved).toHaveLength(1);
});

test('a draft survives closing the dialog and changing pages', async () => {
  const { user, router } = setup();
  await fill(user, 'Printer jam');
  await user.click(dialog().getByRole('button', { name: 'Cancel' }));
  expect(screen.queryByRole('dialog')).toBeNull();
  await act(() => router.navigate('/issues/new'));
  await user.click(openButton());
  expect(values()).toEqual(['Printer jam', 'high', 'Dev Team', '2026-08-01']);
});

test('a draft started while the last one is saving is kept', async () => {
  const { user, saved } = setup('/', 300);
  await user.click(openButton());
  await user.type(field(/Title/), 'Printer jam{Enter}');
  await user.click(dialog().getByRole('button', { name: 'Cancel' }));
  await user.click(openButton());
  await user.clear(field(/Title/));
  await user.type(field(/Title/), 'Next issue');
  expect(saved).toHaveLength(0);
  await within(dialog().getByRole('status')).findByText('Printer jam');
  expect(field(/Title/).value).toBe('Next issue');
});

test('more details carries the values to the full form, and saving there clears the draft for good', async () => {
  const { user, saved, router } = setup('/issues/new');
  await fill(user, 'Printer jam');
  await user.click(dialog().getByRole('button', { name: 'More details' }));
  await waitFor(() => expect(screen.getByLabelText<HTMLInputElement>(/Title/).value).toBe('Printer jam'));
  expect(screen.queryByRole('dialog')).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Submit Issue' }));
  await screen.findByRole('heading', { level: 1, name: 'Printer jam' });
  expect(saved[0]).toMatchObject({ title: 'Printer jam', priority: 'high', assignee: 'Dev Team', dueDate: '2026-08-01' });

  await act(() => router.navigate(-1));
  expect((await screen.findByLabelText<HTMLInputElement>(/Title/)).value).toBe('');
  await user.click(openButton());
  expect(values()).toEqual(['', '', '', '']);
});

test('an API error is shown beside its field and keeps what was typed, with the full form behind', async () => {
  const { user, saved } = setup('/issues/new');
  await fill(user, 'bad');
  await user.click(dialog().getByRole('button', { name: 'Save' }));
  const message = await dialog().findByText('Pick another title');
  expect(field(/Title/).getAttribute('aria-describedby')).toBe(message.id);
  expect(values()).toEqual(['bad', 'high', 'Dev Team', '2026-08-01']);

  await user.type(field(/Title/), 'ge reader{Enter}');
  await waitFor(() => expect(saved.map(issue => issue.title)).toEqual(['badge reader']));
});

test('quick add shows and saves the remembered name as the reporter', async () => {
  setMyName('Sam Lee');
  const { user, saved } = setup();
  await user.click(openButton());
  dialog().getByText('Reported by Sam Lee');
  await user.type(field(/Title/), 'Printer jam{Enter}');
  await waitFor(() => expect(saved).toMatchObject([{ title: 'Printer jam', reporter: 'Sam Lee' }]));
});

test('more details starts the reporter with the remembered name, which can be changed', async () => {
  setMyName('Sam Lee');
  const { user, saved } = setup();
  await user.click(openButton());
  await user.type(field(/Title/), 'Printer jam');
  await user.click(dialog().getByRole('button', { name: 'More details' }));
  const reporter = await screen.findByLabelText<HTMLInputElement>('Reporter');
  expect(reporter.value).toBe('Sam Lee');
  await user.clear(reporter);
  await user.type(reporter, 'Ana Ruiz');
  await user.click(screen.getByRole('button', { name: 'Submit Issue' }));
  await waitFor(() => expect(saved).toMatchObject([{ title: 'Printer jam', reporter: 'Ana Ruiz' }]));
});

test('an untouched reporter follows a name changed from the header, and a cleared one stays blank', async () => {
  setMyName('Sam Lee');
  const { user } = setup('/issues/new');
  const reporter = await screen.findByLabelText<HTMLInputElement>('Reporter');
  const rename = async (name: string) => {
    await user.click(screen.getByRole('button', { name: /^Your name/ }));
    const input = screen.getByRole('combobox', { name: 'Your name' });
    await user.clear(input);
    await user.type(input, `${name}{Enter}`);
  };
  await rename('Ana Ruiz');
  expect(reporter.value).toBe('Ana Ruiz');
  await user.clear(reporter);
  await rename('Kim Park');
  expect(reporter.value).toBe('');
});
