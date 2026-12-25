import { act, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import { fillForm, givenHousehold } from '@/dev/fill/fill-form';
import { Phone, sentCode, signedIn } from '@/dev/phone';
import { choose } from '@/dev/render';
import {
  bringToFront,
  connect,
  leaveApp,
  loadPages,
  openApp,
  press,
  running,
  signInOn,
  take,
  type,
  until,
  user,
} from '@/dev/whole-app';
import {
  ANNA,
  foundIn,
  openStoreOn,
  PLACE,
  rowsIn,
  saveAny,
  saveOne,
} from '@/services/record-store/testing';
import type { Saved } from '@/services/record-store/types';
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
/** Each time that the page of a household is drawn, which is never while the lock is closed. */
const mockDrawn = jest.fn();
jest.mock('@/screens/entries/Record', () => {
  const { RecordScreen } = jest.requireActual<typeof import('@/screens/entries/Record')>(
    '@/screens/entries/Record',
  );
  return {
    RecordScreen() {
      mockDrawn();
      return RecordScreen();
    },
  };
});
loadPages();

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const NOW = Date.parse('2027-03-08T06:13:19Z');
const HALF_A_DAY = 12 * 60 * 60;
const PROMPT = 'Unlock to see this page';

/** A family whose name stands on the page of its household and nowhere else. */
const FAMILY = {
  mobile: '0123456789',
  members: [{ relation: 'self', gender: 'female', name_kn: 'Synthetika', age: 40 }],
};
/** The household itself. Each phone has another one. */
let household: Saved;

const records = () => {
  const store = running.store.records();
  if (store === null) throw new Error('No store is open.');
  return store;
};
const pass = (milliseconds: number) =>
  take(async () => {
    await act(() => jest.advanceTimersByTimeAsync(milliseconds));
  });
const settle = () => pass(20);
const its = () => `/record/${household.recordId}` as const;
const go = (address: ReturnType<typeof its> | '/settings/app-lock' | '/settings/pin') =>
  take(async () => {
    await act(() => router.push(address));
  });
const page = () => screen.queryByTestId('record');
/** The page has read the household. The files are real ones and take their time. */
async function isShown() {
  await until(() => screen.queryByTestId('record-name') !== null);
  expect(screen.getByTestId('record-name')).toHaveTextContent('Synthetika');
}
const pad = () => screen.queryByTestId('pin-1');
/** The keys of the app take one tap after another. */
async function enter(pin: string) {
  for (const digit of pin) await take(() => user.press(screen.getByTestId(`pin-${digit}`)));
  await settle();
}
const setPin = async (pin: string) => {
  await enter(pin);
  await enter(pin);
  await press('pin-continue');
  await settle();
};
/** So many wrong tries, each after its wait, without the page, which then looks at the phone again. */
async function tryWrong(times: number) {
  for (let at = 0; at < times; at += 1) {
    const said = await act(() => running.lock.checkPin('9999'));
    if (typeof said === 'object') await pass(said.waitSeconds * SECOND);
  }
  await bringToFront();
  await settle();
}

async function annasPhone({ hasLock = true } = {}) {
  const phone = await signInOn(new Phone(), ANNA, undefined, {
    device_id: ANNA,
    access_expires_in: HALF_A_DAY,
  });
  phone.ownLock.hasLock = hasLock;
  // In the app that she has signed in with, before a page of it is drawn.
  household = await saveOne(records(), FAMILY);
  return phone;
}
/** At a saved household, on a phone without a network. */
async function openAt(phone: Phone, address: string = its(), keys?: FakeServer['keys']) {
  const app = await openApp(phone, address, keys);
  await connect(false);
  await settle();
  return app;
}
/** A phone without a screen lock on which Anna has chosen 4071, in an app before this one. */
async function phoneWithPin() {
  const phone = await annasPhone({ hasLock: false });
  await running.lock.setPin('4071');
  return phone;
}
/** Signs in with a code from the page where the number stands already. */
async function signInWithCode(phone: Phone, member = ANNA) {
  const given = { device_id: member, access_expires_in: HALF_A_DAY, upload_credential: null };
  phone.replies = [sentCode, signedIn(member, given)];
  await press('send-code');
  await type('otp-code', '123456');
  await press('check-code');
  await settle();
}

beforeEach(async () => {
  jest.useFakeTimers();
  jest.setSystemTime(NOW);
  mockDrawn.mockClear();
  await act(() => choose({ language: 'en', languageChosen: 'yes' }));
});

describe('a saved household on a phone with a screen lock', () => {
  it('opens when the phone was unlocked, which asks by itself, at the same address', async () => {
    const phone = await annasPhone();
    const app = await openAt(phone);
    expect(phone.ownLock.asked).toEqual([PROMPT]);
    await isShown();
    expect(app.getPathname()).toBe(its());
    expect(screen.queryByTestId('unlock-page')).toBeNull();
  });

  it('is not there at all before that, and the button asks once more', async () => {
    const phone = await annasPhone();
    phone.ownLock.answer = () => Promise.resolve('left');
    await openAt(phone);
    expect(mockDrawn).not.toHaveBeenCalled();
    expect(screen.queryAllByText(/Synthetika/)).toEqual([]);
    expect(screen.getByTestId('unlock-page')).toHaveTextContent(/This page is locked/);
    // It asks by itself once. Whoever has closed the question is left in peace.
    await pass(MINUTE);
    expect(phone.ownLock.asked).toHaveLength(1);
    expect(screen.queryByTestId('not-unlocked')).toBeNull();
    phone.ownLock.answer = () => Promise.resolve('failed');
    await press('unlock');
    expect(screen.getByTestId('not-unlocked')).toHaveTextContent(
      /^The phone did not unlock.*You can always add families without unlocking\.$/,
    );
    expect(mockDrawn).not.toHaveBeenCalled();
    phone.ownLock.answer = () => Promise.resolve('right');
    await press('unlock');
    expect(page()).toBeOnTheScreen();
    expect(phone.ownLock.asked).toHaveLength(3);
  });

  it('lets the member go back without unlocking', async () => {
    const phone = await annasPhone();
    phone.ownLock.answer = () => Promise.resolve('left');
    const app = await openAt(phone, '/entries');
    await press('entry-1');
    expect(app.getPathname()).toBe(its());
    expect(screen.getByTestId('unlock-page')).toBeOnTheScreen();
    await press('back');
    expect(app.getPathname()).toBe('/entries');
    expect(mockDrawn).not.toHaveBeenCalled();
    await app.unmount();
    // A link to it in an app that was closed has Home under it.
    const byLink = await openAt(phone);
    expect(screen.getByTestId('unlock-page')).toBeOnTheScreen();
    await press('back');
    expect(byLink.getPathname()).toBe('/');
    expect(mockDrawn).not.toHaveBeenCalled();
  });

  it('is open 899 seconds after that and closed at 900, for this one and the next', async () => {
    const phone = await annasPhone();
    let at = 0;
    phone.ownLock.answer = () => {
      at = Date.now();
      return Promise.resolve('right');
    };
    const until = (seconds: number) => pass(at + seconds * SECOND - Date.now());
    await openAt(phone);
    await press('back');
    await until(800);
    const { recordId: another } = await saveAny(records());
    await go(`/record/${another}`);
    await settle();
    expect(page()).toBeOnTheScreen();
    phone.ownLock.answer = () => Promise.resolve('left');
    await until(899);
    expect(page()).toBeOnTheScreen();
    await until(900);
    expect(page()).toBeNull();
    expect(screen.getByTestId('unlock-page')).toBeOnTheScreen();
    expect(phone.ownLock.asked).toHaveLength(2);
  });

  it('is the same one again after the member was away for longer than that', async () => {
    const phone = await annasPhone();
    const app = await openAt(phone);
    let answer: (answer: 'right') => void = () => undefined;
    phone.ownLock.answer = () => new Promise((given) => (answer = given));
    await leaveApp();
    await pass(16 * MINUTE);
    // Behind another app nothing is asked, and nothing of the household is drawn any more.
    expect(phone.ownLock.asked).toHaveLength(1);
    expect(page()).toBeNull();
    await bringToFront();
    await settle();
    expect(phone.ownLock.asked).toHaveLength(2);
    expect(page()).toBeNull();
    await act(async () => answer('right'));
    await settle();
    await isShown();
    expect(app.getPathname()).toBe(its());
  });

  it('asks for nothing while the form of its change lies over it, and then at once', async () => {
    const phone = await annasPhone();
    const app = await openAt(phone);
    await isShown();
    await press('change');
    await until(() => app.getPathname() === '/household');
    await pass(20 * MINUTE);
    // Nor for who was in another app meanwhile, and comes back to the form.
    await leaveApp();
    await bringToFront();
    await settle();
    expect(phone.ownLock.asked).toHaveLength(1);
    expect(running.collection.state().stage).toBe('form');
    expect(screen.queryByTestId('unlock-page')).toBeNull();
    // Whoever leaves it comes to the household, which was locked meanwhile.
    await act(() => running.collection.close());
    await settle();
    expect(phone.ownLock.asked).toHaveLength(2);
    expect(app.getPathname()).toBe(its());
    await isShown();
  });
});

describe('a phone without a screen lock', () => {
  it('has the member choose a PIN at the first household, and then opens it', async () => {
    const phone = await annasPhone({ hasLock: false });
    const app = await openAt(phone);
    expect(screen.getByTestId('set-pin')).toHaveTextContent(/Choose 4 digits/);
    await enter('4071');
    expect(screen.getByTestId('set-pin')).toHaveTextContent(/Enter the same digits once more/);
    // Not the same: it begins again.
    await enter('4072');
    expect(screen.getByTestId('set-pin')).toHaveTextContent(
      /Choose 4 digits.*The two were not the same/,
    );
    await enter('4071');
    await enter('4071');
    expect(screen.getByTestId('state-success')).toHaveTextContent('Your PIN is set');
    expect(page()).toBeNull();
    await press('pin-continue');
    await settle();
    await isShown();
    expect(app.getPathname()).toBe(its());
    expect(phone.ownLock.asked).toEqual([]);
  });

  it('asks for that PIN from then on, and says when it is not right', async () => {
    const phone = await phoneWithPin();
    await openAt(phone);
    expect(screen.getByTestId('unlock-page')).toHaveTextContent(/Enter the PIN of this app/);
    await enter('4072');
    expect(screen.getByTestId('unlock-page')).toHaveTextContent(/That PIN is not right/);
    expect(screen.getByTestId('unlock-page')).toHaveTextContent(/0 of 4 digits entered/);
    expect(mockDrawn).not.toHaveBeenCalled();
    await enter('4071');
    await isShown();
  });

  it('opens by the PIN without a network, again and again', async () => {
    const phone = await phoneWithPin();
    await openAt(phone);
    for (let time = 1; time <= 3; time += 1) {
      expect(page()).toBeNull();
      await enter('4071');
      expect(page()).toBeOnTheScreen();
      await pass(15 * MINUTE);
    }
    expect(phone.ownLock.asked).toEqual([]);
    expect(phone.sent).toEqual([]);
  });

  it('opens by the phone as often, once it has a screen lock', async () => {
    const phone = await phoneWithPin();
    phone.ownLock.hasLock = true;
    await openAt(phone);
    for (let time = 1; time <= 3; time += 1) {
      expect(page()).toBeOnTheScreen();
      expect(phone.ownLock.asked).toHaveLength(time);
      await leaveApp();
      await pass(15 * MINUTE);
      expect(page()).toBeNull();
      await bringToFront();
      await settle();
    }
    expect(phone.sent).toEqual([]);
  });

  it('counts the wait down after the fifth wrong try, and takes no digit meanwhile', async () => {
    const phone = await phoneWithPin();
    await openAt(phone);
    for (let time = 1; time <= 5; time += 1) await enter('9999');
    expect(pad()).toBeNull();
    const wait = () => screen.getByTestId('pin-wait');
    expect(wait()).toHaveTextContent(/wrong several times\.You can try again in 30 seconds\./);
    await pass(12 * SECOND);
    expect(wait()).toHaveTextContent(/in 18 seconds/);
    // The phone's own time counts, also for who comes back to the app.
    await leaveApp();
    await bringToFront();
    await settle();
    expect(wait()).toHaveTextContent(/in 18 seconds/);
    // At the end of the countdown too: where the phone counted less, the rest is still to come.
    phone.startedAt += 10 * SECOND;
    await pass(18 * SECOND);
    expect(wait()).toHaveTextContent(/in 10 seconds/);
    await pass(10 * SECOND);
    expect(screen.queryByTestId('pin-wait')).toBeNull();
    await enter('4071');
    expect(page()).toBeOnTheScreen();
  });

  it('says so where its key store does not answer, and changes nothing', async () => {
    const phone = await phoneWithPin();
    const before = phone.keys.get(`pin.${ANNA}`);
    phone.disk.fault = failing(/^key\? pin\./);
    await openAt(phone);
    expect(screen.getByTestId('state-error')).toHaveTextContent(
      /^The storage of this phone did not answer\..*restart the phone/,
    );
    phone.disk.fault = () => undefined;
    await press('retry');
    // A phone that is full cannot count a try, so none is taken, and the member learns why.
    phone.disk.fault = failing(/^key! pin\./, 13);
    await enter('4071');
    expect(page()).toBeNull();
    expect(screen.getByTestId('state-error')).toHaveTextContent(/If the phone is full/);
    phone.disk.fault = () => undefined;
    await press('retry');
    expect(phone.keys.get(`pin.${ANNA}`)).toBe(before);
    await enter('4071');
    expect(page()).toBeOnTheScreen();
  });

  it('opens by the phone as soon as it has a screen lock, also where the finger is gone', async () => {
    const phone = await phoneWithPin();
    phone.ownLock.hasLock = true;
    phone.ownLock.answer = () => Promise.resolve('failed');
    await openAt(phone);
    expect(page()).toBeNull();
    // The question takes the screen lock too, and it is only the finger that the phone lacks now.
    phone.ownLock.answer = () => Promise.resolve('right');
    await press('unlock');
    expect(page()).toBeOnTheScreen();
  });

  it('comes back to its PIN when the screen lock is taken away while the page asks', async () => {
    const phone = await phoneWithPin();
    phone.ownLock.hasLock = true;
    phone.ownLock.answer = () => Promise.resolve('left');
    await openAt(phone);
    expect(pad()).toBeNull();
    phone.ownLock.hasLock = false;
    phone.ownLock.answer = () => Promise.resolve('failed');
    await press('unlock');
    expect(pad()).toBeOnTheScreen();
    await enter('4071');
    expect(page()).toBeOnTheScreen();
  });
});

/** Everything of the phone that a forgotten PIN must leave as it was. */
async function keptOn(phone: Phone) {
  const { member } = await openStoreOn(phone.disk);
  const held = {
    revisions: (await rowsIn(member, 'revision')).map(({ payload_hash }) => payload_hash),
    drafts: await rowsIn(member, 'draft'),
    states: (await rowsIn(member, 'record')).map(({ id, state }) => [id, state]),
  };
  await member.database.close();
  const keys = [...phone.keys].filter(([name]) => /^(dbkey|upload|install|members)\b/.test(name));
  const files = Object.keys(phone.disk.look()).filter((name) =>
    /^(member|device)-.*\.db$/.test(name),
  );
  return { ...held, keys, files };
}
/** With the household that is there already, the fixture `five-saved-two-drafts` of the flows. */
async function saveFourAndBeginTwo() {
  await act(async () => {
    for (let one = 0; one < 4; one += 1) await saveAny(records());
    for (let one = 0; one < 2; one += 1) {
      const { recordId } = await records().createDraft(1, 'meeting');
      await records().putPlace(recordId, PLACE);
    }
  });
  await settle();
}

describe('a PIN that is forgotten', () => {
  it('is asked for no more after ten wrong tries, and the page says what helps', async () => {
    const phone = await phoneWithPin();
    const app = await openAt(phone);
    await tryWrong(10);
    expect(pad()).toBeNull();
    expect(screen.queryByTestId('forgot-pin')).toBeNull();
    expect(screen.getByTestId('unlock-page')).toHaveTextContent(
      /No network\. This step needs it\..*wrong ten times\..*This needs the network\.Nothing is lost/,
    );
    await press('sign-in-with-code');
    expect(app.getPathname()).toBe('/mobile');
    expect(screen.getByTestId('mobile')).toHaveTextContent(/No network\. This step needs it\./);
  });

  it.each([
    ['after ten wrong tries', 10, 'sign-in-with-code'],
    ['before that', 0, 'forgot-pin'],
  ])(
    'is replaced %s with a code, and every household, draft and key is as it was',
    async (_when, wrong, button) => {
      const phone = await phoneWithPin();
      await saveFourAndBeginTwo();
      const before = await keptOn(phone);
      expect([before.revisions.length, before.drafts.length]).toEqual([5, 2]);

      const app = await openAt(phone);
      await tryWrong(wrong);
      await connect(true);
      await press(button);
      await signInWithCode(phone);
      // Back at the household, where the member chooses another one.
      expect(app.getPathname()).toBe(its());
      expect(screen.getByTestId('set-pin')).toBeOnTheScreen();
      expect(page()).toBeNull();
      await act(async () => (await running.lock.setPin('2580'))());
      await settle();
      await isShown();
      expect(await running.lock.checkPin('4071')).toBe('wrong');
      expect(await running.lock.checkPin('2580')).toBe('right');
      await app.unmount();
      expect(await keptOn(phone)).toEqual(before);
    },
  );

  it('stays as it is for who goes back without the code', async () => {
    const phone = await phoneWithPin();
    await openAt(phone);
    await press('forgot-pin');
    await press('back');
    expect(pad()).toBeOnTheScreen();
    await enter('4071');
    expect(page()).toBeOnTheScreen();
  });

  it('leads whoever signs in instead to their own Home, and not to that household', async () => {
    const phone = await phoneWithPin();
    const app = await openAt(phone);
    await connect(true);
    await press('forgot-pin');
    await signInWithCode(phone, '5f0c9b52-8a6b-4f3e-9d0f-2f6f3f0a1b02');
    expect(app.getPathname()).toBe('/');
    expect(screen.getByTestId('home')).toBeOnTheScreen();
    expect(page()).toBeNull();
  });
});

describe('what the lock never stands before', () => {
  /** The pages of the form, up to Review, with a synthetic family in it. */
  const fill = (number: number) =>
    act(() => fillForm(running.collection, running.places, givenHousehold(number)));
  /** The form takes its time to open, and takes no answer before. */
  async function openForm() {
    await press('add-household');
    await until(() => ['form', 'choose'].includes(running.collection.state().stage));
  }
  async function addHousehold(number: number) {
    await openForm();
    await fill(number);
    await press('save');
    await settle();
    await press('done');
  }

  it.each([
    ['with a screen lock', true],
    ['with none, and a PIN that was tried ten times', false],
  ])(
    'Home, a form left for 20 minutes, a draft and Save, on a phone %s',
    async (_what, hasLock) => {
      const phone = hasLock ? await annasPhone() : await phoneWithPin();
      phone.ownLock.answer = () => Promise.reject(new Error('nobody is to be asked'));
      const app = await openAt(phone, '/');
      const before = await records().countWaiting();
      if (!hasLock) await tryWrong(10);
      expect(app.getPathname()).toBe('/');
      expect(screen.getByTestId('home')).toBeOnTheScreen();
      for (const number of [0, 1]) await addHousehold(number);

      // One is left at the household questions, and gone on with after 20 minutes.
      await openForm();
      await act(() =>
        fillForm(running.collection, running.places, givenHousehold(2), { until: 'household' }),
      );
      await leaveApp();
      await pass(20 * MINUTE);
      await bringToFront();
      await settle();
      expect(screen.getByTestId('step-household')).toBeOnTheScreen();
      await act(() => running.collection.close());
      await settle();
      await openForm();
      expect(screen.getByTestId('drafts')).toBeOnTheScreen();
      await press('resume-1');
      await fill(2);
      await press('save');
      await settle();
      expect((await records().countWaiting()) - before).toBe(3);
      expect(phone.ownLock.asked).toEqual([]);
      expect(screen.queryByTestId('unlock-page')).toBeNull();
      expect(screen.queryByTestId('set-pin')).toBeNull();
    },
  );

  // Its household is not sent while the change is open. So whoever cannot unlock has to be able to
  // finish it (PA-70). The page of the household asks all the same.
  it('an open change of a saved household, from the list of drafts up to its Save', async () => {
    const phone = await phoneWithPin();
    await openAt(phone, '/');
    await addHousehold(0);
    const all = await records().listRecords();
    const id = all.find((one) => one.id !== household.recordId)?.id ?? '';
    await act(async () => {
      await records().openChangeDraft(id);
      await records().putAnswer(id, null, 'mobile', '0987654321');
    });
    await tryWrong(10);
    await openForm();
    await press('resume-1');
    const isAsked = () => screen.queryByTestId('unlock-page') !== null;
    await until(() => isAsked() || running.collection.state().stage === 'form');
    expect(isAsked()).toBe(false);
    expect(screen.getByTestId('review-mobile')).toHaveTextContent(/0987654321/);
    await press('save');
    await settle();
    expect(await records().listDrafts()).toEqual([]);
    expect(await records().readRevision(id, 2)).not.toBeNull();
    expect(isAsked()).toBe(false);
    await press('done');
    await go(`/record/${id}`);
    await settle();
    expect(page()).toBeNull();
    expect(isAsked()).toBe(true);
  });

  it.each([
    ...['/', '/entries', '/announcements', '/sync-details', '/settings', '/settings/app-lock'],
    ...['/settings/language', '/settings/theme-text-size', '/update'],
  ])('the page at %s, which shows no saved household', async (address) => {
    const phone = await annasPhone();
    phone.ownLock.answer = () => Promise.resolve('left');
    await openAt(phone, address);
    expect(running.lock.isOpen()).toBe(false);
    expect(phone.ownLock.asked).toEqual([]);
    expect(screen.queryByTestId('unlock-page')).toBeNull();
    expect(screen.queryByTestId('unlock')).toBeNull();
  });

  it.each([
    ['while Unlock asks for the PIN', 0],
    ['after ten wrong tries', 10],
  ])('the sending: three households go %s', async (_when, wrong) => {
    const phone = await phoneWithPin();
    const server = new FakeServer();
    server.sessions.set(`cca_${ANNA}`, ANNA);
    server.credentials.set(`ccu_${ANNA}`, ANNA);
    await openAt(phone, its(), server.keys);
    await tryWrong(wrong);
    await act(async () => {
      for (let one = 0; one < 2; one += 1) await saveAny(records());
    });
    await settle();
    expect(await records().countWaiting()).toBe(3);
    phone.census = server;
    await connect(true);
    while (running.engine.status().isRunning || server.stored.size < 3) await settle();
    expect(await records().countWaiting()).toBe(0);
    expect(server.stored.size).toBe(3);
    expect(screen.getByTestId('unlock-page')).toBeOnTheScreen();
    expect(page()).toBeNull();
  });
});

describe('App lock in Settings', () => {
  it('says that the phone has a lock, and asks for no PIN', async () => {
    const phone = await annasPhone();
    const app = await openAt(phone, '/settings');
    await press('settings-app-lock');
    expect(app.getPathname()).toBe('/settings/app-lock');
    expect(screen.getByTestId('lock-by-phone')).toHaveTextContent(/It needs no PIN of its own/);
    expect(screen.queryByTestId('set-pin-here')).toBeNull();
    // Nor does a link to the page of the PIN.
    await go('/settings/pin');
    await settle();
    expect(app.getPathname()).toBe('/settings/app-lock');
    expect(pad()).toBeNull();
    expect(phone.ownLock.asked).toEqual([]);
  });

  it('has a PIN of 4 digits set on a phone without one', async () => {
    const phone = await annasPhone({ hasLock: false });
    const app = await openAt(phone, '/settings/app-lock');
    expect(screen.getByTestId('lock-by-new_pin')).toBeOnTheScreen();
    await press('set-pin-here');
    expect(screen.getByTestId('set-pin')).toHaveTextContent(/Choose 4 digits/);
    await setPin('4071');
    expect(app.getPathname()).toBe('/settings/app-lock');
    expect(screen.getByTestId('lock-by-pin')).toBeOnTheScreen();
  });

  it('has the PIN changed only by who knows the old one, however lately they unlocked', async () => {
    const phone = await phoneWithPin();
    await openAt(phone);
    await enter('4071');
    expect(page()).toBeOnTheScreen();
    await go('/settings/app-lock');
    await settle();
    await press('set-pin-here');
    expect(screen.getByTestId('unlock-page')).toHaveTextContent(/Enter the PIN that you use now/);
    await enter('2580');
    expect(screen.queryByTestId('set-pin')).toBeNull();
    await enter('4071');
    expect(screen.getByTestId('set-pin')).toBeOnTheScreen();
    await setPin('2580');
    expect(screen.getByTestId('lock-by-pin')).toBeOnTheScreen();
    expect(await running.lock.checkPin('2580')).toBe('right');
  });
});

it('no PIN is chosen after ten wrong tries before the sign-in with a code', async () => {
  const phone = await phoneWithPin();
  await openAt(phone, '/settings');
  await tryWrong(10);
  await go('/settings/pin');
  await settle();
  expect(screen.queryByTestId('set-pin')).toBeNull();
  expect(pad()).toBeNull();
  expect(screen.getByTestId('sign-in-with-code')).toBeOnTheScreen();
});

it('no PIN stands in any file, any entry of the key store or any line of the log', async () => {
  // Six digits hardly ever stand in an ID or a hash by chance. Four of them do now and then.
  const said: unknown[] = [];
  for (const how of ['log', 'info', 'warn', 'error', 'debug'] as const) {
    jest.spyOn(console, how).mockImplementation((...line: unknown[]) => void said.push(...line));
  }
  const phone = await annasPhone({ hasLock: false });
  phone.roles = ['data_team'];
  const pins = ['407193', '938271'];
  const app = await openAt(phone);
  expect(screen.getByTestId('set-pin')).toHaveTextContent(/Choose 6 digits/);
  await enter('407193');
  await enter('938271');
  await setPin('407193');
  await app.unmount();
  const again = await openAt(phone);
  await enter('938271');
  await enter('407193');
  expect(page()).toBeOnTheScreen();
  jest.restoreAllMocks();
  expect(foundIn(phone.disk, pins)).toEqual([]);
  for (const pin of pins) {
    expect(JSON.stringify([...phone.keys])).not.toContain(pin);
    expect(JSON.stringify(said.map(String))).not.toContain(pin);
    expect(JSON.stringify(again.getRouterState())).not.toContain(pin);
  }
});
