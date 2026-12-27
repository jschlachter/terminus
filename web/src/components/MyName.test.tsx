import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';
import { MyNameButton } from './MyName';

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

function open() {
  vi.stubGlobal('fetch', async () => Response.json([]));
  // jsdom doesn't implement modal dialogs.
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
  render(<QueryClientProvider client={new QueryClient()}><MyNameButton /></QueryClientProvider>);
}

const field = () => screen.getByRole<HTMLInputElement>('combobox', { name: 'Your name' });

test('the name can be set, survives a reload, and can be changed and cleared', async () => {
  const user = userEvent.setup();
  open();
  await user.click(screen.getByRole('button', { name: 'Set your name' }));
  await user.type(field(), '  Sam Lee {Enter}');
  screen.getByRole('button', { name: 'Your name: Sam Lee' });

  cleanup();
  open();
  await user.click(screen.getByRole('button', { name: 'Your name: Sam Lee' }));
  expect(field().value).toBe('Sam Lee');
  await user.clear(field());
  await user.type(field(), 'Ana Ruiz{Enter}');
  await user.click(screen.getByRole('button', { name: 'Your name: Ana Ruiz' }));
  await user.clear(field());
  await user.click(screen.getByRole('button', { name: 'Save' }));
  screen.getByRole('button', { name: 'Set your name' });
  expect(localStorage).toHaveLength(0);
});
