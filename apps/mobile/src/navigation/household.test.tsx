import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';

import { fillForm, givenHousehold } from '@/dev/fill/fill-form';
import { Phone } from '@/dev/phone';
import { choose } from '@/dev/render';
import {
  connect,
  loadPages,
  openApp,
  press,
  running,
  signInOn,
  tap,
  type,
  until,
  user,
} from '@/dev/whole-app';
import { saveAny, syntheticHouseholds } from '@/services/record-store/testing';
import type { RecordStore } from '@/services/record-store/store';
import { StorageError } from '@/storage/ports';

const mockWhole = () => jest.requireActual<typeof import('@/dev/whole-app')>('@/dev/whole-app');
jest.mock('@/services/auth', () => mockWhole().auth);
jest.mock('@/services/local-store', () => mockWhole().localStore);
jest.mock('@/services/collection/app-form', () => mockWhole().appForm);
jest.mock('@/services/places/app-places', () => mockWhole().appPlaces);
jest.mock('@/services/sending', () => mockWhole().sending);
jest.mock('expo-network', () => mockWhole().network);
loadPages();

const ANNA_ID = '5f0c9b52-8a6b-4f3e-9d0f-2f6f3f0a1b01';
const [family] = syntheticHouseholds(1);
if (family === undefined) throw new Error('The generator gave no household.');
const [head] = family.members;
if (head === undefined) throw new Error('The household has no head.');
const HEAD = head.name_kn;
const MOBILE = family.mobile;

async function openHome(phone?: Phone) {
  const signedInPhone =
    phone ?? (await signInOn(new Phone(), ANNA_ID, undefined, { device_id: ANNA_ID }));
  return { phone: signedInPhone, app: await openApp(signedInPhone) };
}
const records = (): RecordStore => {
  const store = running.store.records();
  if (store === null) throw new Error('No store is open.');
  return store;
};
const stored = async () => ({
  drafts: (await records().listDrafts()).length,
  records: (await records().listRecords()).length,
});
/** What the newest record says. */
async function savedContent(): Promise<unknown> {
  const [saved] = await records().listRecords();
  const revision = await records().readRevision(saved?.id ?? '', 1);
  return JSON.parse(new TextDecoder().decode(revision?.bytes));
}
/** One answer of one question: several questions on a page have a Yes. */
const answer = (code: string, option: string) =>
  tap(within(screen.getByTestId(`field-${code}`)).getByTestId(`choice-${option}`));

/** A row of the list that is open, which comes from the file of places. */
async function found(name: RegExp) {
  await until(() => screen.queryAllByRole('radio', { name }).length > 0);
  const [row] = screen.getAllByRole('radio', { name });
  if (row === undefined) throw new Error('The row is gone.');
  return row;
}
async function pickPlace(...choices: (readonly [level: string, name: RegExp])[]) {
  for (const [level, name] of choices) {
    await press(`place-${level}`);
    await tap(await found(name));
  }
}
const chosenAt = (level: string) => screen.getByTestId(`place-${level}`);
/** Of the first household that the generator makes. */
const VILLAGE_ID = givenHousehold(0).place.village_id;
/** The village fills its hobli. */
const FIRST_VILLAGE = [
  ['district', /^Mysuru,/],
  ['taluk', /^Mysuru,/],
  ['village', /^Havalagiri,/],
] as const;

async function meetAndAgree(atHome = 'yes') {
  await press(`choice-${atHome}`);
  await press('next');
  await answer('consent_count', 'yes');
  await answer('consent_contact', 'no');
  await press('next');
}
/** The whole text at once. One test types letter by letter: the page is drawn for each of them. */
const enter = (testID: string, text: string) => user.paste(screen.getByTestId(testID), text);
async function aboutTheFamily({ isAgain = false } = {}) {
  await press('choice-sc04');
  await enter('field-head_name', HEAD);
  await enter('field-mobile', MOBILE);
  await press('choice-bpl');
  await press('next');
  // The phone has a family with this name and number already. This is another one.
  if (isAgain) await press('another-family');
}
/** A long list opens over the page. */
async function pick(code: string, option: string) {
  await press(`field-${code}`);
  await press(`choice-${option}`);
}
/** A family of one: the head, who answers for it. Name and relation stand on the card already. */
async function aboutTheHead({ age = head?.age ?? 0 } = {}) {
  await enter('people-count', '1');
  await answer('gender', head?.gender ?? '');
  await enter('age', String(age));
  await answer('marital_status', 'married');
  await pick('education', 'sslc');
  await pick('work', 'own_farm');
  await press('next');
  expect(screen.getByTestId('step-respondent')).toBeOnTheScreen();
  await press('next');
}
async function fillHousehold(family = {}) {
  await aboutTheFamily(family);
  await aboutTheHead();
}
/** From the first page to Review. The first household of a phone has no place to start from. */
async function fillIn({ atHome = 'yes' } = {}) {
  await meetAndAgree(atHome);
  await pickPlace(...FIRST_VILLAGE);
  await press('next');
  await fillHousehold();
  expect(screen.getByTestId('step-review')).toBeOnTheScreen();
}
/** For a test that begins at Review: the answers of a synthetic family, given to the flow alone. */
async function answerAll(number = 0) {
  const household = givenHousehold(number);
  expect(await act(() => fillForm(running.collection, running.places, household))).toBe('filled');
}
async function openAtReview() {
  const opened = await openHome();
  await answerAll();
  await press('add-household');
  expect(screen.getByTestId('step-review')).toBeOnTheScreen();
  return opened;
}

