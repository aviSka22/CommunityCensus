import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { useState } from 'react';

import { SECOND_TAP_MS } from '@/design-system/base/second-tap';
import { newPhone } from '@/dev/form-on-phone';
import { choose, renderIn } from '@/dev/render';
import type { Language, TextKey } from '@/i18n';
import { createPlaceLists } from '@/services/places/recent';
import { appList, carriedList, FakePlaces, startPlaces } from '@/services/places/testing';
import type { Found, PlaceLists, PlaceRow } from '@/services/places/types';

import { PlaceRows } from './PlaceRows';

const small = carriedList();
const named = new FakePlaces(small);
const phone = newPhone();
const places = startPlaces(phone, small);
/** What the member chose before, the last one first. */
let before: string[] = [];
const recent = { inTaluk: () => Promise.resolve(before), note: () => Promise.resolve() };
const ofPhone = createPlaceLists(places, () => recent);

const row = async (...name: Parameters<FakePlaces['named']>): Promise<PlaceRow> => {
  const place = await places.get(named.named(...name).id);
  if (place === null) throw new Error('The phone does not have it.');
  return place;
};

// Time goes on between two taps. `second-tap.test.ts` tests two in a hurry.
let now = 0;
beforeEach(async () => {
  before = [];
  await act(() => choose({ language: 'en', theme: 'light', textSize: 'normal' }));
  jest.spyOn(performance, 'now').mockImplementation(() => (now += SECOND_TAP_MS));
});
afterEach(() => jest.restoreAllMocks());

const chosen = jest.fn();
beforeEach(() => chosen.mockClear());

interface Start {
  readonly first?: PlaceRow | null;
  readonly reason?: TextKey | null;
  readonly lists?: PlaceLists;
  readonly language?: Language;
}
/** The rows as a page has them: what is chosen stands in them. */
function Page({ first = null, reason = null, lists = ofPhone }: Start) {
  const [place, setPlace] = useState(first);
  return (
    <PlaceRows
      chosen={place}
      onChoose={(one) => {
        chosen(one);
        setPlace(one);
      }}
      reason={reason}
      look={null}
      lists={lists}
    />
  );
}
const open = ({ language = 'en', ...start }: Start = {}) =>
  renderIn({ language }, <Page {...start} />);

type Row = 'district' | 'taluk' | 'hobli' | 'village';
const ROWS: readonly Row[] = ['district', 'taluk', 'hobli', 'village'];
/** What the rows say, from the top. */
const rows = () =>
  ROWS.map((level) => String(screen.getByTestId(`place-${level}`).props['accessibilityLabel']));

/** What was asked of the list has been answered, and is on the screen. */
const answered = () =>
  act(async () => {
    for (let turn = 0; turn < 50; turn += 1) await new Promise(setImmediate);
  });
async function tap(element: ReturnType<typeof screen.getByTestId>): Promise<void> {
  await fireEvent.press(element);
  await answered();
}
/** The row, and the list that opens from it. */
const openRow = (level: Row) => tap(screen.getByTestId(`place-${level}`));
const press = (name: string) => tap(screen.getByRole('button', { name }));
async function type(text: string): Promise<void> {
  await fireEvent.changeText(screen.getByTestId('picker-search'), text);
  await answered();
}
/** Name and parent line of every row that the list shows. */
const listed = () =>
  screen.queryAllByRole('radio').map(({ props }) => String(props['accessibilityLabel']));
const pick = (name: string) => tap(screen.getAllByRole('radio', { name })[0]!);

