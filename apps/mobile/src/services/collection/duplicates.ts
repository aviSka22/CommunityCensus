import { familyKeyOf, type FamilyKey } from '@/services/duplicates/household-key';
import { CORE, mobileIn } from '@/services/form-engine';
import { placeOf } from '@/services/places/place';
import type { PlaceRow } from '@/services/places/types';
import type { Match, OnlineCheck } from '@/services/record-store/types';
import { comparisonKey } from '@/services/text/comparison-key';

import { softIn } from './checks';
import { isFull, type Desk, type Form } from './desk';
import type { Reviewing } from './review';
import type { Alike, AlikeHousehold } from './types';

/** What the member has tapped, and what goes on once this is another family. */
export type Asked = 'next' | 'save';

/**
 * Whether this family may be counted already: on this phone, or by anybody, as far as the server
 * says (master plan Part 7). What was found is asked about once, on a page of its own.
 */
export interface Duplicates {
  /** The mobile number is typed: the server is asked about it. Nobody waits for that yet. */
  ask(): void;
  /** The server's answer about the number, where it is still to come. Three seconds at most. */
  answer(): Promise<void> | null;
  /**
   * Before Next leaves the household questions, and before Save. True where the form does not go
   * on: the page asks, or the member is somewhere else by now. Save hears at once that nothing is
   * to be asked where Next has looked already, so that it waits for nothing before it writes.
   */
  stops(asked: Asked): boolean | Promise<boolean>;
  /** Another family, the member says. Null where nothing was asked. */
  pass(): Asked | null;
  /** The page is left, and the form stands where it stood. */
  turnBack(): void;
  /** Takes the form off the phone. Says whether it is gone, and a draft was shown beside it. */
  discard(): Promise<'kept' | 'gone' | 'gone_for_draft'>;
}

