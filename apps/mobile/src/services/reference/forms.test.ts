/** @jest-environment node */
import { createClient } from '@/network/client';
import { openDefinitions, type HeldDefinitions } from '@/services/form-engine/definitions/store';
import { FakeForms } from '@/services/form-engine/definitions/testing';
import { usableVersion } from '@/services/form-engine/understand';
import { ANNA, BINA, NOW, openStoreOn } from '@/services/record-store/testing';
import { STEPS } from '@/storage/migrations/steps';
import { nodeSha256 } from '@/storage/node';
import { failing, PhoneFolder } from '@/storage/node/phone';

import { createFormsFetch } from './forms';

const STARTED = '2027-03-08T05:46:03Z';

/** Who is signed in on the phone, and their own file. Both change at a sign-in. */
interface Open {
  readonly memberId: string;
  readonly forms: HeldDefinitions;
  close(): Promise<void>;
}

/** Anna's file is open on a phone, and she asks this server through the app's own client. */
async function setUp({ server = new FakeForms(), steps = STEPS } = {}) {
  const phone = new PhoneFolder();
  const openFor = async (memberId: string): Promise<Open> => {
    server.sessions.set(`cca_${memberId}`, memberId);
    const { member } = await openStoreOn(phone, memberId, steps);
    const forms = await openDefinitions({ member, clock: { now: () => NOW }, sha256: nodeSha256 });
    return { memberId, forms, close: () => member.database.close() };
  };
  const now: { open: Open | null; server: FakeForms } = { open: await openFor(ANNA), server };
  const client = createClient({
    ...{ baseUrl: 'https://census.example', appVersion: '0.1.0', appBuild: '1' },
    ...{ platform: 'android', osVersion: '14', newKey: () => 'key' },
    credentials: {
      installId: () => 'install-1',
      accessToken: (memberId) => (memberId === now.open?.memberId ? `cca_${memberId}` : null),
      renew: () => Promise.resolve(null),
    },
    fetch: ((...request: Parameters<FakeForms['fetch']>) =>
      now.server.fetch(...request)) as typeof fetch,
  });
  const forms = now.open?.forms;
  if (forms === undefined) throw new Error('No file is open.');
  const fetchForms = createFormsFetch({
    server: client,
    open: { records: () => now.open, forms: () => now.open?.forms ?? forms },
  });
  return { phone, server, now, openFor, forms, fetchForms };
}
/** Published, and in use. */
function publish(server: FakeForms, ...versions: readonly number[]) {
  for (const versionNo of versions) {
    server.load(versionNo);
    server.publish(versionNo, STARTED);
  }
}
const heldIn = (forms: HeldDefinitions) =>
  forms
    .versions()
    .map(({ versionNo }) => versionNo)
    .sort((a, b) => a - b);
const newFormOn = (forms: HeldDefinitions) => usableVersion(forms, NOW).versionNo;
const sinceIn = ({ asked }: FakeForms) => asked.map(({ since }) => since);