it('begins with four empty rows, and fills them from the widest one down', async () => {
  await open();
  expect(rows()).toEqual(['District', 'Taluk', 'Hobli', 'Village or ward']);
  expect(screen.getAllByText('Choose')).toHaveLength(4);
  // The hobli is filled by the village, so it is the one that nobody has to choose.
  expect(screen.getAllByText('required')).toHaveLength(3);

  await openRow('district');
  await pick('Mysuru, District');
  await openRow('taluk');
  expect(listed()).toEqual(['Mysuru, Taluk in Mysuru', 'Nanjangud, Taluk in Mysuru']);
  await pick('Nanjangud, Taluk in Mysuru');
  expect(rows()).toEqual(['District, Mysuru', 'Taluk, Nanjangud', 'Hobli', 'Village or ward']);

  await openRow('village');
  const [village = ''] = listed();
  const [name, hobli] = /^(.+), (.+) hobli, Nanjangud taluk$/.exec(village)?.slice(1) ?? [];
  await pick(village);
  expect(rows()).toEqual([
    'District, Mysuru',
    'Taluk, Nanjangud',
    `Hobli, ${hobli}`,
    `Village or ward, ${name}`,
  ]);
  expect(chosen).toHaveBeenLastCalledWith(
    expect.objectContaining({ level: 'village', names: expect.objectContaining({ en: name }) }),
  );
});

it('names every place in the language of the app, with what it lies in', async () => {
  await open({ language: 'kn', first: await row('Bengaluru North', 'taluk') });
  expect(rows().slice(0, 2)).toEqual(['ಜಿಲ್ಲೆ, ಬೆಂಗಳೂರು ನಗರ', 'ತಾಲ್ಲೂಕು, ಬೆಂಗಳೂರು ಉತ್ತರ']);
  await openRow('hobli');
  expect(listed()).toHaveLength(2);
  expect(listed()[0]).toMatch(/, ಬೆಂಗಳೂರು ಉತ್ತರ ತಾಲ್ಲೂಕಿನ ಹೋಬಳಿ$/);
  await press('ಹಿಂದೆ');
  await openRow('village');
  expect(listed()[0]).toMatch(/ ಹೋಬಳಿ, ಬೆಂಗಳೂರು ಉತ್ತರ ತಾಲ್ಲೂಕು$/);
});

it('tells the taluk and the district Bengaluru North apart', async () => {
  await open();
  await openRow('district');
  await type('bengaluru no');
  expect(listed()).toEqual(['Bengaluru North, District']);
  await press('Back');
  await openRow('taluk');
  await type('bengaluru no');
  expect(listed()).toEqual(['Bengaluru North, Taluk in Bengaluru Urban']);
});

it('shows the present name of a place that is looked for by its former one', async () => {
  await open();
  await openRow('district');
  await type('Bengaluru Rural');
  expect(listed()).toEqual(['Bengaluru North, District']);
  expect(screen.queryByText(/Rural/)).toBeNull();
});

it('finds a taluk that lies in another district, and its district comes with it', async () => {
  await open({ first: await row('Mysuru', 'district') });
  await openRow('taluk');
  expect(listed()).toHaveLength(2);
  await type('bengaluru');
  await pick('Bengaluru North, Taluk in Bengaluru Urban');
  expect(rows()).toEqual([
    'District, Bengaluru Urban',
    'Taluk, Bengaluru North',
    'Hobli',
    'Village or ward',
  ]);
});

