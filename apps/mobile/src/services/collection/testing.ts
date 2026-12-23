import type { StoredVersion } from '@/services/form-engine';
import { VERSION_1 } from '@/services/form-engine/testing';
import { list } from '@/services/places';
import type { RecordStore } from '@/services/record-store/store';
import { ANNA, NOW, openStoreOn, syntheticHouseholds } from '@/services/record-store/testing';
import type { Answers, Place, RecordContent } from '@/services/record-store/types';
import { nodeRandom } from '@/storage/node';
import type { PhoneFolder } from '@/storage/node/phone';

import { createCollection } from './flow';
import type { Page } from './pages';
import { whoCanAnswer } from './people';
import { createTiming } from './timing';
import type { Collection } from './types';

/** For the tests of this service and of those above it. The first or last place on every level. */
export function placeAt(end: 0 | -1): Place {
  const inside = (level: Parameters<typeof list>[0], parent: string | null) =>
    list(level, parent).at(end)?.id ?? '';
  const district = inside('district', null);
  const taluk = inside('taluk', district);
  const hobli = inside('hobli', taluk);
  return {
    district_id: district,
    taluk_id: taluk,
    hobli_id: hobli,
    village_id: inside('village', hobli),
  };
}
export const HERE = placeAt(0);
export const THERE = placeAt(-1);

/** An app on this phone, with one member's file open. The test may change its world as it runs. */
export async function appOn(phone: PhoneFolder, memberId = ANNA) {
  const world = {
    store: null as RecordStore | null,
    now: NOW,
    versions: [
      {
        versionNo: 1,
        status: 'published',
        startsAt: '2027-01-01T00:00:00Z',
        definition: VERSION_1,
      },
    ] as StoredVersion[],
    /** Whether new forms are begun on a version that is only tried out. */
    isInTestGroup: false,
    /** The mobile numbers that other households of this phone have. */
    mobiles: new Set<string>(),
  };
  const clock = { now: () => world.now };
  const { store } = await openStoreOn(phone, memberId, undefined, clock);
  world.store = store;
  let ticks = 0;
  const flow = createCollection({
    records: () => world.store,
    forms: () => ({
      versions: () =>
        world.versions.filter(({ status }) => status !== 'testing' || world.isInTestGroup),
      get: (versionNo) => world.versions.find((held) => held.versionNo === versionNo) ?? null,
    }),
    freeBytes: () => phone.freeBytes,
    clock,
    random: nodeRandom,
    timing: createTiming(() => (ticks += 5)),
    lookups: { isOnThisPhone: (mobile) => world.mobiles.has(mobile) },
  });
  return { store, flow, world };
}
export type App = Awaited<ReturnType<typeof appOn>>;

export interface Family {
  readonly household: Answers;
  /** Each as their card asks for them. The first one is the head. */
  readonly people: readonly Answers[];
}

const ADULT = { marital_status: 'married', education: 'sslc', work: 'own_farm' };
/** The gender stands only where the relation does not say it: the form chooses it for the others. */
const PEOPLE: readonly Answers[] = [
  { gender: 'male', birth: { age: 52 }, ...ADULT },
  { relation: 'spouse', gender: 'female', birth: { age: 47 }, ...ADULT, work: 'home' },
  { relation: 'daughter', birth: { age: 22 }, ...ADULT, studying: 'no', own_mobile: '0123456789' },
  { relation: 'son', birth: { birth_date: '2012-06-01' }, education: 'primary', studying: 'yes' },
  { relation: 'mother', birth: { age: 74 }, ...ADULT, marital_status: 'widowed' },
];
const SCHOOLCHILD = { study_class: 'class_09' };
const SMALL_CHILD = { relation: 'grandson', birth: { age: 2 } };

