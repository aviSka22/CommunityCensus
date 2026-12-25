import { act, screen, within } from '@testing-library/react-native';
import { router } from 'expo-router';

import { fillForm, givenHousehold } from '@/dev/fill/fill-form';
import { BELA, Phone, sentCode, signedIn } from '@/dev/phone';
import { playList } from '@/dev/played-list';
import { choose } from '@/dev/render';
import {
  connect,
  followBack,
  loadPages,
  openApp,
  press,
  pressBack,
  running,
  signInOn,
  take,
  type,
  user,
} from '@/dev/whole-app';
import { putMixed } from '@/services/entries/testing';
import { FakeOwnEntries, type Registered } from '@/services/own-entries/testing';
import { ANNA, BINA, openStoreOn, saveAny } from '@/services/record-store/testing';
import type { RecordContent } from '@/services/record-store/types';
import { FakeServer } from '@/services/sync/testing';
import { failing } from '@/storage/node/phone';

const mockWhole = () => jest.requireActual<typeof import('@/dev/whole-app')>('@/dev/whole-app');
jest.mock('@/services/auth', () => mockWhole().auth);
jest.mock('@/services/local-store', () => mockWhole().localStore);
jest.mock('@/services/collection/app-form', () => mockWhole().appForm);
jest.mock('@/services/places/app-places', () => mockWhole().appPlaces);
jest.mock('@/services/sending', () => mockWhole().sending);
jest.mock('@/services/own-entries', () => mockWhole().ownEntries);
jest.mock('expo-network', () => mockWhole().network);
loadPages();

/** Half a minute after the time that the server signs. */
const NOW = Date.parse('2027-03-08T06:13:19Z');
const DAY_MS = 24 * 60 * 60 * 1000;
/** A page that another one covers is still there. */
const HIDDEN = { includeHiddenElements: true };
const HALF_A_DAY = 12 * 60 * 60;

/** A phone where Anna is signed in, and a server that knows her and her households. */
async function phoneAndServer(phone = new Phone()) {
  await signInOn(phone, ANNA, undefined, { device_id: ANNA, access_expires_in: HALF_A_DAY });
  const server = new FakeServer();
  server.sessions.set(`cca_${ANNA}`, ANNA);
  server.credentials.set(`ccu_${ANNA}`, ANNA);
  return { phone, server, own: new FakeOwnEntries(server) };
}
const records = () => {
  const store = running.store.records();
  if (store === null) throw new Error('No store is open.');
  return store;
};
/** Until a run that was started is over, and all that is read after it. */
const settle = () =>
  take(async () => {
    await act(async () => {
      do await jest.advanceTimersByTimeAsync(20);
      while (running.engine.status().isRunning);
      await jest.advanceTimersByTimeAsync(100);
    });
  });
let app: Awaited<ReturnType<typeof openApp>>;
const path = () => app.getPathname();
const heads = () =>
  screen
    .queryAllByTestId(/^entry-\d+$/)
    .map((row) => within(row).getAllByText(/./)[0]?.children[0]);
const chips = () => screen.getAllByTestId(/^chip-/).map(({ props }) => props.accessibilityLabel);
const word = () => {
  const [sign] = within(screen.getByTestId('record')).getAllByTestId(/^icon-(sent|onThisPhone)$/, {
    includeHiddenElements: true,
  });
  return sign?.props['testID'] as string;
};

/** A household that the form can be opened on again. It is saved as the member would do it. */
async function saveOne(number: number) {
  const family = givenHousehold(number);
  await take(async () => {
    await act(async () => {
      await fillForm(running.collection, running.places, family);
      await running.collection.save();
      await running.collection.close();
    });
  });
  const [newest] = await records().listRecords();
  if (newest === undefined) throw new Error('Nothing was saved.');
  return newest;
}
const content = async (id: string, rev: number) => {
  const revision = await records().readRevision(id, rev);
  return revision === null
    ? null
    : (JSON.parse(new TextDecoder().decode(revision.bytes)) as RecordContent);
};

beforeEach(async () => {
  jest.useFakeTimers();
  jest.setSystemTime(NOW);
  followBack();
  await act(() => choose({ language: 'en', languageChosen: 'yes' }));
});

