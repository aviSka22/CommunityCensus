import { screen } from '@testing-library/react-native';

import { renderIn } from '@/dev/render';
import { translate, type TextKey } from '@/i18n';
import type { Word } from '@/services/entries';

import { StateWord } from './StateWord';

/** The icon and the words of each. */
const LOOKS: readonly (readonly [Word, string, TextKey])[] = [
  ['draft', 'draft', 'glossary.draft'],
  ['on_this_phone', 'onThisPhone', 'glossary.on_this_phone'],
  ['sending_now', 'onThisPhone', 'glossary.sending_now'],
  ['sent', 'sent', 'glossary.sent'],
  ['needs_attention', 'needsAttention', 'glossary.needs_attention'],
];
const HIDDEN = { includeHiddenElements: true };
const LANGUAGES = ['en', 'kn'] as const;

describe('the state of a household', () => {
  it.each(LOOKS)('is an icon and a word in both languages: %s', async (word, icon, words) => {
    for (const language of LANGUAGES) {
      await renderIn({ language }, <StateWord word={word} withLeader={false} />);
      expect(screen.getByTestId(`icon-${icon}`, HIDDEN)).toBeOnTheScreen();
      expect(screen.getByText(translate(language, words))).toBeOnTheScreen();
      expect(screen.queryByText(translate(language, 'glossary.with_your_leader'))).toBeNull();
      await screen.unmount();
    }
  });

  it('says in both languages that a household is with its leader', async () => {
    for (const language of LANGUAGES) {
      await renderIn({ language }, <StateWord word="sent" withLeader />);
      expect(screen.getByText(translate(language, 'glossary.sent'))).toBeOnTheScreen();
      expect(screen.getByText(translate(language, 'glossary.with_your_leader'))).toBeOnTheScreen();
      await screen.unmount();
    }
  });
});
