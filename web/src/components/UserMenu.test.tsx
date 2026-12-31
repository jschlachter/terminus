import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test } from 'vitest';
import { UserMenu } from './UserMenu';

afterEach(() => {
  cleanup();
  localStorage.clear();
  delete document.documentElement.dataset.theme;
});

const applied = () => document.documentElement.dataset.theme;

async function open() {
  const user = userEvent.setup();
  render(<UserMenu />);
  await user.click(screen.getByRole('button', { name: 'Open navigation menu' }));
  return user;
}

const checked = () => screen.getByRole('menuitemradio', { checked: true }).textContent;

test('a chosen theme survives a reload, and System goes back to storing nothing', async () => {
  let user = await open();
  expect(checked()).toBe('System');
  await user.click(screen.getByRole('menuitemradio', { name: 'Dark' }));
  expect(checked()).toBe('Dark');
  expect(applied()).toBe('dark');

  cleanup();
  delete document.documentElement.dataset.theme;
  user = await open();
  expect(checked()).toBe('Dark');
  expect(applied()).toBe('dark');

  await user.click(screen.getByRole('menuitemradio', { name: 'System' }));
  expect(checked()).toBe('System');
  expect(applied()).toBeUndefined();
  expect(localStorage).toHaveLength(0);
});

test('a theme chosen in another tab applies here too', async () => {
  await open();
  act(() => {
    localStorage.setItem('terminus.theme', 'light');
    window.dispatchEvent(new StorageEvent('storage', { key: 'terminus.theme' }));
  });
  expect(checked()).toBe('Light');
  expect(applied()).toBe('light');
});
