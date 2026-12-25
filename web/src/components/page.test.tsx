import { render } from '@testing-library/react';
import { expect, test } from 'vitest';
import { ErrorAlert } from './page';

test('ErrorAlert unmounts when scrollIntoView returns a promise', () => {
  Element.prototype.scrollIntoView = (() => Promise.resolve()) as unknown as Element['scrollIntoView'];
  const { unmount } = render(<ErrorAlert message="Not saved" />);
  expect(unmount).not.toThrow();
});
