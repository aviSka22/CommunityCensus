/** @jest-environment node */
import { STATE_ID } from '@/services/location/rule';
import { fixOf } from '@/services/location/testing';
import { chainOf } from '@/services/places/testing';
import { chance } from '@/services/record-store/testing';
import type { LocationRule, OnlineCheck, WhyNone } from '@/services/record-store/types';
import { PhoneFolder } from '@/storage/node/phone';
import { StorageError } from '@/storage/ports';

import { PAGES } from './pages';
import {
  appOn,
  familyOf,
  fillPage,
  HERE,
  lastSaved,
  openNewest,
  quiet,
  THERE,
  type App,
} from './testing';
import type { CollectionState } from './types';

const FAMILY = familyOf(2);
const { head_name: HEAD = null, mobile: MOBILE = null } = FAMILY.household;
const AREAS = [STATE_ID, ...[HERE, THERE].map((place) => chainOf(place)[0]?.id ?? '')];
const RULES: readonly LocationRule[] = ['off', 'try', 'required'];
const REASONS: readonly WhyNone[] = ['no_signal_indoors', 'permission_refused', 'entered_later'];
/** What the phone may say of how near it is. The last one names no village. */
const METRES = [5, 20, 21, 60, 400, 3000, 150_000];
const [FULL, BROKEN] = [13, 10];

/** What the record must say of where the household is, worked out anew from what the form says. */
function expectedOf({ atHome, location }: CollectionState, why: WhyNone) {
  if (atHome === 'no') return { location: { reason: 'met_elsewhere' }, isFlagged: false };
  const { rule, reading, state } = location ?? { rule: 'try', reading: null, state: 'none' };
  if (rule === 'off') return { location: { reason: 'rule_off' }, isFlagged: false };
  if (reading !== null) return { location: reading, isFlagged: false };
  if (rule === 'required') return { location: { reason: why }, isFlagged: true };
  const reason = state === 'refused' ? 'permission_refused' : 'no_reading';
  return { location: { reason }, isFlagged: false };
}

/** A family that may be counted already, and a phone that finds itself or does not. */
async function walk(seed: number, length: number): Promise<void> {
  const pick = chance(seed);
  const phone = new PhoneFolder();
  const app: App = await appOn(phone);
  const { flow, store, world, phoneLocation } = app;
  const state = () => flow.state();
  let isFull = false;
  let saved = 0;
  /** The one that the member would choose of those that are asked for under Required. */
  let why = pick(REASONS);

  world.askOnline = async (mobile): Promise<OnlineCheck | null> => {
    const said = pick(['nothing', 'no', 'yes', 'yes, later']);
    if (said === 'yes, later') await new Promise(setImmediate);
    const counted = said.startsWith('yes');
    const where = { taluk: { id: 'x', names: pick([null, HERE.names]) }, date: '2027-02-01' };
    const answer = { mobile, counted, taluk: null, date: null, day: '2027-03-08' };
    return said === 'nothing' ? null : { ...answer, ...(counted ? where : {}) };
  };
  const tellRules = () => {
    const told = AREAS.filter((_area, at) => at === 0 || pick([true, false]));
    world.rules = new Map(told.map((area) => [area, pick(RULES)]));
  };
  /** The phone writes nothing, or cannot look for a household like this one. */
  const setFault = (what: RegExp | null, code = FULL) => {
    phone.fault = (step) => {
      if (what?.test(step)) throw new StorageError(code);
    };
  };

  const page = async () => {
    fillPage(flow, FAMILY);
    await flow.next();
  };
  const save = async () => {
    if (state().page === 'review') await flow.save(state().soft);
    if (state().isAskedWhy) await flow.save([], (why = pick(REASONS)));
  };
  const acts = {
    page,
    save,
    twice: () => Promise.all([flow.next(), flow.next(), save(), flow.passDuplicate(), save()]),
    another: () => flow.passDuplicate(),
    async back() {
      // On a full phone it leaves the form, without what the member was told is not kept.
      if (!isFull) flow.back();
    },
    family() {
      flow.answer('mobile', pick(['0000000001', '0000000002', MOBILE]));
      flow.answer('head_name', pick(['ರಮೇಶ', 'K.R. Raju', HEAD]));
      if (pick([true, false])) flow.leaveField('mobile');
    },
    where() {
      flow.meetAt(pick(['yes', 'yes', 'no']));
      flow.choosePlace(pick([HERE, THERE]));
    },
    find: () => phoneLocation.give(fixOf(pick(METRES))),
    lookAgain: () => flow.lookAgain(),
    async behindAnother() {
      flow.inFront(false);
      if (pick([true, false])) await quiet();
      flow.inFront(true);
    },
    allow: () => void (phoneLocation.allows = !phoneLocation.allows),
    tellRules,
    change: () => state().page === 'review' && flow.change(pick(['place', 'household']), 'mobile'),
    async full() {
      isFull = !isFull;
      setFault(isFull ? /: (INSERT|UPDATE|DELETE)/ : null);
      if (!isFull) await flow.tryAgain();
    },
    async unsearched() {
      if (isFull) return;
      setFault(/household_key AS other/, BROKEN);
      await (state().page === 'review' ? flow.save() : flow.next());
      setFault(null);
    },
    async sameFamily() {
      if (state().stage === 'duplicate' && pick([1, 2, 3, 4]) === 1) await flow.discardDuplicate();
    },
    async signInAgain() {
      if (isFull) return;
      world.store = { ...store };
      flow.followMember();
    },
  };
  const often = [...Object.values(acts), ...Array<() => unknown>(12).fill(page), save, save, save];

  async function look(where: string, stood: CollectionState) {
    const { stage, location, alike } = state();
    if (stage === 'saved') {
      const { location: said, flags } = await lastSaved(store);
      const isFlagged = flags.includes('location_missing');
      expect([where, { location: said, isFlagged }]).toEqual([where, expectedOf(stood, why)]);
      saved += 1;
    }
    // Nothing that is saved is ever less, whatever became of the forms after it.
    expect([where, (await store.listRecords()).length]).toEqual([where, saved]);
    // The phone is listened to while it looks for the home of the family whose form is open.
    const isLooking = ['form', 'duplicate'].includes(stage) && location?.state === 'trying';
    expect([where, phoneLocation.listeners]).toEqual([where, isLooking ? 1 : 0]);
    // The page of a possible duplicate always has a way on.
    if (stage === 'duplicate') expect([where, alike]).not.toEqual([where, null]);
  }

  tellRules();
  await openNewest(flow);
  for (let step = 0; step < length; step += 1) {
    const act = pick(often);
    const stood = state();
    await act();
    await quiet();
    await look(`step ${step}: ${act.name} at ${stood.page}`, stood);
    if (state().stage === 'saved') await flow.startNew();
    else if (['closed', 'choose'].includes(state().stage)) await openNewest(flow);
    await quiet();
  }

  // Whatever was done, whoever only wants to go on comes to the tick.
  if (isFull) await acts.full();
  for (let turn = 0; turn < 3 * PAGES.length && state().stage !== 'saved'; turn += 1) {
    const stood = state();
    if (stood.stage === 'duplicate') await flow.passDuplicate();
    else if (stood.stage !== 'form') await openNewest(flow);
    else await (stood.page === 'review' ? save() : page());
    await quiet();
    await look(`the end, turn ${turn}`, stood);
  }
  expect(state().stage).toBe('saved');
}

it.each([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])(
  'neither the location nor a possible duplicate loses a household or stops one: walk %i',
  (seed) => walk(seed, 120),
);
