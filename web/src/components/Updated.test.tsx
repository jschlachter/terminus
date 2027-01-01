import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { Updated } from './Updated';

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

test('counts up while nothing refreshes, and starts over after a refresh', () => {
  const { rerender } = render(<Updated at={[Date.now()]} />);
  screen.getByText('Updated just now');
  act(() => vi.advanceTimersByTime(5 * 60_000));
  screen.getByText('Updated 5 minutes ago');
  rerender(<Updated at={[Date.now()]} />);
  screen.getByText('Updated just now');
});

test('goes by the oldest data, and leaves out what has not loaded', () => {
  const { container, rerender } = render(<Updated at={[0, 0]} />);
  expect(container.textContent).toBe('');
  rerender(<Updated at={[Date.now(), 0]} />);
  screen.getByText('Updated just now');
  rerender(<Updated at={[Date.now(), Date.now() - 3 * 60_000]} />);
  screen.getByText('Updated 3 minutes ago');
});
