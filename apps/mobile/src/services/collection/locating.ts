import { ruleFor } from '@/services/location/rule';
import {
  finalLocation,
  look,
  TRY_SECONDS,
  type FinalLocation,
  type Found,
} from '@/services/location/service';
import { namedIn } from '@/services/places/place';
import type { DraftLocation, LocationRule, WhyNone } from '@/services/record-store/types';

import { isRefused } from './checks';
import type { Desk } from './desk';
import { isBehind } from './pages';
import type { Collection } from './types';

/**
 * Where the household is. The phone looks for that while the form of a family that is met at its
 * home stands on the screen, from the Place page on, and at no other time.
 */
export interface Locating extends Pick<Collection, 'lookAgain' | 'secondsLeft' | 'inFront'> {
  /** Looks, or stops, as the form stands now. It does so by itself after every change of the form. */
  follow(): void;
  /**
   * The looking is over, and this is what the record says. Null where the district wants a reading,
   * there is none, and nobody has said why yet.
   */
  final(why?: WhyNone): FinalLocation | null;
}

export function createLocating(desk: Desk): Locating {
  const { set, state } = desk;
  const { clock, forms, location: platform } = desk.parts;
  let isInFront = true;
  /**
   * The attempt since the form came on the screen, also when it is over: none follows it by itself
   * before the form was left, or the app was behind another one.
   */
  let attempt: { readonly stop: () => void; readonly endsAt: number } | null = null;

  function leave(): void {
    attempt?.stop();
    attempt = null;
  }

  /**
   * The state is what counts, also at Save. So a draft that cannot be written now is no trouble of
   * the member's: at worst the phone looks again when the household is opened the next time.
   */
  function keep(location: DraftLocation | null): void {
    const { form } = desk;
    if (form === null) return;
    // Asked for first: what follows from the change is then written after it.
    form.records.putLocation(form.draftId, location).catch(() => undefined);
    set({ location, ...(location?.reading ? { isAskedWhy: false } : {}) });
  }

  /** A change of a saved household keeps where that one is: the member may be anywhere (S16). */
  const mayLook = (): boolean =>
    isInFront &&
    // The form stands behind the page that asks about a possible duplicate.
    (state().stage === 'form' || state().stage === 'duplicate') &&
    desk.form?.baseRev === 0 &&
    !isRefused(state());

  /**
   * That of the district on the Place page, or null where none is chosen yet. Behind that page it
   * stays as it was, whatever the server says meanwhile.
   */
  function ruleHere(): LocationRule | null {
    const { page, place, location } = state();
    const district = namedIn(place, 'district');
    if (location !== null && (district === null || isBehind(page, 'place'))) return location.rule;
    return district && ruleFor(forms().locationRules(), district.id);
  }

  function begin(rule: LocationRule): void {
    attempt?.stop();
    const { location } = state();
    const held = location?.reading ?? null;
    const tell = (found: Found): void => {
      const { location: now } = state();
      if (now !== null) keep({ ...now, ...found });
    };
    const endsAt = clock.now().getTime() + TRY_SECONDS * 1000;
    attempt = { stop: look({ platform, clock, held, tell }), endsAt };
    keep({ ...location, rule, reading: held, state: 'trying' });
  }

  function follow(): void {
    if (!mayLook()) return leave();
    const { page, atHome, location } = state();
    if (atHome !== 'yes') {
      leave();
      if (location !== null) keep(null);
      return;
    }
    if (location === null && isBehind('place', page)) return;
    const rule = ruleHere();
    if (rule === null) return;
    if (rule === 'off') {
      leave();
      if (location?.rule !== 'off') keep({ rule, reading: null, state: 'none' });
    } else if (location === null || location.rule === 'off') begin(rule);
    else if (location.rule !== rule) keep({ ...location, rule });
    else if (attempt === null && location.reading === null) begin(rule);
    // It was cut off while it looked for a better one.
    else if (attempt === null && location.state === 'trying') keep({ ...location, state: 'found' });
  }

  desk.subscribe(follow);

  return {
    follow,
    inFront(now) {
      isInFront = now;
      follow();
    },
    lookAgain() {
      const { location } = state();
      if (mayLook() && location !== null && location.rule !== 'off') begin(location.rule);
    },
    secondsLeft() {
      const left = attempt === null ? 0 : attempt.endsAt - clock.now().getTime();
      // A phone can be given another time meanwhile.
      return Math.min(Math.max(Math.ceil(left / 1000), 0), TRY_SECONDS);
    },
    final(why) {
      attempt?.stop();
      const { location } = state();
      if (location !== null) {
        const { reading } = location;
        const isCutOff = location.state === 'trying';
        const ended = isCutOff ? (reading === null ? 'none' : 'found') : location.state;
        if (isCutOff || why !== undefined) {
          keep({ ...location, state: ended, ...(why === undefined ? {} : { why }) });
        }
      }
      return finalLocation(state());
    },
  };
}