describe('My entries of a phone in use, without a network', () => {
  /**
   * The fixture `entries-mixed` of stage S18, with the newest of it saved today. It is made once,
   * and each test opens the app on another phone that holds the same.
   */
  let inUse: Phone;
  let ids: Awaited<ReturnType<typeof putMixed>>;
  beforeAll(async () => {
    jest.useFakeTimers();
    jest.setSystemTime(NOW);
    ({ phone: inUse } = await phoneAndServer());
    const time = { now: NOW - 9 * DAY_MS };
    const clock = { now: () => new Date(time.now) };
    const { member, store } = await openStoreOn(inUse.disk, ANNA, undefined, clock);
    ids = await putMixed({ member, store, later: (ms) => (time.now += ms) });
    await member.database.close();
  });
  async function openMixed(address = '/entries') {
    app = await openApp(inUse.twin(), address);
    await connect(false);
    await settle();
  }
  const OF = {
    draft: ['No name yet', 'Old'],
    onThisPhone: ['saved 3', 'saved 2', 'saved 1'],
    sent: [
      ...['trimmed 2', 'trimmed 1', 'secured, held before', 'held'],
      ...['received 4', 'received 3', 'received 2', 'received 1'],
    ],
    needsAttention: ['change not sent', 'stuck'],
  };

  it('has 2, 3, 8 and 2 under its chips, and each of them lists exactly those', async () => {
    await openMixed();
    expect(chips()).toEqual([...['Draft, 2', 'On this phone, 3', 'Sent, 8', 'Needs attention, 2']]);
    for (const [chip, names] of Object.entries(OF)) {
      await press(`chip-${chip}`);
      await settle();
      expect(heads()).toEqual(names);
    }
    // The held one, and the one that was held until it was secured.
    await press('chip-sent');
    await settle();
    const withLeader = screen
      .getAllByTestId(/^entry-/)
      .filter((row) => within(row).queryByText('With your leader') !== null);
    expect(withLeader.map((row) => within(row).getAllByText(/./)[0]?.children[0])).toEqual([
      ...['secured, held before', 'held'],
    ]);
  });

  it('marks the draft that is 8 days old, and no other one', async () => {
    await openMixed();
    await press('chip-draft');
    await settle();
    const [young, old] = screen.getAllByTestId(/^entry-/);
    expect(young).not.toHaveTextContent(/over a week/);
    expect(old).toHaveTextContent(/Started over a week ago$/);
  });

  it('is opened by Home at what needs attention', async () => {
    await openMixed('/');
    await press('home-attention');
    await settle();
    expect(path()).toBe('/entries');
    expect(heads()).toEqual(OF.needsAttention);
    await press('entry-2');
    await settle();
    expect(screen.getByTestId('record-told')).toHaveTextContent(/^The server could not take/);
    // The way back leads to the same list.
    expect(await pressBack()).toBe(true);
    await settle();
    expect(heads()).toEqual(OF.needsAttention);
  });

  it('opens what was trimmed as a summary: head, village, reference and that it is safe', async () => {
    await openMixed();
    await press('entry-2');
    await settle();
    expect(path()).toBe(`/record/${ids['trimmed 2']}`);
    const page = within(screen.getByTestId('record'));
    expect(screen.getByTestId('state-offline')).toBeOnTheScreen();
    expect(page.getByTestId('record-name')).toHaveTextContent('trimmed 2');
    expect(page.getByTestId('record-summary')).toHaveTextContent(/stored safely/);
    expect(page.getByTestId('record-reference')).toHaveTextContent(/K7FM-00/);
    expect(page.queryAllByTestId(/^review-/)).toEqual([]);
    expect(word()).toBe('icon-sent');
  });

  it('opens a draft in the form, which leads back to the list', async () => {
    await openMixed();
    await press('chip-draft');
    await settle();
    await press('entry-2');
    await settle();
    expect(path()).toBe('/household');
    expect(running.collection.state().stage).toBe('form');
    expect(await records().getDraft(ids['draft, 8 days old'] ?? '')).not.toBeNull();
    await act(() => running.collection.close());
    await settle();
    expect(path()).toBe('/entries');
    expect(screen.getByTestId('chip-draft')).toBeSelected();
  });
});

