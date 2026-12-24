import { understands, usableVersion, type FormDefinition } from '@/services/form-engine';
import { isOffEverywhere } from '@/services/location/rule';
import type { Draft } from '@/services/record-store/types';

import { CLOSED, isFull, type Desk } from './desk';
import { lineOf, opensAt, pageLeft, unfinishedIn } from './drafts';
import { withHeadOnce } from './head-member';
import { isBehind } from './pages';
import type { Where } from './place';
import type { Collection, CollectionRecords, Trouble } from './types';

/** How a household comes to stand here: a new one, or one that is unfinished. */
export interface Opening extends Pick<
  Collection,
  'start' | 'askLocation' | 'startNew' | 'resume' | 'discard' | 'followMember'
> {
  /** Something is being opened, and nothing went wrong with it so far. */
  isOpening(): boolean;
  /** After trouble with one of these. */
  again(): Promise<void>;
  /** The form that stood here is gone from the phone, and one of the drafts is wanted next. */
  showDrafts(): Promise<void>;
}

/** What the member asked for. Add household asks for neither, and finds what there is. */
interface Wanted {
  readonly isNew?: boolean;
  readonly draftId?: string;
}

interface Begun {
  readonly draft: Draft;
  /** The version that the draft was begun on, whatever has become of that one since. */
  readonly definition: FormDefinition;
}

export function createOpening(desk: Desk, beginWhere: Where['begin']): Opening {
  const { parts, set, state } = desk;
  const { timing, clock, forms, places, random, location: platform } = parts;
  /** What was asked for last, and what was to go, for when it is tried again. */
  let wanted: Wanted = {};
  let unwanted: string | null = null;
  /** Whose file it was asked of. What stands here is for that member alone. */
  let openedIn: CollectionRecords | null = null;
  const isOpening = () => state().stage === 'opening' && state().trouble === null;

  /** Null where this app cannot draw the version of the draft. */
  function begunOn(draft: Draft): Begun | null {
    const held = forms().get(draft.formVersion)?.definition;
    return understands(held) ? { draft, definition: held } : null;
  }
  async function newIn(records: CollectionRecords): Promise<Begun> {
    const { versionNo, definition } = usableVersion(forms(), clock.now());
    return { draft: await records.createDraft(versionNo, 'meeting'), definition };
  }

  async function open(): Promise<void> {
    set({ ...CLOSED, stage: 'opening' });
    const records = parts.records();
    openedIn = records;
    /** Another member has signed in while this one's file was read. */
    const isLeft = () => records !== parts.records();
    function failed(at: Trouble['at'], error?: unknown): void {
      timing.forget();
      // From the list a new form can be begun all the same.
      const stage = at === 'drafts' ? 'choose' : 'opening';
      set(isLeft() ? CLOSED : { stage, trouble: { at, isFull: isFull(error) } });
    }
    if (records === null) return failed('start');

    let unfinished: readonly Draft[] = [];
    try {
      if (wanted.isNew !== true) unfinished = await unfinishedIn(records);
    } catch (error) {
      return failed('drafts', error);
    }
    const chosen = unfinished.find(({ recordId }) => recordId === wanted.draftId);
    const begun = chosen === undefined ? null : begunOn(chosen);
    if (begun === null && unfinished.length > 0) {
      const asLine = (draft: Draft) =>
        lineOf(draft, places, clock.now(), begunOn(draft)?.definition ?? null);
      const drafts = await Promise.all(unfinished.map(asLine));
      return set(isLeft() ? CLOSED : { stage: 'choose', drafts });
    }

    try {
      const left = begun?.draft;
      // The place of the last household is offered up to its own page. Behind that one a draft
      // without a place has none: another one was half chosen when the form was left.
      const isOffered =
        left === undefined || (left.place === null && !isBehind(pageLeft(left), 'place'));
      const where = await beginWhere(left, isOffered ? await records.lastPlace() : null);
      const lastSubCommunity = await records.lastSubCommunity();
      // Made last, so that none is left behind where something else cannot be read.
      const { draft, definition } = begun ?? (await newIn(records));
      if (isLeft()) return set(CLOSED);
      const { recordId: draftId, baseRev, atHome, answers, persons, presets } = draft;
      const headId = random.uuid();
      desk.form = { records, draftId, baseRev, definition, headId };
      desk.consentAt = draft.consentAt;
      const { location, onlineCheck } = draft;
      const visit = { atHome, ...where, location, onlineCheck, isOfSaved: baseRev > 0 };
      desk.show({ answers, persons, presets }, { definition, ...visit, lastSubCommunity });
      desk.act(null, withHeadOnce(headId, desk.today()));
      const { page, look } = opensAt(draft, definition);
      desk.enter(page, { stage: 'form', look });
    } catch (error) {
      failed(begun === null ? 'start' : 'drafts', error);
    }
  }

  async function goOn(): Promise<void> {
    timing.begin('add_household');
    await open();
  }
  async function begin(asked: Wanted): Promise<void> {
    if (state().stage === 'opening' || desk.form !== null || desk.isBusy()) return;
    wanted = asked;
    if (platform.wasAsked() || isOffEverywhere(forms().locationRules())) return goOn();
    openedIn = parts.records();
    set({ ...CLOSED, stage: 'explaining' });
  }
  /** Whatever the answer is, the form opens. */
  async function askLocation(): Promise<void> {
    const isExplaining = () => state().stage === 'explaining';
    if (!isExplaining() || desk.isBusy()) return;
    await desk.alone(() => platform.ask().catch(() => undefined));
    // Somebody else may have signed in while the question stood there.
    if (isExplaining()) await goOn();
  }

  /** Off the list as soon as it is off the phone. After the last one nothing is left to choose. */
  async function discard(draftId: string): Promise<void> {
    const records = openedIn;
    const line = state().drafts.find(({ id }) => id === draftId);
    if (records === null || line?.canDiscard !== true) return;
    await desk.alone(async () => {
      const isLeft = () => records !== parts.records();
      unwanted = draftId;
      try {
        await records.discardDraft(draftId);
      } catch (error) {
        if (!isLeft()) set({ trouble: { at: 'discard', isFull: isFull(error) } });
        return;
      }
      if (isLeft()) return;
      const drafts = state().drafts.filter(({ id }) => id !== draftId);
      if (drafts.length > 0) return set({ drafts, trouble: null });
      wanted = {};
      await open();
    });
  }

  return {
    isOpening,
    start: () => begin({}),
    askLocation,
    startNew: () => begin({ isNew: true }),
    resume: (draftId) => begin({ draftId }),
    discard,
    again: () => (state().trouble?.at === 'discard' ? discard(unwanted ?? '') : open()),
    async showDrafts() {
      wanted = {};
      desk.leave({ stage: 'opening' });
      await open();
    },
    followMember() {
      // What is being opened sees to it itself, when the file is read.
      if (!isOpening() && openedIn !== parts.records()) desk.leave();
    },
  };
}