// The first app that is opened loads every page. That is not for the first test to wait for.
beforeAll(async () => {
  const { app } = await openHome();
  await app.unmount();
});
beforeEach(() => act(() => choose({ language: 'en', languageChosen: 'yes' })));

describe('a household', () => {
  it('goes from Home through five steps to its reference, and is counted', async () => {
    const { app } = await openHome();
    expect(screen.getByText('No families yet')).toBeOnTheScreen();
    await press('add-household');
    expect(app.getPathname()).toBe('/household');
    expect(screen.getByText('Step 1 of 5')).toBeOnTheScreen();
    // Nothing is chosen in advance.
    for (const row of screen.getAllByRole('radio')) expect(row).not.toBeChecked();
    await meetAndAgree();
    expect(screen.getByText('Step 2 of 5')).toBeOnTheScreen();
    await pickPlace(...FIRST_VILLAGE);
    expect(chosenAt('hobli')).toHaveTextContent(/Sample Parijata/);
    await press('next');
    expect(screen.getByText('Step 3 of 5')).toBeOnTheScreen();
    await aboutTheFamily();
    expect(screen.getByText('Step 4 of 5')).toBeOnTheScreen();
    await aboutTheHead();
    expect(screen.getByText('Step 5 of 5')).toBeOnTheScreen();
    const row = (code: string) => screen.getByTestId(`review-${code}`);
    expect(row('at_home')).toHaveAccessibleName('Meeting place, At their home, Change');
    expect(row('consent_contact')).toHaveAccessibleName(/, No, Change$/);
    expect(row('place')).toHaveTextContent(/Havalagiri, Sample Parijata, Mysuru, Mysuru/);
    expect(row('sub_community')).toHaveAccessibleName('Sub-community, Sub-community 04, Change');
    expect(row('head_name')).toHaveTextContent(new RegExp(HEAD));
    expect(row('mobile')).toHaveTextContent(new RegExp(MOBILE));
    expect(row('ration_card')).toHaveAccessibleName('Ration card, BPL, Change');
    expect(row('land')).toHaveAccessibleName(/, Not answered, Change$/);
    expect(screen.queryByTestId('review-sub_community_other')).toBeNull();
    expect(row('1-relation')).toHaveAccessibleName(/, Head of the family, Change$/);
    expect(row('1-birth')).toHaveAccessibleName(`Age or date of birth, ${head.age} years, Change`);
    expect(row('respondent')).toHaveAccessibleName(`Who is answering?, ${HEAD}, Change`);
    await press('save');
    expect(screen.getByText('Saved on this phone')).toBeOnTheScreen();
    expect(screen.getByTestId('reference')).toHaveTextContent('K7FM-0001');
    await press('done');
    expect(app.getPathname()).toBe('/');
    expect(screen.getByTestId('home-count')).toHaveTextContent(
      'Thank you. You have added 1 family.',
    );
    expect(router.canGoBack()).toBe(false);
    expect(await stored()).toEqual({ drafts: 0, records: 1 });
  });

  it('shows the tick only when the store has answered, and one record for two taps', async () => {
    await openAtReview();
    const store = records();
    const { save } = store;
    const calls = jest.spyOn(store, 'save').mockImplementation(async (...given) => {
      await new Promise((resolve) => setTimeout(resolve, 2000));
      return save(...given);
    });
    await press('save');
    await user.press(screen.getByTestId('save'));
    // Nor does a row of Review lead away: the answer would change under the tick.
    await press('review-land');
    expect(screen.getByTestId('step-review')).toBeOnTheScreen();
    await act(() => jest.advanceTimersByTimeAsync(1200));
    expect(screen.queryByTestId('state-success')).toBeNull();
    expect(screen.queryByTestId('reference')).toBeNull();
    expect(screen.getByRole('button', { name: 'Saving' })).toBeDisabled();
    await act(() => jest.advanceTimersByTimeAsync(400));
    expect(screen.getByTestId('reference')).toHaveTextContent('K7FM-0001');
    expect(calls).toHaveBeenCalledTimes(1);
    calls.mockRestore();
    expect(await stored()).toEqual({ drafts: 0, records: 1 });
  });

  it.each(['save', 'next'])('takes two quick taps on %s for one', async (button) => {
    const { app } = await openAtReview();
    await press('save');
    await press('add-next');
    await meetAndAgree();
    // The place stands filled in, and nobody has looked at it yet.
    const twice = async (testID: string, after: string) => {
      await press(testID);
      await user.press(screen.getByTestId(after));
    };
    if (button === 'next') {
      await press('back');
      await twice('next', 'next');
      expect(screen.getByTestId('step-place')).toBeOnTheScreen();
      return;
    }
    await press('next');
    await fillHousehold({ isAgain: true });
    await twice('save', 'done');
    expect(app.getPathname()).toBe('/household');
    expect(screen.getByTestId('reference')).toHaveTextContent('K7FM-0002');
  });

  it('takes no answer from the second tap of a double tap', async () => {
    await openHome();
    await press('add-household');
    await press('choice-yes');
    await press('next');
    const row = (code: string, option: string) =>
      within(screen.getByTestId(`field-${code}`)).getByTestId(`choice-${option}`);
    // On a phone the page has moved by then, and the next question stands under the finger.
    await tap(row('consent_count', 'yes'));
    await user.press(row('consent_contact', 'yes'));
    expect(row('consent_count', 'yes')).toBeChecked();
    expect(row('consent_contact', 'yes')).not.toBeChecked();
    await tap(row('consent_contact', 'no'));
    await press('next');
    // The list opens over the page.
    await press('place-district');
    await user.press(await found(/^Mysuru,/));
    expect(screen.getByTestId('picker-search')).toBeOnTheScreen();
    await tap(await found(/^Mysuru,/));
    expect(chosenAt('district')).toHaveTextContent(/Mysuru/);
    await pickPlace(...FIRST_VILLAGE.slice(1));
    await press('next');
    await fillHousehold();
    await press('review-ration_card');
    await user.press(row('ration_card', 'apl'));
    expect(row('ration_card', 'bpl')).toBeChecked();
    await press('next');
    expect(screen.getByTestId('review-ration_card')).toHaveAccessibleName(/, BPL, Change$/);
  });

  it('takes Next right after an answer', async () => {
    await openHome();
    await press('add-household');
    await act(() => jest.advanceTimersByTimeAsync(1000));
    // A finger for each, as whoever has filled in many forms does it: soon, but on two spots.
    const tapAt = (testID: string, pageY: number) =>
      fireEvent.press(screen.getByTestId(testID), { nativeEvent: { pageX: 180, pageY } });
    await tapAt('choice-yes', 300);
    await act(() => jest.advanceTimersByTimeAsync(100));
    await tapAt('next', 580);
    await act(() => jest.advanceTimersByTimeAsync(100));
    expect(screen.getByTestId('step-consent')).toBeOnTheScreen();
  });

  it('starts the next one with the place of the last, which can be changed', async () => {
    const { app } = await openAtReview();
    await press('save');
    await press('add-next');
    expect(app.getPathname()).toBe('/household');
    expect(screen.getByTestId('step-meeting')).toBeOnTheScreen();
    await meetAndAgree();
    expect(chosenAt('village')).toHaveTextContent(/Havalagiri/);
    await pickPlace(['village', /^Hale Halasinahalli,/]);
    expect(chosenAt('village')).toHaveTextContent(/Hale Halasinahalli/);
    await press('next');
    await fillHousehold({ isAgain: true });
    await press('save');
    expect(screen.getByTestId('reference')).toHaveTextContent('K7FM-0002');
    const villages = (await records().listRecords()).map(({ villageId }) =>
      running.places.get(villageId),
    );
    expect((await Promise.all(villages)).map((village) => village?.names.en)).toEqual([
      'Hale Halasinahalli',
      'Havalagiri',
    ]);
  });

  it('never keeps the old place under a new one that is only half chosen', async () => {
    await openAtReview();
    await press('save');
    await press('add-next');
    await meetAndAgree();
    await pickPlace(['district', /^Bengaluru Urban,/]);
    for (const empty of ['taluk', 'hobli', 'village']) {
      expect(chosenAt(empty)).not.toHaveTextContent(/Mysuru|Sample Parijata|Havalagiri/);
    }
    await press('next');
    expect(screen.getByTestId('step-place')).toBeOnTheScreen();
    expect(screen.getByText('Choose the place of the family.')).toBeOnTheScreen();
    await pickPlace(
      ['taluk', /^Bengaluru North,/],
      ['hobli', /^Sample Surya,/],
      ['village', /^Bilivadi,/],
    );
    await press('next');
    await fillHousehold({ isAgain: true });
    await press('save');
    const [newest] = await records().listRecords();
    expect(await running.places.get(newest?.villageId ?? '')).toMatchObject({
      names: { en: 'Bilivadi' },
      district: { names: { en: 'Bengaluru Urban' } },
    });
  });

  it.each([
    ['At their home', 'yes'],
    ['Somewhere else', 'no'],
  ])('asks first where the family is met: %s is saved as %s', async (place, atHome) => {
    await openHome();
    await press('add-household');
    expect(
      within(screen.getByTestId('step-meeting')).getByText('Where are you meeting this family?'),
    ).toBeOnTheScreen();
    for (const row of screen.getAllByRole('radio')) expect(row).not.toBeChecked();
    await fillIn({ atHome });
    expect(screen.getByTestId('review-at_home')).toHaveAccessibleName(
      `Meeting place, ${place}, Change`,
    );
    // The question stands in place of the tick that Review once had (PA-39).
    expect(screen.queryAllByRole('checkbox')).toEqual([]);
    await press('save');
    expect(await savedContent()).toMatchObject({ at_home: atHome });
  });

  it('shows a name as it is typed, and saves it composed and without spare spaces', async () => {
    await openHome();
    await press('add-household');
    await meetAndAgree();
    await pickPlace(...FIRST_VILLAGE);
    await press('next');
    // The vowel sign of "ko" as some keyboards write it: in two parts.
    const typed = ' \u0C95\u0CC6\u0CC2\u0CAA\u0CCD\u0CAA  \u0C97\u0CCC\u0CA1 ';
    await press('choice-sc04');
    await fireEvent.changeText(screen.getByTestId('field-head_name'), typed);
    expect(screen.getByTestId('field-head_name')).toHaveDisplayValue(typed);
    await enter('field-mobile', MOBILE);
    await press('choice-bpl');
    await press('next');
    await aboutTheHead();
    await press('save');
    const name = '\u0C95\u0CCA\u0CAA\u0CCD\u0CAA \u0C97\u0CCC\u0CA1';
    expect(await savedContent()).toMatchObject({
      answers: { head_name: name },
      persons: [{ answers: { name } }],
    });
  });

  it('takes a name and a number that are typed letter by letter', async () => {
    await openAtReview();
    await press('review-head_name');
    for (const [testID, text] of [
      ['field-head_name', HEAD],
      ['field-mobile', MOBILE],
    ] as const) {
      await user.clear(screen.getByTestId(testID));
      await type(testID, text);
      expect(screen.getByTestId(testID)).toHaveDisplayValue(text);
    }
    await press('next');
    expect(screen.getByTestId('review-head_name')).toHaveTextContent(new RegExp(HEAD));
    expect(screen.getByTestId('review-mobile')).toHaveTextContent(new RegExp(MOBILE));
  });

  it('needs no network: the pages say that there is none, and no server is asked', async () => {
    const { phone } = await openHome();
    await connect(false);
    const saysSo = () => expect(screen.getByTestId('state-offline')).toBeOnTheScreen();
    saysSo();
    await press('add-household');
    saysSo();
    await fillIn();
    saysSo();
    await press('save');
    saysSo();
    expect(screen.getByTestId('reference')).toHaveTextContent('K7FM-0001');
    await press('done');
    expect(screen.getByTestId('home-count')).toHaveTextContent(
      'Thank you. You have added 1 family.',
    );
    expect(phone.sent).toHaveLength(0);
  });

  it('is counted on Home after each of 20 saves, as the store counts it', async () => {
    await openHome();
    for (let count = 1; count <= 20; count += 1) {
      await answerAll(count - 1);
      await press('add-household');
      await press('save');
      await press('done');
      expect(await records().countWaiting()).toBe(count);
      expect(screen.getByTestId('home-count')).toHaveTextContent(
        count === 1
          ? 'Thank you. You have added 1 family.'
          : `Thank you. You have added ${count} families.`,
      );
    }
  }, 120_000);
});