describe('a household that waits on this phone', () => {
  it('is changed: revision 2 is saved, and revision 1 stays as it was', async () => {
    const { phone, server } = await phoneAndServer();
    app = await openApp(phone, '/', server.keys);
    const { id } = await saveOne(0);
    const first = await records().readRevision(id, 1);
    await act(() => router.navigate('/entries'));
    await settle();
    await press('entry-1');
    await settle();
    expect(path()).toBe(`/record/${id}`);

    await press('change');
    await settle();
    expect(path()).toBe('/household');
    expect(running.collection.state()).toMatchObject({ stage: 'form', page: 'review' });
    await press('review-mobile');
    await act(() => running.collection.answer('mobile', '0123456789'));
    await press('next');
    await settle();
    await press('save');
    await settle();
    await press('done');
    await settle();

    // It leads back to the page, which says what is saved now.
    expect(path()).toBe(`/record/${id}`);
    expect(screen.getByTestId('review-mobile')).toHaveTextContent(/01234 ?56789$/);
    expect(await records().listRecords()).toMatchObject([{ id, state: 'saved', latestRev: 2 }]);
    expect(await records().readRevision(id, 1)).toEqual(first);
    expect(await content(id, 2)).toMatchObject({ rev: 2, answers: { mobile: '0123456789' } });
    expect((await content(id, 1))?.answers['mobile']).not.toBe('0123456789');
  });

  it('is held back by a change, and sent as it was saved once that is given up', async () => {
    const { phone, server } = await phoneAndServer();
    app = await openApp(phone, '/', server.keys);
    const { id } = await saveOne(0);
    await act(async () => {
      await records().openChangeDraft(id);
      await records().putAnswer(id, null, 'mobile', '0123456789');
    });
    phone.census = server;
    await connect(true);
    await settle();
    expect(server.stored.size).toBe(0);
    // It stands among the drafts, and leads to the page where it can be gone on with.
    await act(() => router.navigate('/entries'));
    await settle();
    expect(chips().slice(0, 2)).toEqual(['Draft, 1', 'On this phone, 0']);
    await press('entry-1');
    await settle();
    expect(path()).toBe(`/record/${id}`);
    expect(screen.getByTestId('go-on')).toBeEnabled();

    await press('give-up');
    expect(screen.getByTestId('give-up-question')).toHaveTextContent(
      new RegExp(`^Give up the change for ${String(givenHousehold(0).answers['head_name'])}\\?`),
    );
    await press('confirm-give-up');
    await settle();
    // There is a network, so it goes at once, as it was saved.
    expect(await records().getDraft(id)).toBeNull();
    expect([...server.stored.values()].map(({ rev }) => rev)).toEqual([1]);
    expect(await records().listRecords()).toMatchObject([{ id, latestRev: 1 }]);
    expect(screen.queryByTestId('change')).toBeNull();
    expect(word()).toBe('icon-sent');
  });

  it('says so where its change cannot be given up, and has it until it can', async () => {
    const { phone, server } = await phoneAndServer();
    app = await openApp(phone, '/', server.keys);
    const { id } = await saveOne(0);
    await act(async () => {
      await records().openChangeDraft(id);
      await records().putAnswer(id, null, 'mobile', '0123456789');
    });
    await act(() => router.push(`/record/${id}`));
    await settle();
    phone.disk.fault = failing(/DELETE FROM draft/, 13);
    await press('give-up');
    await press('confirm-give-up');
    await settle();
    expect(screen.getByTestId('trouble-not_given_up')).toBeOnTheScreen();
    expect((await records().getDraft(id))?.answers['mobile']).toBe('0123456789');
    phone.disk.fault = () => undefined;
    await press('give-up');
    await press('confirm-give-up');
    await settle();
    expect(screen.queryByTestId('trouble-not_given_up')).toBeNull();
    expect(screen.getByTestId('change')).toBeEnabled();
    expect(await records().getDraft(id)).toBeNull();
  });

  it('goes after a stop of the app, where somebody had only looked into it', async () => {
    const { phone, server } = await phoneAndServer();
    app = await openApp(phone, '/', server.keys);
    const { id } = await saveOne(0);
    await act(() => router.push(`/record/${id}`));
    await settle();
    await press('change');
    await settle();
    expect(path()).toBe('/household');
    expect(await records().getDraft(id)).not.toBeNull();
    // A call comes, and the phone ends the app behind it.
    await app.unmount();
    phone.census = server;
    app = await openApp(phone, '/', server.keys);
    await settle();
    expect([...server.stored.values()].map(({ rev }) => rev)).toEqual([1]);
    expect(await records().listDrafts()).toEqual([]);
    expect(screen.getByTestId('sync-status')).toHaveTextContent(/^All sent/);
  });

  it('cannot be changed while it is in a request, nor once the server has it', async () => {
    const { phone, server } = await phoneAndServer();
    app = await openApp(phone, '/', server.keys);
    const { id } = await saveOne(0);
    await act(() => router.push(`/record/${id}`));
    await settle();
    expect(screen.getByTestId('change')).toBeEnabled();
    let arrive: () => void = () => undefined;
    server.arriving = () => new Promise<void>((resolve) => (arrive = resolve));
    phone.census = server;
    await connect(true);
    await act(() => jest.advanceTimersByTimeAsync(100));
    expect(screen.getByTestId('change')).toBeDisabled();
    expect(screen.getByTestId('change')).toHaveTextContent(/Sending now/);

    server.arriving = () => undefined;
    await act(() => arrive());
    await settle();
    expect(screen.queryByTestId('change')).toBeNull();
    expect(word()).toBe('icon-sent');
    expect(screen.getByTestId('review-mobile')).toBeOnTheScreen();
  });

  it('leads nobody into the form who has left its page before that could be opened', async () => {
    const { phone, server } = await phoneAndServer();
    app = await openApp(phone, '/', server.keys);
    const { id } = await saveOne(0);
    await act(() => router.navigate('/entries'));
    await settle();
    await press('entry-1');
    await settle();
    const store = records();
    const open = store.openChangeDraft.bind(store);
    let goOn: () => void = () => undefined;
    jest.spyOn(store, 'openChangeDraft').mockImplementationOnce(async (which) => {
      await new Promise<void>((resolve) => (goOn = resolve));
      return open(which);
    });
    await press('change');
    expect(await pressBack()).toBe(true);
    await settle();
    await act(() => goOn());
    await settle();
    expect(path()).toBe('/entries');
    // Nobody would find it there: the household goes on waiting to be sent.
    expect(await store.getDraft(id)).toBeNull();
    expect(chips()[1]).toBe('On this phone, 1');
  });
});

