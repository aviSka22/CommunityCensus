import { act, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import { fillForm, givenHousehold } from '@/dev/fill/fill-form';
import { ANNA, BELA, Phone } from '@/dev/phone';
import { choose } from '@/dev/render';
import { censusFor, loadPages, openApp, running, signInOn, until } from '@/dev/whole-app';
import { FakeForms, pageOf } from '@/services/form-engine/definitions/testing';
import { usableVersion } from '@/services/form-engine/understand';
import { saveAny } from '@/services/record-store/testing';

const mockWhole = () => jest.requireActual<typeof import('@/dev/whole-app')>('@/dev/whole-app');
jest.mock('@/services/auth', () => mockWhole().auth);
jest.mock('@/services/local-store', () => mockWhole().localStore);
jest.mock('@/services/collection/app-form', () => mockWhole().appForm);
jest.mock('@/services/places/app-places', () => mockWhole().appPlaces);
jest.mock('@/services/sending', () => mockWhole().sending);
jest.mock('expo-network', () => mockWhole().network);
// What needs a phone. The lines about the form are the real ones.
jest.mock('@/dev/self-check/toolchain/phone-parts', () => ({ phoneParts: {} }));
jest.mock('@/dev/self-check/toolchain/checks', () => ({
  ...jest.requireActual<object>('@/dev/self-check/toolchain/checks'),
  runToolchainChecks: () => Promise.resolve([]),
}));

const ANNA_ID = '5f0c9b52-8a6b-4f3e-9d0f-2f6f3f0a1b01';
const BELA_ID = '8e4d2c71-3b5a-4c6d-8e9f-0a1b2c3d4e02';

/** A phone on which this member has signed in, and which asks this server for the form. */
async function phoneOf(member: string, mobile: string, server: FakeForms) {
  server.sessions.set(`cca_${member}`, member);
  const phone = await signInOn(new Phone(), member, mobile, { device_id: member });
  phone.reference.forms = server;
  censusFor(phone, member);
  // The answer comes when Home is long on the screen.
  server.reply = (page) => new Promise((answer) => setTimeout(() => answer(page), 1000));
  return phone;
}
/** Until the phone holds all that the server has for the member. */
const hasCome = (server: FakeForms, member: string) =>
  until(() => {
    const forms = running.store.forms();
    const { versions, location_rules, test_group } = pageOf(server, member, forms.marker());
    const missing = versions.length + location_rules.length;
    return missing === 0 && test_group === forms.inTestGroup();
  });
/**
 * The app is opened once. Then a new form is begun on this version, and the self-check screen names
 * all that the phone holds.
 */
async function openOnce(
  phone: Phone,
  server: FakeForms,
  { member, held, newForm }: { member: string; held: string; newForm: number },
) {
  await openApp(phone);
  await hasCome(server, member);
  expect(usableVersion(running.store.forms(), new Date()).versionNo).toBe(newForm);
  await act(() => router.navigate('/self-check'));
  expect(await screen.findByTestId('check-forms-held')).toHaveTextContent(
    `Form versions on this phone: ${held}`,
  );
}

loadPages('(dev)/_layout.tsx', '(dev)/self-check.tsx');
beforeEach(() => act(() => choose({ language: 'en', languageChosen: 'yes' })));

it('brings a version that is tried out to the test group in one opening', async () => {
  const server = new FakeForms();
  server.load(2);
  server.testers.add(ANNA_ID);
  const phone = await phoneOf(ANNA_ID, ANNA, server);
  const annas = { member: ANNA_ID, held: '1 published, 2 testing', newForm: 2 };
  await openOnce(phone, server, annas);
  expect(server.asked).toEqual([{ member: ANNA_ID, since: 0 }]);
});

it('brings it to another member in one opening when it is published, and not before', async () => {
  const server = new FakeForms();
  server.load(2);
  server.testers.add(ANNA_ID);
  const phone = await phoneOf(BELA_ID, BELA, server);
  await openOnce(phone, server, { member: BELA_ID, held: '1 published', newForm: 1 });
  server.publish(2, '2026-12-02T00:00:00Z');
  const published = { member: BELA_ID, held: '1 published, 2 published', newForm: 2 };
  await openOnce(phone, server, published);
  expect(server.asked).toEqual([0, 2].map((since) => ({ member: BELA_ID, since })));
});

it('sends the household that waits before it asks for the form', async () => {
  const forms = new FakeForms();
  const phone = await phoneOf(ANNA_ID, ANNA, forms);
  const store = running.store.records();
  if (store === null) throw new Error('No store is open.');
  await saveAny(store);
  const census = censusFor(phone, ANNA_ID);
  const asked: string[] = [];
  census.leaving = () => {
    const what = census.checkins.length === 0 ? 'households' : 'check-in';
    asked.push(`${what}: ${forms.asked.length}`);
  };
  forms.reply = (page) => {
    asked.push(`form: ${census.stored.size}`);
    return page;
  };
  await openApp(phone, '/', census.keys);
  await hasCome(forms, ANNA_ID);
  expect(asked).toEqual(['households: 0', 'check-in: 0', 'form: 1']);
  expect(await running.store.records()?.countWaiting()).toBe(0);
});

it('brings the location rule of a district in one opening, and the others keep theirs', async () => {
  const server = new FakeForms();
  const phone = await phoneOf(ANNA_ID, ANNA, server);
  const inMysuru = givenHousehold(0);
  let entered = 0;
  /** The rule that a new household of this village stands under when Save is tapped. */
  async function savedIn(villageId: string) {
    const { collection, places } = running;
    const { place, ...family } = givenHousehold(entered);
    entered += 1;
    const household = { ...family, place: { ...place, village_id: villageId } };
    await act(() => fillForm(collection, places, household));
    const rule = collection.state().location?.rule;
    await act(() => collection.save());
    const { stage, isAskedWhy } = collection.state();
    await act(() => collection.close());
    return { stage, isAskedWhy, rule };
  }
  await openApp(phone);
  await hasCome(server, ANNA_ID);
  const { places } = running;
  const [there] = (await places.search('Bengaluru Urban', { level: 'district', language: 'en' }))
    .places;
  const inside = { level: 'village', language: 'en', within: there?.id ?? '' } as const;
  const [elsewhere] = (await places.search('', inside)).places;
  if (elsewhere === undefined) throw new Error('The list has no village there.');
  const tried = { stage: 'saved', isAskedWhy: false, rule: 'try' };
  expect(await savedIn(inMysuru.place.village_id)).toEqual(tried);

  server.setRule(inMysuru.place.district_id, 'required');
  await openApp(phone);
  await hasCome(server, ANNA_ID);
  expect(await savedIn(elsewhere.id)).toEqual(tried);
  expect(await savedIn(inMysuru.place.village_id)).toEqual({
    ...{ stage: 'form', isAskedWhy: true, rule: 'required' },
  });
  expect(server.asked.map(({ since }) => since)).toEqual([0, 2]);
});
