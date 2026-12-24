/** @jest-environment node */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  ANNA,
  fillIn,
  NOW,
  openStoreOn,
  syntheticHouseholds,
} from '@/services/record-store/testing';
import type { OpenMember } from '@/storage/member-files';
import { STEPS } from '@/storage/migrations/steps';
import { nodeSha256 } from '@/storage/node';
import { failing, PhoneFolder } from '@/storage/node/phone';

import { understands, usableVersion } from '../understand';

import { BUNDLED } from './bundled';
import { APP_FORM_ONLY, openDefinitions, type HeldDefinitions } from './store';
import { FakeForms, formText, pageOf, sha256Of } from './testing';

const STARTED = '2027-03-08T05:46:03Z';
const LATER = '2027-03-08T05:46:04Z';
const A_DISTRICT = '00000001-0000-4000-8000-000000000001';

const openForms = (member: OpenMember) =>
  openDefinitions({ member, clock: { now: () => NOW }, sha256: nodeSha256 });
/** The app is started on this phone, and Anna's file is open. */
async function start(phone: PhoneFolder, steps = STEPS) {
  const opened = await openStoreOn(phone, ANNA, steps);
  return { ...opened, forms: await openForms(opened.member) };
}
const rowsIn = async ({ database }: OpenMember) => ({
  versions: await database.all<Record<string, unknown>>(
    'SELECT * FROM form_definition ORDER BY version_no',
  ),
  state: await database.all('SELECT marker, test_group FROM form_state'),
  rules: await database.all('SELECT * FROM location_rule ORDER BY area_id'),
});
/** What a new form is begun on, and everything that is held. */
const seen = (forms: HeldDefinitions) => ({
  new: usableVersion(forms, NOW).versionNo,
  marker: forms.marker(),
  held: Object.fromEntries(forms.versions().map((one) => [one.versionNo, one.status])),
});
/** The app is started again. It finds in the file all that it held before. */
async function startAgain(
  phone: PhoneFolder,
  { member, forms }: Awaited<ReturnType<typeof start>>,
) {
  await member.database.close();
  const later = await start(phone);
  expect(later.forms.versions()).toEqual(forms.versions());
  expect(later.forms.inTestGroup()).toBe(forms.inTestGroup());
  expect(later.forms.locationRules()).toEqual(forms.locationRules());
  expect(seen(later.forms)).toEqual(seen(forms));
  for (const { definition_text, definition_hash } of (await rowsIn(later.member)).versions) {
    expect(sha256Of(String(definition_text))).toBe(definition_hash);
  }
  return later;
}
/** Every page that the server has for Anna, from where the phone stands. */
async function fetchAll(forms: HeldDefinitions, server: FakeForms) {
  for (let pages = 0; pages < 100; pages += 1) {
    const since = forms.marker();
    const page = pageOf(server, ANNA, since);
    await forms.apply(page, since);
    if (!page.has_more) return;
  }
  throw new Error('The phone does not get to the last page.');
}
const [household] = syntheticHouseholds(1);
if (household === undefined) throw new Error('No household was made.');