describe('a form that was begun from My entries', () => {
  it('lies over the list, and is still there when a run has ended below it', async () => {
    const { phone, server } = await phoneAndServer();
    app = await openApp(phone, '/', server.keys);
    await saveOne(0);
    await act(() => router.navigate('/entries'));
    await settle();
    await press('add-household');
    await settle();
    expect(path()).toBe('/household');
    const [begun] = await records().listDrafts();
    phone.census = server;
    await connect(true);
    await settle();
    expect(server.stored.size).toBe(1);
    expect(await records().listDrafts()).toEqual([begun]);
    await press('choice-yes');
    expect(await pressBack()).toBe(true);
    await settle();
    expect(path()).toBe('/entries');
    expect(chips()[2]).toBe('Sent, 1');
  });
});

describe('after the app was installed again', () => {
  const village_id = givenHousehold(0).place.village_id;
  /** What the server has of another phone: 45 households, one for each day before today. */
  const others = Array.from({ length: 45 }, (_, at): Registered => {
    const number = String(at + 1).padStart(4, '0');
    return {
      ...{ record_id: `00000000-0000-4000-8000-00000000${number}`, village_id },
      ...{ reference: `N2QD-${number}`, status: at === 1 ? 'held' : 'active' },
      collected_at: new Date(NOW - (at + 1) * DAY_MS).toISOString(),
    };
  });

  it('lists what the server has of the member, and writes nothing of it down', async () => {
    const { phone, server, own } = await phoneAndServer();
    phone.census = server;
    app = await openApp(phone, '/', server.keys);
    await saveOne(0);
    await act(() => running.sending.syncNow());
    await settle();
    expect(server.stored.size).toBe(1);
    await app.unmount();

    const { phone: again } = await phoneAndServer(new Phone());
    own.added.set(ANNA, others);
    again.census = server;
    again.entries = own;
    app = await openApp(again, '/', server.keys);
    await settle();
    await settle();
    expect(screen.getByTestId('home-count')).toHaveTextContent(/added 46 families/);
    expect(await records().listRecords()).toEqual([]);

    const { member } = await openStoreOn(again.disk);
    const { database } = member;
    const written = async () => {
      const tables = await database.all<{ name: string }>(
        "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name",
      );
      const rows = tables.map(({ name }) => database.all(`SELECT * FROM "${name}"`));
      return Object.fromEntries(
        (await Promise.all(rows)).map((all, at) => [tables[at]?.name, all]),
      );
    };
    const before = await written();
    await press('tab-entries');
    await settle();
    expect(screen.getByTestId('elsewhere')).toHaveTextContent(/^46 more families/);
    // The newest first: today's, which this phone itself had sent, and then those of the other.
    const texts = [1, 2, 3].map((number) => screen.getByTestId(`elsewhere-${number}`));
    expect(texts[0]).toHaveTextContent(/^K7FM-0001.+Added on 8 Mar 2027Sent$/);
    expect(texts[1]).toHaveTextContent(/^N2QD-0001.+Added on 7 Mar 2027Sent$/);
    expect(texts[2]).toHaveTextContent(/^N2QD-0002.+Added on 6 Mar 2027SentWith your leader$/);
    const { en } = (await running.places.get(village_id))?.names ?? { en: 'none' };
    texts.forEach((text) => expect(text).toHaveTextContent(new RegExp(en)));
    expect(await written()).toEqual(before);
    await database.close();
  });

  it('asks the server for that list only where its rows can be seen', async () => {
    const { phone, server, own } = await phoneAndServer();
    const { member, store } = await openStoreOn(phone.disk);
    for (let one = 0; one < 50; one += 1) await saveAny(store);
    await member.database.close();
    phone.census = server;
    phone.entries = own;
    own.added.set(
      ANNA,
      Array.from({ length: 160 }, (_, at) => ({ ...others[0]!, record_id: `e${1000 + at}` })),
    );
    app = await openApp(phone, '/', server.keys);
    await settle();
    await settle();
    const limits = () => own.asked.map(({ limit }) => limit);
    expect(screen.getByTestId('home-count')).toHaveTextContent(/added 210 families/);
    expect(limits()).toEqual([1]);
    server.status = 502;
    await act(async () => void (await saveAny(records())));
    await settle();

    // One more than a page of the list: the end of it is not in sight.
    await press('tab-entries');
    await settle();
    expect(chips().slice(1, 3)).toEqual(['On this phone, 1', 'Sent, 50']);
    expect(limits()).toEqual([1]);
    await press('chip-onThisPhone');
    await settle();
    expect(limits()).toEqual([1]);
    await press('chip-sent');
    await settle();
    expect(limits()).toEqual([1, 100]);
    expect(running.ownEntries.state()).toMatchObject({ elsewhere: 160, hasMore: true });

    // Back among all of them, the way down begins with those of this phone.
    await press('chip-sent');
    await settle();
    const list = playList({
      ...{ testID: 'rows', row: 'entry-', first: 1, count: 50, height: 680, rowHeight: 160 },
      above: { testID: 'above-rows', height: 160 },
    });
    await list.begin();
    await list.moveTo(list.end);
    expect(limits()).toEqual([1, 100]);
  });
});

