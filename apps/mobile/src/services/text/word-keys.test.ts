/** @jest-environment node */
import { typedWordKeys, wordKeys } from './word-keys';

import shared from '../../../../../data/reference/text/word-keys-v1.json';

it.each(shared.names)('the words of a name: $note', ({ input, words }) => {
  expect(wordKeys(input)).toEqual(words);
  // A word that was fetched is a word of its own, so it does not matter how often it is made.
  for (const word of words) expect(wordKeys(word)).toEqual([word]);
});

it.each(shared.typed)('what somebody typed: $note', ({ input, words }) => {
  expect(typedWordKeys(input)).toEqual(words);
});

it.each(shared.finds)('$typed and $name: $note', ({ typed, name, found }) => {
  const words = wordKeys(name);
  const isFound = typedWordKeys(typed).every((asked) =>
    words.some((word) => word.startsWith(asked)),
  );
  expect(isFound).toBe(found);
});
