/** @jest-environment node */
import { currentName } from '@/storage/member-files';
import { STEPS } from '@/storage/migrations/steps';
import { Killed, PhoneFolder } from '@/storage/node/phone';
import { StorageError } from '@/storage/ports';

import type { RecordStore } from './store';
import { ANNA, chance, finalOf, foundIn, NOW, openStoreOn, PLACE } from './testing';
import { RecordStoreError } from './trouble';
import type { Answer, Draft, DraftLocation, YesOrNo } from './types';

const PHONES = 20;
const SEQUENCES = 50;
/** Storage steps until the app is ended. An answer takes four. */
const LONGEST = 60;
const MOST_DRAFTS = 6;
const COMMIT = 'COMMIT';
const FULL = 13;

/** What the store said that it wrote. Kept beside it, and by a hand of its own. */
interface World {
  /** In the order in which they were begun. */
  readonly drafts: Map<string, Draft>;
  readonly declined: Map<string, number>;
  readonly saved: string[];
  /** Declined, given up, or left with nothing in it. */
  readonly gone: string[];
}
interface Now {
  readonly store: RecordStore;
  readonly world: World;
  readonly pick: ReturnType<typeof chance>;
  readonly at: string;
}

const PAGES = ['meeting', 'consent', 'place', 'household', 'members', 'respondent', 'review'];
const VILLAGES = [PLACE.village_id, '11111111-0000-5000-8000-000000000005'];
const ANSWERS: readonly (readonly [string, Answer])[] = [
  ['head_name', 'ಎನ್. ಮಹೇಶ'],
  ['head_name', 'Sample "K"'],
  ['mobile', '0123456789'],
  ['mobile', null],
  ['birth', { age: 0 }],
  ['birth', { birth_date: '1980-02-29' }],
  ['needs', ['pension', 'housing']],
  ['consent_count', 'yes'],
  ['consent_count', 'no'],
];

const given = (
  { answers, persons }: Pick<Draft, 'answers' | 'persons'>,
  person: string | null,
  [code, answer]: readonly [string, Answer],
) =>
  person === null
    ? { answers: { ...answers, [code]: answer }, persons }
    : {
        answers,
        persons: persons.map((one) =>
          one.id === person ? { ...one, answers: { ...one.answers, [code]: answer } } : one,
        ),
      };

/**
 * The draft after a write. It never stands at the question of somebody who has gone. Its time is
 * now, but for what the phone has found by itself.
 */
function wrote({ world, at }: Now, draft: Draft, change: Partial<Draft>): void {
  const next = { ...draft, updatedAt: at, ...change };
  const { page, person } = next.position;
  const isThere = person === null || next.persons.some(({ id }) => id === person);
  const position = isThere ? next.position : { page, person: null, code: null };
  world.drafts.set(draft.recordId, { ...next, position, step: page });
}

const anyDraft = ({ world, pick }: Now) => pick([...world.drafts.values()]);
const anyPerson = ({ pick }: Now, { persons }: Draft) =>
  pick([null, ...persons.map(({ id }) => id)]);

async function choosePlace(now: Now): Promise<void> {
  const draft = anyDraft(now);
  const place = { ...PLACE, village_id: now.pick(VILLAGES) };
  await now.store.putPlace(draft.recordId, place);
  wrote(now, draft, { place });
}