describe('the question for the form', () => {
  it('starts from the last change that is held, in the name of the member', async () => {
    const { server, forms, fetchForms } = await setUp();
    expect(await fetchForms()).toBe('applied');
    expect(await fetchForms()).toBe('nothing_new');
    publish(server, 2);
    expect(await fetchForms()).toBe('applied');
    expect(server.asked).toEqual([0, 2, 2].map((since) => ({ member: ANNA, since })));
    expect(forms.marker()).toBe(4);
    expect(newFormOn(forms)).toBe(2);
  });

  it('goes on until every page is here', async () => {
    const { server, forms, fetchForms } = await setUp();
    publish(server, 2, 3, 4, 5, 6, 7);
    expect(await fetchForms()).toBe('applied');
    // Seven versions with two changes each, five on a page.
    expect(sinceIn(server)).toEqual([0, 10]);
    expect(heldIn(forms)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(newFormOn(forms)).toBe(7);
  });

  it('brings each location rule, also one that changed alone', async () => {
    const { server, forms, fetchForms } = await setUp();
    server.pageSize = 1;
    server.setRule('state', 'try');
    publish(server, 2);
    server.setRule('district', 'required');
    expect(await fetchForms()).toBe('applied');
    // Each on a page of its own, in the order of their last change.
    expect(sinceIn(server)).toEqual([0, 2, 3, 5]);
    expect(Object.fromEntries(forms.locationRules())).toEqual({
      ...{ state: 'try', district: 'required' },
    });
    server.setRule('district', 'off');
    expect(await fetchForms()).toBe('applied');
    expect(forms.locationRules().get('district')).toBe('off');
    expect(await fetchForms()).toBe('nothing_new');
  });

  it('tells what is new also where the last page holds nothing', async () => {
    const { server, forms, fetchForms } = await setUp();
    server.load(2);
    server.testers.add(ANNA);
    server.pageSize = 1;
    // She leaves the test group between two pages.
    server.reply = (page) => {
      server.testers.clear();
      return page;
    };
    expect(await fetchForms()).toBe('applied');
    expect(sinceIn(server)).toEqual([0, 2]);
    expect(heldIn(forms)).toEqual([1]);
  });

  it('keeps the pages that came before the network was lost, and goes on from there', async () => {
    const { server, forms, fetchForms } = await setUp();
    server.pageSize = 1;
    publish(server, 2, 3);
    server.reply = (page) => {
      if (page.marker > 4) throw new TypeError();
      return page;
    };
    expect(await fetchForms()).toBe('failed');
    expect(newFormOn(forms)).toBe(2);
    server.reply = (page) => page;
    expect(await fetchForms()).toBe('applied');
    expect(sinceIn(server)).toEqual([0, 2, 4, 4]);
    expect(newFormOn(forms)).toBe(3);
  });

  it.each<[string, (server: FakeForms) => void]>([
    ['there is no network', (server) => (server.reply = () => Promise.reject(new TypeError()))],
    ['what comes is the page of a hotel', (server) => (server.reply = () => '<html></html>')],
    ['a text is not the one that was sent', (server) => (server.reply = spoiled)],
  ])('leaves the form as it is where %s', async (_what, spoil) => {
    const { server, forms, fetchForms } = await setUp();
    await fetchForms();
    publish(server, 2);
    spoil(server);
    expect(await fetchForms()).toBe('failed');
    expect({ held: heldIn(forms), marker: forms.marker() }).toEqual({ held: [1], marker: 2 });
    server.reply = (page) => page;
    expect(await fetchForms()).toBe('applied');
    expect(heldIn(forms)).toEqual([1, 2]);
  });

  it('leaves the form as it is where the phone is full', async () => {
    const { phone, server, forms, fetchForms } = await setUp();
    publish(server, 2);
    phone.fault = failing(/UPDATE form_state/, 13);
    expect(await fetchForms()).toBe('failed');
    phone.fault = () => undefined;
    expect({ held: heldIn(forms), marker: forms.marker() }).toEqual({ held: [1], marker: 0 });
    expect(await fetchForms()).toBe('applied');
  });
});

/** The first letter of the first Kannada word is another one. */
const spoiled = (page: ReturnType<FakeForms['page']>) => ({
  ...page,
  versions: (page as { versions: { definition_text: string }[] }).versions.map((version) => ({
    ...version,
    definition_text: version.definition_text.replace(/[ಅ-ಹ]/, 'ೞ'),
  })),
});

describe('the phone begins again from the first change', () => {
  it('when the backup of the server was put back, and its numbers are lower', async () => {
    const { server, now, forms, fetchForms } = await setUp();
    now.server = server.restored();
    publish(server, 2, 3);
    const later = now.server;
    now.server = server;
    await fetchForms();
    expect(forms.marker()).toBe(6);

    now.server = later;
    publish(later, 2);
    expect(await fetchForms()).toBe('applied');
    expect(sinceIn(later)).toEqual([6, 0]);
    expect(forms.marker()).toBe(4);
    // Nothing that a form was begun on goes away.
    expect(heldIn(forms)).toEqual([1, 2, 3]);
    expect(await fetchForms()).toBe('nothing_new');
    expect(sinceIn(later)).toEqual([6, 0, 4]);
  });

  it('and has the rules for the location that the server has then, and no other', async () => {
    const { server, now, forms, fetchForms } = await setUp();
    server.setRule('state', 'try');
    server.setRule('district', 'required');
    await fetchForms();
    const rules = () => Object.fromEntries(forms.locationRules());
    expect(rules()).toEqual({ state: 'try', district: 'required' });

    // The backup is from before the district had a rule. The network is lost between two pages.
    now.server = server.restored();
    now.server.pageSize = 1;
    now.server.setRule('state', 'off');
    now.server.reply = (page) => {
      if (page.marker > 2) throw new TypeError();
      return page;
    };
    expect(await fetchForms()).toBe('failed');
    expect(rules()).toEqual({ state: 'try', district: 'required' });
    now.server.reply = (page) => page;
    expect(await fetchForms()).toBe('applied');
    expect(sinceIn(now.server)).toEqual([4, 0, 2, 2]);
    expect(rules()).toEqual({ state: 'off' });
    expect(await fetchForms()).toBe('nothing_new');
    expect(rules()).toEqual({ state: 'off' });
  });

  it('but only once, whatever the server says', async () => {
    const { server, now, forms, fetchForms } = await setUp();
    await fetchForms();
    // It gives the first page, and knows no marker, not even the one on that page.
    const odd = server.restored();
    odd.pageSize = 1;
    publish(odd, 2);
    const { page } = odd;
    odd.page = (member, since) => (since > 0 ? [400, 'bad_marker'] : page.call(odd, member, since));
    now.server = odd;
    expect(await fetchForms()).toBe('failed');
    expect(sinceIn(odd)).toEqual([2, 0, 2]);
    expect(heldIn(forms)).toEqual([1]);
  });

  it('when the member has come into the test group: what was tried out before is new', async () => {
    const { server, forms, fetchForms } = await setUp();
    server.load(2);
    publish(server, 3);
    await fetchForms();
    expect(heldIn(forms)).toEqual([1, 3]);
    server.load(4);
    server.testers.add(ANNA);
    expect(await fetchForms()).toBe('applied');
    expect(sinceIn(server)).toEqual([0, 5, 0]);
    expect(heldIn(forms)).toEqual([1, 2, 3, 4]);
    expect(newFormOn(forms)).toBe(4);
    expect(await fetchForms()).toBe('nothing_new');

    // Who leaves the group is told so by the next answer, and asks for nothing again.
    server.testers.clear();
    expect(await fetchForms()).toBe('nothing_new');
    expect(sinceIn(server)).toEqual([0, 5, 0, 6, 6]);
    expect(newFormOn(forms)).toBe(3);
  });
});

it('ends where the server says that there is more and gives nothing more', async () => {
  const { server, fetchForms } = await setUp();
  await fetchForms();
  server.reply = (page) => ({ ...page, has_more: true });
  expect(await fetchForms()).toBe('failed');
  expect(sinceIn(server)).toEqual([0, 2]);
});

describe('nothing is asked', () => {
  it('where nobody is signed in', async () => {
    const { server, now, fetchForms } = await setUp();
    await now.open?.close();
    now.open = null;
    expect(await fetchForms()).toBe('failed');
    expect(server.asked).toEqual([]);
  });

  it('where the file has no place for another version', async () => {
    const { server, forms, fetchForms } = await setUp({ steps: STEPS.slice(0, 2) });
    expect(forms.canKeep).toBe(false);
    expect(await fetchForms()).toBe('failed');
    expect(server.asked).toEqual([]);
  });
});

it('gives what was asked for one member to nobody else', async () => {
  const { server, now, openFor, forms, fetchForms } = await setUp();
  server.testers.add(ANNA);
  server.load(2);
  let arrive = (): void => undefined;
  const arrived = new Promise<void>((resolve) => (arrive = resolve));
  let answer = (): void => undefined;
  const isAnswered = new Promise<void>((resolve) => (answer = resolve));
  server.reply = async (page) => {
    arrive();
    await isAnswered;
    return page;
  };
  const annas = fetchForms();
  await arrived;
  const bina = await openFor(BINA);
  await now.open?.close();
  now.open = bina;
  server.reply = (page) => page;
  answer();
  expect(await annas).toBe('failed');
  expect(heldIn(forms)).toEqual([1]);
  expect(await fetchForms()).toBe('applied');
  expect(server.asked).toEqual([
    { member: ANNA, since: 0 },
    { member: BINA, since: 0 },
  ]);
  expect(heldIn(bina.forms)).toEqual([1]);
  expect(bina.forms.inTestGroup()).toBe(false);
});