describe('the version that comes with the app', () => {
  it('is the form file, character for character', () => {
    const file = readFileSync(
      join(__dirname, '../../../../../../data/reference/forms/form-v0001.json'),
      'utf8',
    );
    // `tools/phone/bundled-form form-v0001.json` writes it.
    expect(BUNDLED).toEqual({ versionNo: 1, hash: sha256Of(file), text: file });
    expect(understands(JSON.parse(BUNDLED.text))).toBe(true);
  });

  it('is written into a new file, and once only', async () => {
    const phone = new PhoneFolder();
    const { member, forms } = await start(phone);
    expect(seen(forms)).toEqual({ new: 1, marker: 0, held: { 1: 'published' } });
    const { versions, state } = await rowsIn(member);
    expect(versions).toEqual([
      {
        ...{ version_no: 1, status: 'published', starts_at: null, change_seq: 0, fetched_at: null },
        ...{ definition_text: BUNDLED.text, definition_hash: BUNDLED.hash },
      },
    ]);
    expect(state).toEqual([{ marker: 0, test_group: 0 }]);
    await member.database.close();

    const steps: string[] = [];
    const again = await openStoreOn(phone);
    phone.fault = (step) => void steps.push(step);
    expect(seen(await openForms(again.member))).toEqual(seen(forms));
    expect(steps.filter((step) => !/: SELECT/.test(step))).toEqual([]);
  });

  it('comes into a file from before there were versions, and its draft goes on', async () => {
    for (const before of [1, 2]) {
      const phone = new PhoneFolder();
      const { member, store } = await openStoreOn(phone, ANNA, STEPS.slice(0, before));
      const { draftId } = await fillIn(store, household);
      await member.database.close();
      const { store: later, forms } = await start(phone);
      const draft = await later.getDraft(draftId);
      expect(understands(forms.get(draft?.formVersion ?? 0)?.definition)).toBe(true);
      expect(seen(forms).new).toBe(1);
    }
  });

  it('is there for a new form where the file could not be changed, and nothing else is kept', async () => {
    const phone = new PhoneFolder();
    await (await openStoreOn(phone, ANNA, STEPS.slice(0, 2))).member.database.close();
    phone.fault = failing(/CREATE TABLE form_definition/);
    const { member, store, forms } = await start(phone);
    phone.fault = () => undefined;
    expect(member.structure).toBe(2);
    expect(forms.canKeep).toBe(false);
    expect(seen(forms)).toEqual({ new: 1, marker: 0, held: { 1: 'published' } });
    await expect(forms.apply(pageOf(new FakeForms(), ANNA, 0), 0)).rejects.toThrow('no place');
    const { draftId, final } = await fillIn(store, household);
    await store.save(draftId, final);
    await member.database.close();

    const later = await start(phone);
    expect(later.forms.canKeep).toBe(true);
    expect(await later.store.countWaiting()).toBe(1);
  });

  it('is there on a full phone too, and is written when there is room again', async () => {
    const phone = new PhoneFolder();
    const { member } = await openStoreOn(phone);
    phone.fault = failing(/INSERT INTO form_definition/, 13);
    const forms = await openForms(member);
    phone.fault = () => undefined;
    expect(seen(forms)).toEqual({ new: 1, marker: 0, held: { 1: 'published' } });
    expect(forms.canKeep).toBe(true);
    expect((await rowsIn(member)).versions).toEqual([]);
    await openForms(member);
    expect((await rowsIn(member)).versions).toHaveLength(1);
  });

  it('is there when what the file holds cannot be read', async () => {
    const phone = new PhoneFolder();
    const { member } = await openStoreOn(phone);
    for (const table of [/FROM form_definition/, /FROM form_state/]) {
      phone.fault = failing(table);
      expect(seen(await openForms(member))).toEqual(seen(APP_FORM_ONLY));
    }
  });
});

