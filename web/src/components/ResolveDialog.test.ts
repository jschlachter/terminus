import { expect, test } from 'vitest';
import { resolvedBody } from './ResolveDialog';

test('appends the resolution and notes to the body', () => {
  expect(resolvedBody('## Steps\n\n1. Click\n', ' Restarted it. ', 'Watch it.')).toBe(
    '## Steps\n\n1. Click\n\n## Resolution\n\nRestarted it.\n\n## Notes\n\nWatch it.',
  );
});

test('leaves out blank sections', () => {
  expect(resolvedBody('Body', '', 'Watch it.')).toBe('Body\n\n## Notes\n\nWatch it.');
  expect(resolvedBody('Body', ' ')).toBe('Body');
  expect(resolvedBody(undefined, 'Fixed.')).toBe('## Resolution\n\nFixed.');
});