/** What can be done with a draft, and what is true of it once the store says that it is done. */
const ACTS = {
  async begin(now: Now) {
    const { store, world, pick, at } = now;
    const formVersion = pick([1, 2]);
    const { recordId } = await store.createDraft(formVersion, 'meeting');
    world.drafts.set(recordId, {
      recordId,
      baseRev: 0,
      formVersion,
      position: { page: 'meeting', person: null, code: null },
      step: 'meeting',
      answers: {},
      persons: [],
      atHome: null,
      place: null,
      location: null,
      onlineCheck: null,
      consentAt: null,
      createdAt: at,
      updatedAt: at,
    });
  },
  /** As the form writes: the answer, and where the form stands with it. */
  async act(now: Now) {
    const draft = anyDraft(now);
    const [person, said] = [anyPerson(now, draft), now.pick(ANSWERS)];
    const position = { page: now.pick(PAGES), person, code: said[0] };
    const isPreset = now.pick([true, false, false]);
    const change = (content: Pick<Draft, 'answers' | 'persons'>) => ({
      ...given(content, person, said),
      presets: isPreset ? [said[0]] : [],
    });
    await now.store.updateDraft(draft.recordId, change, position);
    wrote(now, draft, { ...change(draft), position });
  },
  async answer(now: Now) {
    const draft = anyDraft(now);
    const [person, said] = [anyPerson(now, draft), now.pick(ANSWERS)];
    await now.store.putAnswer(draft.recordId, person, ...said);
    const position = { page: draft.step, person, code: said[0] };
    wrote(now, draft, { ...given(draft, person, said), position });
  },
  async add(now: Now) {
    const draft = anyDraft(now);
    const id = await now.store.addPerson(draft.recordId);
    wrote(now, draft, { persons: [...draft.persons, { id, answers: {} }] });
  },
  async remove(now: Now) {
    const draft = anyDraft(now);
    const person = anyPerson(now, draft) ?? 'nobody';
    await now.store.removePerson(draft.recordId, person);
    wrote(now, draft, { persons: draft.persons.filter(({ id }) => id !== person) });
  },
  place: choosePlace,
  async locate(now: Now) {
    const draft = anyDraft(now);
    const reading = { lat_ud: 10_000_000, lon_ud: 70_000_000, accuracy_m: 34, at: now.at };
    const location = now.pick<DraftLocation | null>([
      { rule: 'try', reading, state: 'trying' },
      { rule: 'required', reading: null, state: 'refused', why: 'entered_later' },
      null,
    ]);
    await now.store.putLocation(draft.recordId, location);
    wrote(now, draft, { location, updatedAt: draft.updatedAt });
  },
  async check(now: Now) {
    const draft = anyDraft(now);
    const no = { mobile: '0123456789', counted: false, taluk: null, date: null, day: '2027-03-08' };
    const taluk = { id: PLACE.taluk_id, names: null };
    const onlineCheck = now.pick([no, { ...no, counted: true, taluk, date: '2027-02-27' }]);
    await now.store.putOnlineCheck(draft.recordId, onlineCheck);
    wrote(now, draft, { onlineCheck, updatedAt: draft.updatedAt });
  },
  async page(now: Now) {
    const draft = anyDraft(now);
    const step = now.pick(PAGES);
    await now.store.putProgress(draft.recordId, { step });
    wrote(now, draft, { position: { page: step, person: null, code: null } });
  },
  async note(now: Now) {
    const draft = anyDraft(now);
    const noted = { atHome: now.pick<YesOrNo>(['yes', 'no']), consentAt: now.at };
    await now.store.putProgress(draft.recordId, noted);
    wrote(now, draft, noted);
  },
  async save(now: Now) {
    const draft = anyDraft(now);
    if (draft.place === null) return choosePlace(now);
    const persons = Object.fromEntries(draft.persons.map(({ id, answers }) => [id, answers]));
    const answers = { ...draft.answers, consent_count: 'yes' };
    await now.store.save(draft.recordId, finalOf(answers, persons));
    now.world.drafts.delete(draft.recordId);
    now.world.saved.push(draft.recordId);
  },
  async decline(now: Now) {
    const { store, world, pick } = now;
    const { recordId } = anyDraft(now);
    const village = pick(VILLAGES);
    await store.decline(recordId, village);
    world.drafts.delete(recordId);
    world.gone.push(recordId);
    world.declined.set(village, (world.declined.get(village) ?? 0) + 1);
  },
  async discard({ store, world, ...now }: Now) {
    const { recordId } = anyDraft({ store, world, ...now });
    await store.discardDraft(recordId);
    world.drafts.delete(recordId);
    world.gone.push(recordId);
  },
  /** The form is left. It goes only where nothing at all was given in it. */
  async leave(now: Now) {
    const { recordId, answers, persons, atHome, place, consentAt } = anyDraft(now);
    const given = [...Object.keys(answers), ...persons, atHome, place, consentAt];
    const isEmpty = given.every((one) => one === null);
    expect(await now.store.eraseEmptyDraft(recordId)).toBe(isEmpty);
    if (!isEmpty) return;
    now.world.drafts.delete(recordId);
    now.world.gone.push(recordId);
  },
  /** Of a family that has gone, or of one that is saved. Nothing changes, and nobody is counted. */
  async again({ store, world, pick }: Now) {
    const id = pick([...world.gone, ...world.saved, 'none']);
    await (pick([true, false]) ? store.discardDraft(id) : store.decline(id, VILLAGES[0]!));
  },
} satisfies Record<string, (now: Now) => Promise<void>>;
type Name = keyof typeof ACTS;

const OFTEN: readonly Name[] = ['act', 'act', 'act', 'act', 'answer', 'add', 'page'];
const SELDOM: readonly Name[] = [
  ...(['remove', 'place', 'locate', 'check', 'note'] as const),
  ...(['again', 'save', 'decline', 'discard'] as const),
];
const ALL: readonly Name[] = [...OFTEN, ...OFTEN, ...SELDOM, 'begin', 'begin', 'begin', 'leave'];