describe('with a village chosen', () => {
  /** A village of the taluk Mysuru, and the hoblis there: its own and the other one. */
  async function village() {
    const taluk = await row('Mysuru', 'taluk');
    const all = await places.search('', { level: 'village', within: taluk.id, language: 'en' });
    const place = all.places[0]!;
    const other = all.places.find(({ hobli }) => hobli?.id !== place.hobli?.id)!;
    return { place, other, all: all.places };
  }

  it('empties what lay below a row that changes, and nothing where the same one is taken', async () => {
    const { place, other } = await village();
    await open({ first: place });
    const [district, taluk, hobli] = [place.district, place.taluk, place.hobli].map(
      (one) => one?.names.en,
    );
    const before = rows();
    await openRow('taluk');
    await pick(`${taluk}, Taluk in ${district}`);
    await openRow('hobli');
    await pick(`${hobli}, Hobli in ${taluk}`);
    expect(rows()).toEqual(before);
    expect(chosen).not.toHaveBeenCalled();

    await openRow('hobli');
    await pick(`${other.hobli?.names.en}, Hobli in ${taluk}`);
    expect(rows()).toEqual([
      ...before.slice(0, 2),
      `Hobli, ${other.hobli?.names.en}`,
      'Village or ward',
    ]);
    await openRow('taluk');
    await pick('Nanjangud, Taluk in Mysuru');
    expect(rows()).toEqual([before[0], 'Taluk, Nanjangud', 'Hobli', 'Village or ward']);
    await openRow('district');
    await pick('Bengaluru Urban, District');
    expect(rows()).toEqual(['District, Bengaluru Urban', 'Taluk', 'Hobli', 'Village or ward']);
  });

  it('shows the villages of a hobli that was chosen first, and finds one of its neighbour by name', async () => {
    const { place, other, all } = await village();
    const inHobli = all.filter(({ hobli }) => hobli?.id === place.hobli?.id);
    await open({ first: (await places.get(place.hobli!.id))! });
    await openRow('village');
    expect(listed()).toHaveLength(inHobli.length);
    expect(listed().every((one) => one.includes(`${place.hobli?.names.en} hobli`))).toBe(true);
    await type(other.names.en);
    await pick(`${other.names.en}, ${other.hobli?.names.en} hobli, Mysuru taluk`);
    expect(rows()[2]).toBe(`Hobli, ${other.hobli?.names.en}`);
  });

  it('puts what was chosen before on top, until something is typed', async () => {
    const { place, all } = await village();
    before = all.slice(3, 5).map(({ id }) => id);
    await open({ first: place });
    await openRow('village');
    const order = screen.getAllByText(/^(Chosen before|All)$/).map(({ props }) => props.children);
    expect(order).toEqual(['Chosen before', 'All']);
    const lineOf = (one: PlaceRow | undefined) =>
      `${one?.names.en}, ${one?.hobli?.names.en} hobli, Mysuru taluk`;
    expect(listed().slice(0, 3)).toEqual([all[3], all[4], all[0]].map(lineOf));
    await type(place.names.en.slice(0, 2));
    expect(screen.queryByText('Chosen before')).toBeNull();
  });

  it('takes one that was chosen before also where the list below it does not hold it', async () => {
    const { place, other } = await village();
    before = [other.id];
    await open({ first: (await places.get(place.hobli!.id))! });
    await openRow('village');
    await pick(`${other.names.en}, ${other.hobli?.names.en} hobli, Mysuru taluk`);
    expect(rows().slice(2)).toEqual([
      `Hobli, ${other.hobli?.names.en}`,
      `Village or ward, ${other.names.en}`,
    ]);
  });
});

describe('the words under and in place of the list', () => {
  it('say which village to choose for one that is not there, and are said of villages alone', async () => {
    await open({ first: await row('Mysuru', 'taluk') });
    const help = 'Cannot find the village? Choose the main village that it belongs to.';
    await openRow('village');
    await type('no such village');
    expect(screen.getByText(help)).toBeOnTheScreen();
    expect(screen.getByText('Nothing found. Try fewer letters.')).toBeOnTheScreen();
    await press('Back');
    await openRow('hobli');
    await type('no such hobli');
    expect(screen.queryByText(help)).toBeNull();
  });

  it('ask for the taluk first, where there is none', async () => {
    await open({ first: await row('Mysuru', 'district') });
    for (const level of ['hobli', 'village'] as const) {
      await openRow(level);
      expect(screen.getByTestId('picker-nothing')).toHaveTextContent('Choose the taluk first.');
      expect(screen.queryByTestId('picker-below')).toBeNull();
      await press('Back');
    }
  });

  it('say so where more was found than is shown', async () => {
    const all = startPlaces(newPhone(), appList());
    const found = await all.search('saragur', { level: 'taluk', language: 'en' });
    await open({
      first: found.places[0]!,
      lists: createPlaceLists(all, () => recent),
    });
    await openRow('village');
    expect(screen.queryByText(/^Only the first/)).toBeNull();
    await type('h');
    expect(within(screen.getByTestId('picker-list')).getByTestId('picker-below')).toHaveTextContent(
      'Only the first 50 are shown. Type more letters.',
    );
  });
});

