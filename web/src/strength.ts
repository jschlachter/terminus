import { ZxcvbnFactory } from '@zxcvbn-ts/core';
import * as common from '@zxcvbn-ts/language-common';
import * as english from '@zxcvbn-ts/language-en';

// About 1.7 MB of word lists. Only PasswordField loads this file, once it is needed.

const zxcvbn = new ZxcvbnFactory({
  dictionary: { ...common.dictionary, ...english.dictionary },
  graphs: common.adjacencyGraphs,
  translations: english.translations,
});

/** Rates a password from 0 to 4. Words about the person or the app make it easier to guess. */
export function rate(password: string, about: string[]) {
  const { score, feedback } = zxcvbn.check(password, [...about.flatMap(text => [text, text.split('@')[0]]), 'terminus'].filter(Boolean));
  return { score, advice: [feedback.warning, ...feedback.suggestions].filter(text => text !== null) };
}