it('is counted alike on Saved and on Home, also beside a file that was set aside', async () => {
  const { phone, app } = await openHome();
  await act(async () => {
    for (let one = 0; one < 2; one += 1) await saveAny(records());
  });
  await app.unmount();
  // At the next start the key store has lost the key of the file (PA-47).
  phone.keys.delete(`dbkey.${ANNA_ID}`);
  await openHome(phone);
  await press('carry-on');
  await answerAll();
  await press('add-household');
  await press('save');
  expect(screen.getByText('You have added 3 families')).toBeOnTheScreen();
  await press('done');
  expect(screen.getByTestId('home-count')).toHaveTextContent(
    'Thank you. You have added 3 families.',
  );
});

describe('leaving and coming back', () => {
  it('goes back a step at a time, by the button and by the phone, and then Home', async () => {
    const { app } = await openAtReview();
    await press('back');
    expect(screen.getByTestId('step-respondent')).toBeOnTheScreen();
    await act(() => router.back());
    expect(screen.getByTestId('step-members')).toBeOnTheScreen();
    await press('back');
    expect(screen.getByTestId('step-household')).toBeOnTheScreen();
    await act(() => router.back());
    expect(screen.getByTestId('step-place')).toBeOnTheScreen();
    await press('back');
    expect(screen.getByTestId('step-consent')).toBeOnTheScreen();
    await act(() => router.back());
    expect(screen.getByTestId('step-meeting')).toBeOnTheScreen();
    expect(app.getPathname()).toBe('/household');
    await act(() => router.back());
    expect(app.getPathname()).toBe('/');
    expect(screen.getByTestId('home')).toBeOnTheScreen();
    expect(await stored()).toEqual({ drafts: 1, records: 0 });
  });

  it('opens the unfinished family at its step after the app was ended', async () => {
    const { phone, app } = await openHome();
    await press('add-household');
    await meetAndAgree();
    await pickPlace(...FIRST_VILLAGE);
    await press('next');
    await enter('field-head_name', HEAD);
    await act(() => jest.advanceTimersByTimeAsync(1000));
    await app.unmount();
    await openHome(phone);
    await press('add-household');
    await press('resume-1');
    expect(screen.getByTestId('step-household')).toBeOnTheScreen();
    expect(screen.getByTestId('field-head_name')).toHaveDisplayValue(HEAD);
  });

  it('lists what is unfinished before it opens a form, which leaves nothing behind', async () => {
    const { phone, app: ended } = await openAtReview();
    await ended.unmount();
    const { app } = await openHome(phone);
    // Home has one button for both.
    await press('add-household');
    expect(app.getPathname()).toBe('/household');
    expect(screen.getAllByTestId(/^draft-/)).toHaveLength(1);
    await press('start-new');
    expect(screen.getByTestId('step-meeting')).toBeOnTheScreen();
    await press('choice-no');
    await press('back');
    await press('add-household');
    expect(screen.getAllByTestId(/^draft-/)).toHaveLength(2);
    expect(within(screen.getByTestId('draft-2')).getByText(HEAD)).toBeOnTheScreen();
    // The phone's own button leaves the list, and takes nothing.
    await act(() => router.back());
    expect(app.getPathname()).toBe('/');
    expect(await stored()).toEqual({ drafts: 2, records: 0 });
    await press('add-household');
    await press('resume-2');
    expect(screen.getByTestId('step-review')).toBeOnTheScreen();
    await press('save');
    await press('add-next');
    // From Saved the next form opens at once: nobody goes through the list for each family.
    expect(screen.getByTestId('step-meeting')).toBeOnTheScreen();
    expect(await stored()).toEqual({ drafts: 2, records: 1 });
    // Each of the six taps was timed until what it opened stood there, and that can be the list.
    await act(() => jest.advanceTimersByTimeAsync(50));
    expect(running.collection.timing.taken().add_household).toHaveLength(6);
  });

  it('takes an unfinished family off the phone when its member says so twice', async () => {
    const { app } = await openAtReview();
    for (let page = 0; page < 7; page += 1) await act(() => router.back());
    await press('add-household');
    await press('discard-1');
    expect(screen.getByTestId('discard-question')).toHaveTextContent(
      new RegExp(`Discard the draft for ${HEAD}\\?`),
    );
    await press('discard');
    // Nothing is unfinished any more, so the new form opens that Add household is for.
    expect(screen.getByTestId('step-meeting')).toBeOnTheScreen();
    await press('back');
    expect(app.getPathname()).toBe('/');
    expect(await stored()).toEqual({ drafts: 0, records: 0 });
  });

  it('opens one form for two quick taps, and none for a link', async () => {
    const { app } = await openHome();
    await act(() => {
      void running.collection.start();
      router.push('/household');
      router.push('/household');
    });
    expect(screen.getAllByTestId('step-meeting')).toHaveLength(1);
    await press('back');
    expect(app.getPathname()).toBe('/');
    await act(() => router.push('/household'));
    expect(app.getPathname()).toBe('/');
    expect(await stored()).toEqual({ drafts: 0, records: 0 });
  });

  it('changes one answer from Review and is back there', async () => {
    await openAtReview();
    expect(screen.getByTestId('review-land')).not.toHaveAccessibleName(/Up to 1 acre/);
    await press('review-land');
    expect(screen.getByTestId('step-household')).toBeOnTheScreen();
    await press('choice-upto_1_acre');
    await tap(screen.getByRole('button', { name: 'Back to review' }));
    expect(screen.getByTestId('review-land')).toHaveAccessibleName(/, Up to 1 acre, Change$/);
    await press('review-at_home');
    await press('choice-no');
    await press('back');
    expect(screen.getByTestId('review-at_home')).toHaveAccessibleName(/, Somewhere else, Change$/);
  });
});