it('says beside the first empty row why a place is wanted, and never beside the hobli', async () => {
  const WORDS = /^(Choose the place of the family\.|District|Taluk|Hobli|Village or ward)$/;
  const said: number[] = [];
  for (const first of [null, await row('Mysuru', 'district'), await row('Mysuru', 'taluk')]) {
    const { unmount } = await open({ first, reason: 'place.missing' });
    const words = screen.getAllByText(WORDS).map(({ props }) => String(props['children']));
    expect(words.filter((one) => one.startsWith('Choose the place'))).toHaveLength(1);
    said.push(words.indexOf('Choose the place of the family.'));
    await unmount();
  }
  // After the labels District, Taluk, and Village or ward.
  expect(said).toEqual([1, 2, 4]);
});

describe('a list that is slow or cannot be read', () => {
  /** Each question waits until the test answers it. */
  function slow() {
    const asked: { typed: string; answer: (found: Found) => void; fail: () => void }[] = [];
    const lists: PlaceLists = {
      search: (typed) =>
        new Promise((answer, fail) => {
          asked.push({ typed, answer, fail: () => fail(new Error('storage failed')) });
        }),
      recent: () => Promise.resolve([]),
    };
    return { asked, lists };
  }

  it('shows the answer to what was typed last, also when an older one comes after it', async () => {
    const { asked, lists } = slow();
    const [mysuru, north] = [
      await row('Mysuru', 'district'),
      await row('Bengaluru North', 'district'),
    ];
    await open({ lists });
    await openRow('district');
    expect(screen.getByTestId('state-loading')).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByTestId('picker-search'), 'm');
    await fireEvent.changeText(screen.getByTestId('picker-search'), 'be');
    expect(asked.map(({ typed }) => typed)).toEqual(['', 'm', 'be']);
    await act(() => asked[2]?.answer({ places: [north], isCut: false }));
    expect(listed()).toEqual(['Bengaluru North, District']);
    await act(() => {
      asked[1]?.answer({ places: [mysuru], isCut: false });
      asked[0]?.answer({ places: [mysuru, north], isCut: false });
    });
    expect(listed()).toEqual(['Bengaluru North, District']);
  });

  it('says that the answers are safe where the list cannot be opened, and tries what was typed again', async () => {
    const { asked, lists } = slow();
    await open({ lists });
    await openRow('district');
    await act(() => asked[0]?.answer({ places: [], isCut: false }));
    await fireEvent.changeText(screen.getByTestId('picker-search'), 'mys');
    await act(() => asked[1]?.fail());
    expect(screen.getByText('Could not open the place list.')).toBeOnTheScreen();
    expect(screen.getByText('Your answers are safe.')).toBeOnTheScreen();

    await press('Try again');
    expect(screen.getByTestId('state-loading')).toBeOnTheScreen();
    expect(asked.map(({ typed }) => typed)).toEqual(['', 'mys', 'mys']);
    await act(async () =>
      asked[2]?.answer({ places: [await row('Mysuru', 'district')], isCut: false }),
    );
    await pick('Mysuru, District');
    expect(rows()[0]).toBe('District, Mysuru');
  });

  it('shows nothing of another district while the list of this one is read', async () => {
    const { asked, lists } = slow();
    await open({ first: await row('Mysuru', 'district'), lists });
    await openRow('taluk');
    const taluk = await row('Nanjangud', 'taluk');
    await act(() => asked[0]?.answer({ places: [taluk], isCut: false }));
    await press('Back');
    await openRow('district');
    await act(async () =>
      asked[1]?.answer({ places: [await row('Bengaluru Urban', 'district')], isCut: false }),
    );
    await pick('Bengaluru Urban, District');
    await openRow('taluk');
    expect(listed()).toEqual([]);
    expect(screen.getByTestId('state-loading')).toBeOnTheScreen();
  });
});