describe('a second member on the same phone', () => {
  it('reads nothing of the first one, whose pages were still open', async () => {
    const { phone, server } = await phoneAndServer();
    server.sessions.set(`cca_${BINA}`, BINA);
    app = await openApp(phone, '/', server.keys);
    const { id, reference } = await saveOne(0);
    const name = String(givenHousehold(0).answers['head_name']);
    await act(() => router.navigate('/entries?chip=on_this_phone'));
    await settle();
    expect(heads()).toEqual([name]);
    await press('entry-1');
    await settle();
    expect(path()).toBe(`/record/${id}`);

    await act(() => router.navigate('/mobile'));
    phone.replies = [sentCode, signedIn(BINA, { device_id: BINA })];
    await user.clear(screen.getByTestId('mobile-number'));
    await type('mobile-number', BELA);
    await press('send-code');
    await type('otp-code', '123456');
    await press('check-code');
    await settle();
    expect(running.auth.state().memberId).toBe(BINA);
    // Nowhere, also on no page that is covered.
    const isRead = () =>
      [name, reference].filter((text) => screen.queryAllByText(text, HIDDEN).length > 0);
    expect(isRead()).toEqual([]);
    await act(() => router.navigate('/entries'));
    await settle();
    expect(isRead()).toEqual([]);
    expect(screen.queryAllByTestId(/^entry-/)).toEqual([]);
    await act(() => router.push(`/record/${id}`));
    await settle();
    expect(screen.getByText('This family is not on this phone.')).toBeOnTheScreen();
    expect(isRead()).toEqual([]);
  });
});

describe('the page of a household', () => {
  it('that is not on this phone says so, and leads back', async () => {
    const { phone, server } = await phoneAndServer();
    app = await openApp(phone, '/', server.keys);
    await act(() => router.push('/record/none'));
    await settle();
    expect(screen.getByText('This family is not on this phone.')).toBeOnTheScreen();
    expect(await pressBack()).toBe(true);
    expect(path()).toBe('/');
  });
});