describe('a family that does not agree', () => {
  it('leaves one more in the count of its village, and the member is told so', async () => {
    const { app } = await openHome();
    await press('add-household');
    await press('choice-yes');
    await press('next');
    await answer('consent_count', 'no');
    expect(screen.queryByText(/^May we contact/)).toBeNull();
    await press('next');
    expect(screen.getByText('Nothing about this family will be kept.')).toBeOnTheScreen();
    // The phone knows no village yet, and Confirm waits for one.
    await press('confirm');
    expect(app.getPathname()).toBe('/household');
    await pickPlace(...FIRST_VILLAGE);
    await press('confirm');
    expect(app.getPathname()).toBe('/');
    expect(screen.getByTestId('nothing-stored')).toHaveTextContent(
      'Noted. Nothing about this family was kept.',
    );
    expect(screen.getByText('No families yet')).toBeOnTheScreen();
    expect(await stored()).toEqual({ drafts: 0, records: 0 });
    expect(await records().declinedTally()).toEqual([{ villageId: VILLAGE_ID, count: 1 }]);
    // Home shows no count of them, and what it said goes with the next form.
    await press('add-household');
    await press('back');
    expect(screen.queryByTestId('nothing-stored')).toBeNull();
  });

  it('is met at the notice again after its No was cut off, and nothing else of it is shown', async () => {
    const { phone, app: ended } = await openAtReview();
    await press('review-consent_count');
    await answer('consent_count', 'no');
    await ended.unmount();
    const { app } = await openHome(phone);
    await press('add-household');
    // Whose draft it is stands in the list alone, and it opens on the notice.
    expect(within(screen.getByTestId('draft-1')).getByText('Step 1 of 5')).toBeOnTheScreen();
    await press('resume-1');
    expect(screen.getByTestId('step-consent')).toBeOnTheScreen();
    expect(screen.queryByText(HEAD)).toBeNull();
    await answer('consent_count', 'no');
    await press('next');
    await press('confirm');
    expect(app.getPathname()).toBe('/');
    expect(await stored()).toEqual({ drafts: 0, records: 0 });
    expect(await records().declinedTally()).toEqual([{ villageId: VILLAGE_ID, count: 1 }]);
  });

  it('is asked about on the way out too, when the member goes away by Back', async () => {
    const { app } = await openAtReview();
    await press('review-consent_count');
    await answer('consent_count', 'no');
    // To Review, page by page to the first one, and then to the village.
    for (let page = 0; page < 8; page += 1) await act(() => router.back());
    expect(app.getPathname()).toBe('/household');
    expect(screen.getByTestId('village')).toHaveTextContent('Havalagiri');
    // The phone's own button leads to the notice, as the button of the page does.
    await act(() => router.back());
    expect(screen.getByTestId('step-consent')).toBeOnTheScreen();
    await press('next');
    await press('confirm');
    expect(app.getPathname()).toBe('/');
    expect(screen.getByTestId('nothing-stored')).toBeOnTheScreen();
    expect(await stored()).toEqual({ drafts: 0, records: 0 });
  });
});