describe('a page from the server', () => {
  it('is kept as it was sent, with its marker, and is there at the next start', async () => {
    const phone = new PhoneFolder();
    const app = await start(phone);
    const { member, forms } = app;
    const server = new FakeForms();
    server.load(2);
    server.publish(2, STARTED);
    server.load(3);
    server.publish(3, LATER);
    const page = pageOf(server, ANNA, 0);
    await forms.apply(page, 0);
    expect(seen(forms)).toEqual({
      ...{ new: 2, marker: 6 },
      held: { 1: 'published', 2: 'published', 3: 'published' },
    });
    const { versions, state } = await rowsIn(member);
    expect(versions).toEqual(
      page.versions.map((sent) => ({ ...sent, fetched_at: '2027-03-08T05:46:03Z' })),
    );
    expect(state).toEqual([{ marker: 6, test_group: 0 }]);
    await startAgain(phone, app);
  });

  it('writes nothing where the server has nothing new', async () => {
    const phone = new PhoneFolder();
    const { forms } = await start(phone);
    const server = new FakeForms();
    await fetchAll(forms, server);
    const steps: string[] = [];
    phone.fault = (step) => void steps.push(step);
    await fetchAll(forms, server);
    expect(steps).toEqual([]);
  });

  it('is not used at all when one text is not what its hash says', async () => {
    const phone = new PhoneFolder();
    const { member, forms } = await start(phone);
    const server = new FakeForms();
    await fetchAll(forms, server);
    const before = { held: seen(forms), rows: await rowsIn(member) };
    server.load(2);
    server.publish(2, STARTED);
    server.load(3);
    server.publish(3, STARTED);
    const since = forms.marker();
    const page = pageOf(server, ANNA, since);
    const [second, third] = page.versions;
    if (second === undefined || third === undefined) throw new Error('Two versions are sent.');
    const texts = [
      // A space more, a letter in another form, and nothing at all.
      `${third.definition_text} `,
      third.definition_text.replace('Own mobile number', 'Own mobile nümber'),
      '',
    ];
    for (const text of texts) {
      const spoiled = { ...page, versions: [second, { ...third, definition_text: text }] };
      await expect(forms.apply(spoiled, since)).rejects.toThrow('Version 3 of the form');
      expect({ held: seen(forms), rows: await rowsIn(member) }).toEqual(before);
    }
    await forms.apply(page, since);
    expect(seen(forms).new).toBe(3);
  });

  it.each([
    ['the second version cannot be written', /INSERT INTO form_definition/],
    ['the location rules cannot be taken out', /DELETE FROM location_rule/],
    ['a location rule cannot be written', /INSERT INTO location_rule/],
    ['the marker cannot be written', /UPDATE form_state/],
    ['the phone is full at the end', /COMMIT/],
  ])('leaves everything as it was when %s', async (_what, step) => {
    const phone = new PhoneFolder();
    const { member, forms } = await start(phone);
    const server = new FakeForms();
    server.load(2);
    server.publish(2, STARTED);
    server.setRule(A_DISTRICT, 'required');
    const now = async () => ({
      ...{ held: seen(forms), rules: forms.locationRules() },
      rows: await rowsIn(member),
    });
    const before = await now();
    let writes = 0;
    phone.fault = (now) => {
      if (step.test(now) && (step.source !== 'INSERT INTO form_definition' || ++writes === 2)) {
        failing(step, 13)(now);
      }
    };
    await expect(forms.apply(pageOf(server, ANNA, 0), 0)).rejects.toThrow('storage full');
    phone.fault = () => undefined;
    expect(await now()).toEqual(before);
    await fetchAll(forms, server);
    expect(seen(forms).new).toBe(2);
    expect(forms.locationRules()).toEqual(new Map([[A_DISTRICT, 'required']]));
  });

  it('is there whole or not at all, wherever the app is killed between two of them', async () => {
    const phone = new PhoneFolder();
    const server = new FakeForms();
    server.pageSize = 2;
    for (const versionNo of [2, 3]) {
      server.load(versionNo);
      server.publish(versionNo, STARTED);
    }
    server.setRule(A_DISTRICT, 'required');
    const first = await start(phone);
    const whole = [seen(first.forms)];
    const { marker } = pageOf(server, ANNA, 0);
    await first.member.database.close();

    const found = new Set<string>();
    let kills = 0;
    // Every phone is killed one step later than the one before.
    for (let at = 1; ; at += 1) {
      const other = phone.twin();
      const { forms, member } = await start(other);
      let step = 0;
      other.fault = () => {
        step += 1;
        if (step === at) other.kill();
      };
      await fetchAll(forms, server).catch(() => undefined);
      other.fault = () => undefined;
      if (step < at) {
        // Nothing was in its way.
        whole.push(seen(forms));
        await member.database.close();
        break;
      }
      kills += 1;
      const later = await start(other);
      found.add(JSON.stringify(seen(later.forms)));
      // The rule is on the last page, beside the last version.
      expect(later.forms.locationRules().size).toBe(seen(later.forms).marker === 7 ? 1 : 0);
      await fetchAll(later.forms, server);
      expect(seen(later.forms)).toMatchObject({ new: 3, marker: 7 });
      expect(later.forms.locationRules().get(A_DISTRICT)).toBe('required');
      await later.member.database.close();
    }
    const between = {
      ...{ new: 2, marker },
      held: { 1: 'published', 2: 'published' },
    };
    expect([...found].map((one) => JSON.parse(one) as unknown)).toEqual([whole[0], between]);
    expect(whole[1]).toMatchObject({ new: 3, marker: 7 });
    // Two transactions, each with a BEGIN, two versions or a version and a rule, the end of the
    // rules that stood there, the marker and a COMMIT.
    expect(kills).toBe(12);
  });

  it('changes what is known of a version, and takes none away', async () => {
    const phone = new PhoneFolder();
    const app = await start(phone);
    const { forms } = app;
    const server = new FakeForms();
    server.load(2);
    server.publish(2, STARTED);
    await fetchAll(forms, server);
    expect(seen(forms)).toMatchObject({ new: 2, held: { 1: 'published', 2: 'published' } });
    const { definition } = forms.get(2) ?? {};
    server.withdraw(2);
    await fetchAll(forms, server);
    // It is not chosen for a new form, and the form that was begun on it still has it.
    expect(seen(forms)).toMatchObject({ new: 1, held: { 1: 'published', 2: 'withdrawn' } });
    expect(forms.get(2)).toEqual({
      ...{ versionNo: 2, status: 'withdrawn', startsAt: STARTED },
      definition,
    });
    expect(forms.get(3)).toBeNull();
    await startAgain(phone, app);
  });

  it('brings the text that goes with the number now, after the server was put back', async () => {
    const phone = new PhoneFolder();
    const app = await start(phone);
    const server = new FakeForms();
    server.load(2);
    server.publish(2, STARTED);
    await fetchAll(app.forms, server);
    const { definition: before } = app.forms.get(2) ?? {};
    const restored = server.restored();
    const corrected = formText(2).replace('Own mobile number', 'Mobile number');
    restored.load(2, corrected);
    restored.publish(2, STARTED);
    await app.forms.apply(pageOf(restored, ANNA, 0), 0);
    expect(app.forms.get(2)?.definition).toEqual(JSON.parse(corrected));
    expect(before).not.toEqual(JSON.parse(corrected));
    await startAgain(phone, app);
  });

  it('may hold a form that this build cannot read, which keeps nobody from collecting', async () => {
    const { forms } = await start(new PhoneFolder());
    const server = new FakeForms();
    server.load(2, 'no JSON at all');
    server.publish(2, STARTED);
    server.load(3, formText(3).replace('"format": 1', '"format": 2'));
    server.publish(3, STARTED);
    await fetchAll(forms, server);
    expect(seen(forms)).toEqual({
      ...{ new: 1, marker: 6 },
      held: { 1: 'published', 2: 'published', 3: 'published' },
    });
  });
});

