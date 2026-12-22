import { createTranslator, MISSING_MARK, translate } from './translate';

const RESOURCES = {
  en: {
    'common.back': 'Back',
    'common.next': 'Next',
    'common.on': '',
    'step.progress': 'Step {{step}} of {{total}}',
    'people.photo_of_one': '{{count}} photo',
    'people.photo_of_other': '{{count}} photos',
  },
  kn: {
    'common.back': 'ಹಿಂದೆ',
    'common.next': '',
    'people.photo_of_one': '{{count}} ಫೋಟೋ',
    'people.photo_of_other': '{{count}} ಫೋಟೋಗಳು',
  },
};

describe('words', () => {
  const inRelease = createTranslator(RESOURCES, { markMissing: () => false });

  it('shows a key in the language asked for', () => {
    expect(inRelease('en', 'common.back')).toBe('Back');
    expect(inRelease('kn', 'common.back')).toBe('ಹಿಂದೆ');
  });

  it('shows the English text for a missing or an empty Kannada one, never the key', () => {
    expect(inRelease('kn', { key: 'step.progress', values: { step: '2', total: '5' } })).toBe(
      'Step 2 of 5',
    );
    expect(inRelease('kn', 'common.next')).toBe('Next');
  });

  it('never shows a key that no file knows', () => {
    expect(inRelease('kn', 'common.close')).toBe('?');
    expect(inRelease('en', 'common.on')).toBe('?');
  });

  it('marks and counts the gaps in a test build', () => {
    const inTest = createTranslator(RESOURCES, { markMissing: () => true });
    expect(inTest('kn', 'common.next')).toBe(`${MISSING_MARK}Next`);
    inTest('kn', 'common.next');
    inTest('kn', 'common.back');
    expect([...inTest.missing]).toEqual(['common.next']);
  });

  it('chooses the plural by the rule of each language, with the number in our grouping', () => {
    const count = (language: 'en' | 'kn', number: number) =>
      inRelease(language, { key: 'people.photo_of', count: number });
    expect([0, 1, 2, 123456].map((number) => count('en', number))).toEqual([
      '0 photos',
      '1 photo',
      '2 photos',
      '1,23,456 photos',
    ]);
    expect([0, 1, 2, 123456].map((number) => count('kn', number))).toEqual([
      '0 ಫೋಟೋ',
      '1 ಫೋಟೋ',
      '2 ಫೋಟೋಗಳು',
      '1,23,456 ಫೋಟೋಗಳು',
    ]);
  });

  it('leaves the member’s own text as it is, whatever stands in it', () => {
    expect(inRelease('kn', { text: 'common.back {{step}} $t(common.next)' })).toBe(
      'common.back {{step}} $t(common.next)',
    );
    const values = { step: '$t(common.back)', total: '<b>{{step}}</b>' };
    expect(inRelease('en', { key: 'step.progress', values })).toBe(
      'Step $t(common.back) of <b>{{step}}</b>',
    );
  });

  it('knows the fixed terms of the glossary as keys', () => {
    expect(translate('en', 'glossary.on_this_phone')).toBe('On this phone');
    expect(translate('kn', 'glossary.sent')).toBe('ಕಳುಹಿಸಲಾಗಿದೆ');
  });
});

it('refuses an unknown key before the app runs', () => {
  // @ts-expect-error: the type check is the test; `tsc` fails if this ever compiles.
  expect(translate('en', 'common.no_such_key')).toBe('?');
});