describe('a family that may be counted already', () => {
  async function comeToHousehold() {
    await meetAndAgree();
    await pickPlace(...FIRST_VILLAGE);
    await press('next');
  }

  it('is asked about with what the server says of its number, which it is asked once', async () => {
    const { phone, app } = await openHome();
    await press('add-household');
    await comeToHousehold();
    phone.replies = [
      {
        ...{ counted: true, date: '2026-12-22', checks_left: 39 },
        ...{ taluk_id: 'a41a2361-0cc3-4b39-a769-76466f90cf15' },
        ...{ taluk_name_kn: 'ಮೈಸೂರು', taluk_name_en: 'Mysuru' },
      },
    ];
    await aboutTheFamily();
    expect(screen.getByTestId('possible-duplicate')).toBeOnTheScreen();
    expect(screen.getByTestId('counted')).toHaveTextContent(
      'This mobile number is already on a household counted in Mysuru on 22 Dec 2026.',
    );
    // This household alone: the server names no other.
    expect(screen.getAllByTestId(/^record-/)).toHaveLength(1);
    // The phone's own Back leads to the questions, and what the server has said still stands.
    await act(() => router.back());
    expect(screen.getByTestId('step-household')).toBeOnTheScreen();
    await press('next');
    await press('another-family');
    await aboutTheHead();
    await press('save');
    expect(screen.getByTestId('reference')).toHaveTextContent('K7FM-0001');
    expect(await savedContent()).toMatchObject({ answers: { mobile: MOBILE }, flags: [] });
    const [{ repeatKey, body } = { body: {} }] = phone.sent;
    expect(phone.sent.map(({ route }) => route)).toEqual(['/v1/households/already-counted']);
    expect(body).toEqual({ check_id: repeatKey, mobile: MOBILE });
    expect(app.getPathnameWithParams()).toBe('/household');
  });

  it('keeps nobody longer than three seconds where the server does not answer', async () => {
    const { phone } = await openHome();
    await press('add-household');
    await comeToHousehold();
    phone.replies = [new Promise(() => undefined)];
    await aboutTheFamily();
    expect(phone.sent).toHaveLength(1);
    expect(screen.getByTestId('step-household')).toBeOnTheScreen();
    expect(screen.getByTestId('next')).toBeBusy();
    await act(() => jest.advanceTimersByTimeAsync(3000));
    await until(() => screen.queryByTestId('step-members') !== null);
    // Nothing is said of it, and the household is saved like any other.
    await aboutTheHead();
    await press('save');
    expect(await savedContent()).toMatchObject({ answers: { mobile: MOBILE }, flags: [] });
    expect(phone.sent).toHaveLength(1);
  });

  it('is no second form, and the first one stands there to go on with', async () => {
    const { phone, app: ended } = await openHome();
    await press('add-household');
    await comeToHousehold();
    await aboutTheFamily();
    await ended.unmount();
    await openHome(phone);
    await press('add-household');
    await press('start-new');
    await comeToHousehold();
    await aboutTheFamily();
    expect(within(screen.getByTestId('record-2')).getByText('Draft')).toBeOnTheScreen();
    await press('same-family');
    expect(screen.getByTestId('discard-question')).toHaveTextContent(
      new RegExp(`Discard the draft for ${HEAD}\\?`),
    );
    await press('discard');
    expect(screen.getAllByTestId(/^draft-/)).toHaveLength(1);
    await press('resume-1');
    expect(screen.getByTestId('step-members')).toBeOnTheScreen();
    expect(await stored()).toEqual({ drafts: 1, records: 0 });
  });
});

