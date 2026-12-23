/**
 * What a screen reader finds on the pages of the form, from top to bottom, in both languages
 * (plan test 10). That each control has a name and is large enough is in `screens.test.tsx`, for
 * every state of every page; the contrast of the colours is in the design system's own tests.
 */
import { act, screen, within } from '@testing-library/react-native';

import { SECOND_TAP_MS } from '@/design-system/base/second-tap';
import { answer, openForm, press } from '@/dev/form-on-phone';
import { translate, type Language } from '@/i18n';
import { PAGES, stepNumber, type Page } from '@/services/collection';
import { familyOf } from '@/services/collection/testing';
import { optionsOf, type Question } from '@/services/form-engine';
import { question, VERSION_1 } from '@/services/form-engine/testing';

jest.mock('expo-router', () => ({
  useRouter: () => ({ dismissTo: () => undefined }),
  usePreventRemove: () => undefined,
}));
jest.mock('expo-network', () => ({
  addNetworkStateListener: () => ({ remove: () => undefined }),
  getNetworkStateAsync: () => Promise.resolve({ isConnected: true }),
}));

/** Time goes on between two taps, also from one test to the next. */
let now = 0;
beforeEach(() => {
  jest.spyOn(performance, 'now').mockImplementation(() => (now += SECOND_TAP_MS));
});
afterEach(() => jest.restoreAllMocks());

const FAMILY = familyOf(5);
const NAMES = [FAMILY.household['head_name'], ...FAMILY.people.map(({ name }) => name)].filter(
  (name) => name !== undefined,
);

interface Host {
  readonly type: string;
  readonly props: Readonly<Record<string, unknown>>;
  readonly children: readonly (Host | string)[];
}
const textOf = (node: Host | string): string =>
  typeof node === 'string' ? node : node.children.map(textOf).join('');

/** What is said where a screen reader stops. It goes into nothing that has a name of its own. */
function stopsIn(node: Host): string[] {
  const { type, props, children } = node;
  const { accessibilityLabel: name, importantForAccessibility: weight } = props;
  if (props['accessibilityElementsHidden'] === true || weight === 'no-hide-descendants') return [];
  if (typeof name === 'string') return [name];
  if (type === 'Text' || props['accessible'] === true) return [textOf(node)];
  return children.flatMap((child) => (typeof child === 'string' ? [] : stopsIn(child)));
}
const said = () => stopsIn(screen.container as unknown as Host);

/** The questions that stand on the page, by their codes, in the order of the page. */
const onThePage = () =>
  screen
    .queryAllByTestId(/^field-/)
    .map(({ props }) => String(props['testID']).replace('field-', ''))
    .filter((code) => VERSION_1.questions.some((one) => one.code === code));

/** The question and then its answers, as far as they stand on the page, in the form's order. */
function readingOf(one: Question, language: Language): string[] {
  const field = within(screen.getByTestId(`field-${one.code}`));
  const rows = [...field.queryAllByRole('radio'), ...field.queryAllByRole('checkbox')];
  const ids = rows.map(({ props }) => String(props['testID']).replace('choice-', ''));
  const options = optionsOf(VERSION_1, one).filter(({ code }) => ids.includes(code));
  return [one.label[language], ...options.map((option) => option[language])];
}

const KANNADA = /[\u0c80-\u0cff]/;
/** Without the names of the family, which stand in every language as they were typed. */
const ownWords = (text: string) =>
  NAMES.reduce<string>((left, name) => left.split(String(name)).join(''), text);

/** All in the language of the member, but for the notice, which is read aloud in Kannada. */
function mustBeIn(language: Language, stops: readonly string[]) {
  const aloud = screen.queryAllByTestId('notice-kn').map((node) => textOf(node as Host));
  for (const stop of stops) {
    expect(stop).toMatch(/\S/);
    const own = ownWords(stop);
    if (/\p{L}/u.test(own) && !aloud.includes(stop)) {
      expect([stop, KANNADA.test(own)]).toEqual([stop, language === 'kn']);
    }
  }
}

describe.each(['kn', 'en'] as const)('in %s', (language) => {
  const words = (key: Parameters<typeof translate>[1]) => translate(language, key);

  it.each(PAGES.filter((page) => page !== 'added'))(
    '%s is read from top to bottom, all of it in that language',
    async (page: Page) => {
      await openForm({ at: page, family: FAMILY, isFilled: true, language });
      if (page === 'members') await press('card-1-head');
      const stops = said();

      // The way back, where the member stands, what the page is about; and last what leads on.
      const step = { step: String(stepNumber(page)), total: '5' };
      expect(stops.slice(0, 3)).toEqual([
        words('common.back'),
        words('home.add'),
        words({ key: 'step.progress', values: step }),
      ]);
      expect(stops.at(-1)).toBe(words(page === 'review' ? 'glossary.save' : 'common.next'));

      // Every question before its own answers and after those of the question before it.
      const codes = onThePage();
      const form = VERSION_1.questions.map(({ code }) => code);
      expect(codes).toEqual(form.filter((code) => codes.includes(code)));
      const reading = codes.flatMap((code) => readingOf(question(VERSION_1, code), language));
      const expected = new Set(reading);
      const heard = stops.filter((text) => expected.has(text));
      // A field that is filled in by hand says the question once more.
      expect(heard.filter((text, at) => text !== heard[at - 1])).toEqual(reading);
      mustBeIn(language, stops);
    },
  );

  it('a family that does not agree is asked for its village, and for nothing else', async () => {
    await openForm({ at: 'review', family: FAMILY, language });
    await press('review-consent_count');
    await answer('consent_count', 'no');
    await press('next');
    const stops = said();
    expect(stops).toEqual([
      ...[words('common.back'), words('home.add')],
      ...[words('declined.title'), words('declined.nothing_kept')],
      // The village, and what it lies in.
      ...[expect.any(String), expect.any(String), words('glossary.change')],
      words('glossary.confirm'),
    ]);
    mustBeIn(language, stops);
  });

  it('an unfinished family is read with what is known of it, and its buttons name it', async () => {
    const { flow } = await openForm({ at: 'review', family: FAMILY, language });
    await act(() => flow.close());
    await act(() => flow.start());
    const stops = said();
    const [name] = NAMES;
    expect(stops).toEqual([
      ...[words('common.back'), words('drafts.title'), name],
      // The village, and when it was changed.
      ...[expect.any(String), expect.any(String)],
      words({ key: 'step.progress', values: { step: '5', total: '5' } }),
      ...[`${words('drafts.resume')}, ${name}`, `${words('drafts.discard')}, ${name}`],
      words('drafts.start_new'),
    ]);
    mustBeIn(language, stops);
  });
});