export function createDuplicates(desk: Desk, passSoft: Reviewing['pass']): Duplicates {
  const { set, state } = desk;
  const { askOnline, places } = desk.parts;
  /** What the member was asked in the form that is open, and has passed. */
  let passed: { readonly form: Form | null; readonly what: ReadonlySet<string> } = {
    form: null,
    what: new Set(),
  };
  /**
   * What the phone found for the number and the name when it looked last. No other household is
   * saved while this form is open, so that still stands.
   */
  let looked: {
    readonly form: Form;
    readonly key: string;
    readonly found: readonly Match[];
  } | null = null;
  /** What the page asks about now. */
  let shown: { readonly asked: Asked; readonly what: readonly string[] } | null = null;
  /** The number that the server was asked about last. */
  let question: {
    readonly form: Form;
    readonly mobile: string;
    /** Null once it was answered, or was not. */
    answer: Promise<void> | null;
  } | null = null;

  const isPassed = (what: string): boolean => passed.form === desk.form && passed.what.has(what);
  const mobileNow = (): string | null => mobileIn(state().answers[CORE.mobile]);
  /** The server was asked about the number that stands in the form now. */
  const isAsked = (): boolean => question?.form === desk.form && question.mobile === mobileNow();
  const answerNow = (): Promise<void> | null => (isAsked() ? (question?.answer ?? null) : null);

  function ask(): void {
    const { form } = desk;
    const mobile = mobileNow();
    // The number of a household that was saved is known to the server: it is this one's (S16).
    if (form === null || form.baseRev > 0 || mobile === null) return;
    const { onlineCheck } = state();
    if (onlineCheck?.mobile === mobile && onlineCheck.day === desk.today()) return;
    if (answerNow() !== null) return;
    const own: NonNullable<typeof question> = { form, mobile, answer: null };
    question = own;
    own.answer = askOnline(mobile).then((check) => {
      own.answer = null;
      // Another number was typed since, or another form is open.
      if (check === null || question !== own || desk.form !== form) return;
      // That it cannot be written now is no trouble of the member's: it stands in the state.
      form.records.putOnlineCheck(form.draftId, check).catch(() => undefined);
      set({ onlineCheck: check });
    });
  }

  /** The phone has let go of its details (S17). Of its number nobody here can say anything. */
  const isNumberGone = ({ kind, mobile }: Match): boolean => kind === 'record' && mobile === null;
  const villageOf = ({ villageId }: Match): Promise<PlaceRow | null> =>
    villageId === null ? Promise.resolve(null) : places.get(villageId).catch(() => null);

  async function linesOf(matches: readonly Match[]): Promise<readonly AlikeHousehold[]> {
    const { mobile, headKey } = familyKeyOf(desk.content());
    const villageId = placeOf(state().place)?.village_id ?? null;
    const villages = await Promise.all(matches.map(villageOf));
    return matches.map((one, at) => ({
      ...{ id: one.recordId, isDraft: one.kind === 'draft', reference: one.reference },
      ...{ headName: one.headName, mobile: one.mobile, village: villages[at]?.names ?? null },
      at: one.savedAt,
      differs: [
        ...(comparisonKey(one.headName ?? '') === (headKey ?? '') ? [] : ['headName' as const]),
        ...(one.mobile === mobile || isNumberGone(one) ? [] : ['mobile' as const]),
        ...(one.villageId === villageId ? [] : ['village' as const]),
      ],
    }));
  }

  /** The server names the taluk. Where it does not know its name, the list on the phone may. */
  async function countedIn({ taluk, date }: OnlineCheck): Promise<Alike['counted']> {
    if (date === null) return null;
    if (taluk === null || taluk.names !== null) return { taluk: taluk?.names ?? null, date };
    const own = await places.get(taluk.id).catch(() => null);
    return { taluk: own?.names ?? null, date };
  }

  /** The record gets the flag of it, and the sheet of the soft checks does not ask it again. */
  const passNumber = (): void =>
    passSoft(softIn(state()).toAsk.filter(({ code }) => code === 'mobile_on_phone'));

  /** Whether there is something that the member was not asked yet. It then stands on the page. */
  function asks(
    form: Form,
    asked: Asked,
    { mobile, headKey }: FamilyKey,
    matches: readonly Match[] | null,
  ): false | Promise<true> {
    const { onlineCheck } = state();
    const isOnPhone = matches?.some(({ because }) => because === 'mobile') === true;
    const counted = onlineCheck?.counted && onlineCheck.mobile === mobile ? onlineCheck : null;
    const found = matches?.map(
      ({ recordId, because }) => `${recordId} ${because === 'mobile' ? mobile : headKey}`,
    );
    const what = [...(found ?? ['unread']), ...(counted === null ? [] : [`counted ${mobile}`])];
    set({ mobileOnPhone: isOnPhone ? mobile : null });
    if (what.every(isPassed)) {
      passNumber();
      return false;
    }
    shown = { asked, what };
    set({ stage: 'duplicate', alike: null });
    const named = [matches && linesOf(matches), counted && countedIn(counted)] as const;
    return Promise.all(named).then(([onPhone, server]) => {
      const isShown = desk.form === form && state().stage === 'duplicate';
      if (isShown) set({ alike: { onPhone, counted: server, canDiscard: form.baseRev === 0 } });
      return true;
    });
  }

  return {
    ask,
    answer() {
      // Next can be tapped while the number is still being typed, and its field was not left yet.
      // One that failed is not asked again here: nobody waits twice where there is no network.
      if (!isAsked()) ask();
      return answerNow();
    },

    stops(asked) {
      const { form } = desk;
      if (form === null) return true;
      const { page } = state();
      const content = desk.content();
      const family = familyKeyOf(content);
      const key = `${family.mobile} ${family.headKey}`;
      if (asked === 'save' && looked?.form === form && looked.key === key) {
        return asks(form, asked, family, looked.found);
      }
      const place = placeOf(state().place);
      const looking = form.records.phoneMatches({ ...content, recordId: form.draftId, place });
      return looking
        .catch(() => null)
        .then((found) => {
          if (desk.form !== form || !desk.isOpen() || state().page !== page) return true;
          looked = found && { form, key, found };
          return asks(form, asked, family, found);
        });
    },

    pass() {
      if (shown === null || state().stage !== 'duplicate' || state().alike === null) return null;
      const before = passed.form === desk.form ? passed.what : [];
      passed = { form: desk.form, what: new Set([...before, ...shown.what]) };
      passNumber();
      return shown.asked;
    },

    turnBack() {
      shown = null;
      set({ stage: 'form', alike: null });
    },

    async discard() {
      const { form } = desk;
      const { stage, alike } = state();
      if (form === null || stage !== 'duplicate' || alike?.canDiscard !== true) return 'kept';
      try {
        await form.records.discardDraft(form.draftId);
      } catch (error) {
        if (desk.form === form) set({ trouble: { at: 'discard', isFull: isFull(error) } });
        return 'kept';
      }
      if (desk.form !== form) return 'kept';
      return alike.onPhone?.some(({ isDraft }) => isDraft) === true ? 'gone_for_draft' : 'gone';
    },
  };
}
