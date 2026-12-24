import { screen } from '@testing-library/react-native';

import { renderIn } from '@/dev/render';

import { AppText } from './AppText';
import { withLineEnds } from './line-ends';

/** The longest names of a village in the list of places. */
const NAMES = ['ಕೆಳಗಿನ ಮಲ್ಲಿಗೆಕಟ್ಟೆ-ಮಲ್ಲಿಗೆಪುರ', 'Kelagina Malligekatte-Malligepura'];
/** Where a line may end, for the eye. */
const seen = (text: string) => text.replaceAll('\u200B', '|');

describe('where a line may end inside a word', () => {
  it.each([
    [NAMES[0], 'ಕೆಳಗಿನ ಮಲ್ಲಿಗೆಕಟ್ಟೆ-|ಮಲ್ಲಿಗೆಪುರ'],
    [NAMES[1], 'Kelagina Malligekatte-|Malligepura'],
    ['ರಾಜ್\u200C-ಪುರ', 'ರಾಜ್\u200C-|ಪುರ'],
    ['ಕೋಟೆ (ಉತ್ತರ)-ಪೇಟೆ', 'ಕೋಟೆ (ಉತ್ತರ)-|ಪೇಟೆ'],
    ['one-two–three—four/five', 'one-|two–|three—|four/|five'],
  ])('is after a hyphen, a dash or a slash: %s', (text, ends) => {
    expect(seen(withLineEnds(text ?? ''))).toBe(ends);
  });

  it.each([
    '24-12-2026',
    '24/12/2026',
    '೨೪-೧೨-೨೦೨೬',
    'ABCD-0001',
    'Ward 5 - North',
    'a -b',
    '-',
    '',
  ])('is nowhere new in "%s"', (text) => expect(withLineEnds(text)).toBe(text));
});

it.each(NAMES)('a name is drawn with such an end, and read as it stands: %s', async (name) => {
  await renderIn({}, <AppText words={{ text: name }} testID="name" />);
  expect(screen.getByTestId('name').children).toEqual([withLineEnds(name)]);
  expect(screen.getByLabelText(name)).toBe(screen.getByTestId('name'));
});

it('a text without one is drawn as it is, and needs no other words to be read', async () => {
  await renderIn({}, <AppText words={{ text: 'Hagaribommanahalli' }} testID="name" />);
  expect(screen.getByTestId('name').children).toEqual(['Hagaribommanahalli']);
  expect(screen.getByTestId('name').props['accessibilityLabel']).toBeUndefined();
});