describe('the consent notice', () => {
  it.each(['kn', 'en'] as const)('shows Kannada first when the app speaks %s', async (language) => {
    await act(() => choose({ language }));
    await openHome();
    await press('add-household');
    await press('choice-yes');
    await press('next');
    const lines = screen.getAllByTestId(/^notice-/);
    expect(lines).toHaveLength(language === 'kn' ? 6 : 12);
    lines.forEach((line, at) => {
      expect(line).toHaveTextContent(at < 6 ? /[\u0C80-\u0CFF]/ : /^[ -~]+$/);
      expect(line.props['accessibilityLanguage']).toBe(at < 6 ? 'kn' : 'en');
    });
  });
});

describe('an answer that is missing or wrong', () => {
  it.each([
    ['en', 'This answer is needed.', 'A mobile number has ten digits.'],
    ['kn', 'ಈ ಉತ್ತರ ಬೇಕು.', 'ಮೊಬೈಲ್ ಸಂಖ್ಯೆಯಲ್ಲಿ ಹತ್ತು ಅಂಕಿಗಳು ಇರಬೇಕು.'],
  ] as const)(
    'holds Next, with the reason beside the question, in %s',
    async (language, needed, digits) => {
      await openHome();
      await press('add-household');
      await press('next');
      expect(screen.getByText('This answer is needed.')).toBeOnTheScreen();
      await meetAndAgree();
      await press('next');
      expect(screen.getByText('Choose the place of the family.')).toBeOnTheScreen();
      await pickPlace(...FIRST_VILLAGE);
      await press('next');
      await act(() => choose({ language }));
      await press('next');
      // Two that are chosen and two that are written; nothing beside those that may stay open.
      expect(screen.getAllByText(needed)).toHaveLength(4);
      for (const wrong of [MOBILE.slice(0, 9), `${MOBILE}1`]) {
        await enter('field-mobile', wrong);
        expect(screen.getByText(digits)).toBeOnTheScreen();
        await press('next');
        expect(screen.getByText(digits)).toBeOnTheScreen();
        expect(screen.getByTestId('step-household')).toBeOnTheScreen();
      }
    },
  );
});