interface Said {
  readonly names: readonly string[];
  readonly mobile: string;
}
let said: Said | null = null;
/** From the generator, at the first use: a process that a test kills has nobody to make up. */
function whatFamiliesSay(): Said {
  const families = syntheticHouseholds(12);
  const names = families.flatMap(({ members }) => members.map(({ name_kn: name }) => name));
  return { names: [...new Set(names)], mobile: families[0]?.mobile ?? '' };
}

/** A made-up family of so many, with every answer that version 1 of the form must have. */
export function familyOf(size: number): Family {
  said ??= whatFamiliesSay();
  const { names, mobile } = said;
  return {
    household: {
      sub_community: 'sc04',
      head_name: names[0] ?? '',
      mobile,
      ration_card: 'bpl',
    },
    people: Array.from({ length: size }, (_, at) => ({
      ...(at === 0 ? {} : { name: names[at] ?? '' }),
      ...(PEOPLE[at] ?? SMALL_CHILD),
      ...(PEOPLE[at]?.['studying'] === 'yes' ? SCHOOLCHILD : {}),
    })),
  };
}

/** Every answer of one person goes to their card. */
export function answerFor(flow: Collection, id: string, answers: Answers): void {
  for (const [code, answer] of Object.entries(answers)) flow.answer(code, answer, id);
}

const FILL: Readonly<Record<Page, (flow: Collection, family: Family) => void>> = {
  meeting: (flow) => flow.meetAt('yes'),
  consent(flow) {
    flow.answer('consent_count', 'yes');
    flow.answer('consent_contact', 'no');
  },
  place(flow) {
    if (flow.state().place === null) flow.choosePlace(HERE);
  },
  household(flow, { household }) {
    for (const [code, answer] of Object.entries(household)) flow.answer(code, answer);
  },
  added: () => undefined,
  members(flow, { people }) {
    flow.setPeople(people.length);
    flow.state().persons.forEach(({ id }, at) => answerFor(flow, id, people[at] ?? {}));
  },
  /** The head stands there already, or everyone where nobody is 18. */
  respondent(flow) {
    const { answers, persons, today } = flow.state();
    if (answers['respondent'] !== null) return;
    flow.answer('respondent', whoCanAnswer(persons, today)[0]?.id ?? null);
  },
  review: () => undefined,
};

/** The answers of a family to what the page asks. */
export const fillPage = (flow: Collection, family = familyOf(5)): void =>
  FILL[flow.state().page](flow, family);

/** Add household, and where households are unfinished the newest of them. */
export async function openNewest(flow: Collection): Promise<void> {
  await flow.start();
  const [newest] = flow.state().drafts;
  if (newest !== undefined) await flow.resume(newest.id);
}

/** From wherever the form stands up to a page. */
export async function fillUpTo({ flow }: App, until: Page, family = familyOf(5)): Promise<void> {
  await openNewest(flow);
  while (flow.state().page !== until) {
    const { page } = flow.state();
    fillPage(flow, family);
    await flow.next();
    if (flow.state().page === page) {
      throw new Error(`The form stays at ${page}: ${JSON.stringify(problemsOf(flow))}`);
    }
  }
}

/** What Next or Save found: the question, the person and the code. */
export const problemsOf = (flow: Collection) =>
  flow.state().problems.map(({ question, person, code }) => [question, person, code]);

/** What the bytes of a saved household say. */
export async function contentOf(store: RecordStore, recordId: string): Promise<RecordContent> {
  const revision = await store.readRevision(recordId, 1);
  if (revision === null) throw new Error('There is no such record.');
  return JSON.parse(new TextDecoder().decode(revision.bytes)) as RecordContent;
}
/** Of the household that was saved last. */
export async function lastSaved(store: RecordStore): Promise<RecordContent> {
  const records = await store.listRecords();
  const newest = [...records].sort((a, b) => (a.reference < b.reference ? 1 : -1))[0];
  return contentOf(store, newest?.id ?? '');
}

/** Everything that was begun has been done. */
export async function quiet(): Promise<void> {
  for (let turn = 0; turn < 20; turn += 1) await new Promise(setImmediate);
}