describe('the location rules', () => {
  const [STATE, HERE, THERE] = ['state', A_DISTRICT, 'another district'];

  it('come with the versions, and one that changes later leaves the others as they are', async () => {
    const phone = new PhoneFolder();
    const app = await start(phone);
    const { forms } = app;
    expect(forms.locationRules()).toEqual(new Map());
    const server = new FakeForms();
    server.setRule(STATE, 'try');
    server.setRule(HERE, 'required');
    server.setRule(THERE, 'off');
    await fetchAll(forms, server);
    expect(Object.fromEntries(forms.locationRules())).toEqual({
      ...{ [STATE]: 'try', [HERE]: 'required', [THERE]: 'off' },
    });
    const later = await startAgain(phone, app);

    server.setRule(HERE, 'off');
    await fetchAll(later.forms, server);
    expect(Object.fromEntries(later.forms.locationRules())).toEqual({
      ...{ [STATE]: 'try', [HERE]: 'off', [THERE]: 'off' },
    });
    expect((await rowsIn(later.member)).rules).toContainEqual({
      ...{ area_id: HERE, rule: 'off', change_seq: 6 },
    });
    expect(later.forms.marker()).toBe(6);
    await startAgain(phone, later);
  });

  it('are those of the server alone, once the phone has begun again and has every page', async () => {
    const phone = new PhoneFolder();
    const app = await start(phone);
    const server = new FakeForms();
    server.setRule(STATE, 'try');
    server.setRule(HERE, 'required');
    server.setRule(THERE, 'off');
    await fetchAll(app.forms, server);
    const restored = server.restored();
    restored.pageSize = 2;
    restored.setRule(THERE, 'required');
    restored.setRule(STATE, 'off');
    // The first page has no word of the state and of the first district, whose rules go on.
    await app.forms.apply(pageOf(restored, ANNA, 0), 0);
    const between = { [STATE]: 'try', [HERE]: 'required', [THERE]: 'required' };
    expect(Object.fromEntries(app.forms.locationRules())).toEqual(between);
    // The app is closed between two pages, and the pages go on where they stopped.
    const later = await startAgain(phone, app);
    expect(Object.fromEntries(later.forms.locationRules())).toEqual(between);
    expect(later.forms.marker()).toBe(3);
    await fetchAll(later.forms, restored);
    const after = { [STATE]: 'off', [THERE]: 'required' };
    expect(Object.fromEntries(later.forms.locationRules())).toEqual(after);
    expect((await rowsIn(later.member)).rules).toHaveLength(2);
    await startAgain(phone, later);
  });

  it('that are gone from the server go also where its last page has nothing on it', async () => {
    const { forms, member } = await start(new PhoneFolder());
    const server = new FakeForms();
    server.setRule(HERE, 'required');
    await fetchAll(forms, server);
    const page = pageOf(server.restored(), ANNA, 0);
    await forms.apply({ ...page, has_more: true }, 0);
    expect(forms.locationRules().get(HERE)).toBe('required');
    await forms.apply({ ...page, versions: [] }, page.marker);
    expect(forms.locationRules()).toEqual(new Map());
    expect((await rowsIn(member)).rules).toEqual([]);
  });

  it('are asked for again by an app that has a place for them, after one that had none', async () => {
    const phone = new PhoneFolder();
    const before = await start(phone, STEPS.slice(0, 5));
    const server = new FakeForms();
    server.setRule(STATE, 'off');
    await fetchAll(before.forms, server);
    // They hold while this app is open, and its marker is past them.
    expect(before.forms.locationRules()).toEqual(new Map([[STATE, 'off']]));
    expect(before.forms.marker()).toBe(3);
    await before.member.database.close();

    const { forms } = await start(phone);
    expect(forms.locationRules()).toEqual(new Map());
    expect(seen(forms)).toEqual({ new: 1, marker: 0, held: { 1: 'published' } });
    await fetchAll(forms, server);
    expect(forms.locationRules()).toEqual(new Map([[STATE, 'off']]));
  });
});