describe('a phone in trouble', () => {
  it('warns of little space before the form, once for each, and never stops it', async () => {
    const { phone, app } = await openHome();
    phone.disk.freeBytes = 31_900_000;
    await press('add-household');
    expect(app.getPathname()).toBe('/');
    const sheet = within(screen.getByTestId('low-space'));
    expect(sheet.getByText(/^31 MB is left\. Saved families are safe\./)).toBeOnTheScreen();
    expect(sheet.getAllByRole('button')).toHaveLength(1);
    await tap(sheet.getByRole('button', { name: 'Continue' }));
    expect(app.getPathname()).toBe('/household');
    await answerAll();
    await press('save');
    await press('add-next');
    expect(screen.getByTestId('low-space')).toBeOnTheScreen();
    await press('continue-anyway');
    expect(screen.getByTestId('step-meeting')).toBeOnTheScreen();
  });

  it('says at Save that it is full, and keeps every answer', async () => {
    const { phone } = await openAtReview();
    const [before] = await records().listDrafts();
    phone.disk.fault = (step) => {
      if (/: (INSERT|UPDATE|DELETE)/.test(step)) throw new StorageError(13);
    };
    await press('save');
    expect(screen.getByTestId('state-error')).toHaveTextContent(
      /^This phone is full\.Your answers are kept as a draft\. Free some space and try again\./,
    );
    expect(screen.queryByTestId('save')).toBeNull();
    expect(await records().listDrafts()).toEqual([before]);
    phone.disk.fault = () => undefined;
    await press('retry');
    expect(screen.getByTestId('reference')).toHaveTextContent('K7FM-0001');
  });

  it('says that no form could be opened, and opens it when tried again', async () => {
    const { phone } = await openHome();
    phone.disk.fault = (step) => {
      if (step.includes('INSERT')) throw new StorageError(10);
    };
    await press('add-household');
    expect(screen.getByTestId('state-error')).toHaveTextContent(
      /^Could not start a new family\.Nothing was lost\./,
    );
    phone.disk.fault = () => undefined;
    await press('retry');
    expect(screen.getByTestId('step-meeting')).toHaveTextContent(/Where are you meeting/);
  });

  it('says on Home that the records could not be read, and reads them again', async () => {
    const { app } = await openHome();
    await app.unmount();
    running.store = { ...running.store, check: () => Promise.resolve() };
    const counting = jest.spyOn(records(), 'countByState').mockRejectedValue(new StorageError(10));
    await renderRouter('./app', { initialUrl: '/' });
    expect(screen.getByTestId('home')).toBeOnTheScreen();
    expect(screen.getByTestId('state-error')).toHaveTextContent(
      /^Could not read this phone's records\.Nothing is lost\./,
    );
    counting.mockRestore();
    await press('retry');
    expect(screen.getByText('No families yet')).toBeOnTheScreen();
  });
});
