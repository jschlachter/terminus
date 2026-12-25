import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, expect, test } from 'vitest';
import { TagInput } from './TagInput';

afterEach(cleanup);

function setup(initial: string[] = []) {
  function Harness() {
    const [tags, setTags] = useState(initial);
    return (
      <>
        <TagInput id="tags" tags={tags} onChange={setTags} accent="rose" />
        <output>{JSON.stringify(tags)}</output>
      </>
    );
  }
  render(<Harness />);
  return {
    user: userEvent.setup(),
    input: screen.getByRole('textbox') as HTMLInputElement,
    tags: () => JSON.parse(screen.getByRole('status').textContent!),
  };
}

test('comma and Enter add a trimmed tag and clear the text', async () => {
  const { user, input, tags } = setup();
  await user.type(input, 'auth, api {Enter}');
  expect(tags()).toEqual(['auth', 'api']);
  expect(input.value).toBe('');
});

test('Backspace removes the last tag only when the text is empty', async () => {
  const { user, input, tags } = setup(['auth', 'api']);
  await user.type(input, 'x{Backspace}');
  expect(tags()).toEqual(['auth', 'api']);
  await user.type(input, '{Backspace}');
  expect(tags()).toEqual(['auth']);
});

test('pasting adds each comma-separated tag', async () => {
  const { user, input, tags } = setup(['auth']);
  await user.click(input);
  await user.paste('api, , auth,smtp');
  expect(tags()).toEqual(['auth', 'api', 'smtp']);
  expect(input.value).toBe('');
});

test('duplicates and blanks are ignored', async () => {
  const { user, input, tags } = setup(['auth']);
  await user.type(input, 'auth,,  {Enter}');
  expect(tags()).toEqual(['auth']);
});

test('leaving the field adds the typed tag', async () => {
  const { user, input, tags } = setup();
  await user.type(input, 'auth');
  await user.tab();
  expect(tags()).toEqual(['auth']);
});
