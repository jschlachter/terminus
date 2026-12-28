import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, expect, test } from 'vitest';
import { TagInput } from './TagInput';

afterEach(cleanup);

function setup(initial: string[] = [], suggestions: string[] = []) {
  function Harness() {
    const [tags, setTags] = useState(initial);
    return (
      <>
        <TagInput id="tags" tags={tags} onChange={setTags} suggestions={suggestions} accent="rose" />
        <output>{JSON.stringify(tags)}</output>
      </>
    );
  }
  render(<Harness />);
  return {
    user: userEvent.setup(),
    input: screen.getByRole('combobox') as HTMLInputElement,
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

test('choosing a suggestion adds it and stops suggesting it, but typing the same text does not', async () => {
  const { user, input, tags } = setup(['auth'], ['api', 'auth', 'smtp']);
  const suggested = () => [...input.list!.options].map(option => option.value);
  expect(suggested()).toEqual(['api', 'smtp']);

  await user.type(input, 'api');
  expect(tags()).toEqual(['auth']);
  await user.clear(input);

  // Like a browser, this sets the whole text without an input type.
  fireEvent.input(input, { target: { value: 'api' } });
  expect(tags()).toEqual(['auth', 'api']);
  expect(input.value).toBe('');
  expect(suggested()).toEqual(['smtp']);
});