describe('a version that is only tried out', () => {
  it('is used at once in the test group, and by nobody who has left it', async () => {
    const phone = new PhoneFolder();
    const first = await start(phone);
    const server = new FakeForms();
    server.load(2);
    server.testers.add(ANNA);
    await fetchAll(first.forms, server);
    expect(first.forms.inTestGroup()).toBe(true);
    expect(seen(first.forms)).toMatchObject({ new: 2, held: { 1: 'published', 2: 'testing' } });

    const second = await startAgain(phone, first);
    server.testers.clear();
    await fetchAll(second.forms, server);
    expect(second.forms.inTestGroup()).toBe(false);
    expect(seen(second.forms)).toMatchObject({ new: 1, held: { 1: 'published' } });
    // What was begun on it is finished on it.
    const { forms } = await startAgain(phone, second);
    expect(understands(forms.get(2)?.definition)).toBe(true);
  });
});

it('a form that was begun on version 1 says so in its bytes, after version 2 has started', async () => {
  const phone = new PhoneFolder();
  const { member, store, forms } = await start(phone);
  const { draftId, final } = await fillIn(store, household);
  const server = new FakeForms();
  server.load(2);
  server.publish(2, STARTED);
  await fetchAll(forms, server);
  await member.database.close();

  const later = await start(phone);
  expect(usableVersion(later.forms, NOW).versionNo).toBe(2);
  const draft = await later.store.getDraft(draftId);
  expect(understands(later.forms.get(draft?.formVersion ?? 0)?.definition)).toBe(true);
  const { bytes, formVersion } = await later.store.save(draftId, final);
  const saved = JSON.parse(new TextDecoder().decode(bytes)) as { form_version: number };
  expect([saved.form_version, formVersion]).toEqual([1, 1]);
});