/** What an act may end with: the app was ended, there was no room, or it is refused. */
function isExpected(name: Name, error: unknown): boolean {
  if (error instanceof Killed) return true;
  if (!(error instanceof RecordStoreError)) return false;
  const isRefused = name === 'again' && error.trouble === 'has_saved_revision';
  return isRefused || error.trouble === 'storage_full';
}

const counted = {
  sequences: 0,
  acts: 0,
  written: 0,
  full: 0,
  stoppedAt: new Map<string, number>(),
};

/** One phone, and one member who works on it while it is ended again and again. */
async function walk(seed: number): Promise<void> {
  const pick = chance(seed);
  const upTo = (most: number) => pick(Array.from({ length: most }, (_, at) => at));
  const phone = new PhoneFolder();
  const world: World = { drafts: new Map(), declined: new Map(), saved: [], gone: [] };
  let time = NOW.getTime();
  const open = () => openStoreOn(phone, ANNA, STEPS, { now: () => new Date(time) });
  let app = await open();

  for (let sequence = 0; sequence < SEQUENCES; sequence += 1) {
    const goneBefore = world.gone.length;
    let left = upTo(LONGEST);
    let untilFull = Infinity;
    let commits = 0;
    let isKilled = false;
    phone.fault = (step) => {
      if (left === 0) {
        isKilled = true;
        const what = step.replace(/^\S+ /, '').split(' ')[0] ?? '';
        counted.stoppedAt.set(what, (counted.stoppedAt.get(what) ?? 0) + 1);
        phone.kill();
      }
      left -= 1;
      // To take something back needs no room.
      const isFull = untilFull === 0 && !step.endsWith('ROLLBACK');
      untilFull -= 1;
      if (isFull) {
        counted.full += 1;
        throw new StorageError(FULL);
      }
      if (step === `${currentName(ANNA)}: ${COMMIT}`) commits += 1;
    };
    while (!isKilled) {
      const [size, before] = [world.drafts.size, commits];
      const names = ALL.filter((name) => name !== 'begin' || size < MOST_DRAFTS);
      const name = size === 0 ? 'begin' : pick(names);
      // Now and then the phone is full at one of the steps of an act.
      untilFull = upTo(10) === 0 ? upTo(6) : Infinity;
      time += 1000;
      const now = {
        store: app.store,
        world,
        pick,
        at: `${new Date(time).toISOString().slice(0, 19)}Z`,
      };
      const isDone = await ACTS[name](now).then(
        () => true,
        (error: unknown) => {
          if (!isExpected(name, error)) throw error;
          return false;
        },
      );
      // It says that something is written when it is, and only then.
      expect([name, isDone]).toEqual([name, commits > before]);
      counted.acts += 1;
      if (isDone) counted.written += 1;
    }
    phone.fault = () => undefined;

    const ended = app;
    app = await open();
    // The system closes the files of an app that it ended. A thousand times is too many to leave.
    await ended.member.database.close();
    await ended.index.close();
    const { store } = app;
    expect(await store.listDrafts()).toEqual([...world.drafts.values()].reverse());
    expect(new Map((await store.declinedTally()).map((one) => [one.villageId, one.count]))).toEqual(
      world.declined,
    );
    const records = await store.listRecords();
    expect(records.map(({ id }) => id).sort()).toEqual([...world.saved].sort());
    // The ID stands beside all that a family said, so where it is no more, nothing of it is.
    expect(foundIn(phone, world.gone.slice(goneBefore))).toEqual([]);
    counted.sequences += 1;
  }
}

it.each(Array.from({ length: PHONES }, (_, at) => at + 1))(
  `opens again with every answer that was written, and nothing else, ${SEQUENCES} times: phone %i`,
  walk,
  60_000,
);

it('a thousand sequences, ended before, within and after the writes', () => {
  const { stoppedAt, ...numbers } = counted;
  expect(numbers.sequences).toBe(PHONES * SEQUENCES);
  for (const step of ['BEGIN', 'SELECT', 'UPDATE', 'INSERT', 'DELETE', COMMIT]) {
    expect([step, (stoppedAt.get(step) ?? 0) > 0]).toEqual([step, true]);
  }
  // eslint-disable-next-line no-console -- the measured value of the criterion
  console.info(JSON.stringify({ ...numbers, stoppedAt: Object.fromEntries(stoppedAt) }));
});
