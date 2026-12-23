import { isFull, type Desk } from './desk';
import type { Collection } from './types';

/** The time of the consent is that of the first answer to the notice. */
export function noteConsent(desk: Desk): void {
  if (desk.consentAt !== null) return;
  const at = `${desk.parts.clock.now().toISOString().slice(0, 19)}Z`;
  desk.consentAt = at;
  desk.keep((records, draftId) => records.putProgress(draftId, { consentAt: at }));
}

/** A family that does not agree. Nothing of it stays but one more in the count of its village. */
export interface Declining extends Pick<Collection, 'decline'> {
  /** The village is asked before anything goes. What cannot be written is told on the notice. */
  ask(): Promise<void>;
  /** To the notice, where the No still stands and nothing is changed. */
  turnBack(): void;
  /** After trouble. */
  again(): Promise<void>;
}

export function createDeclining(desk: Desk): Declining {
  const { set, state } = desk;
  /** The village that was confirmed. It is no word of the family, whose draft never holds it. */
  let confirmed = '';

  /** The storage does both or neither, and is asked for nothing later that did not work now. */
  async function decline(villageId: string): Promise<void> {
    const { form } = desk;
    if (form === null || state().stage !== 'declining') return;
    await desk.alone(async () => {
      confirmed = villageId;
      // The last answer may be under way still. What cannot be written is told on the notice.
      await desk.settle();
      if (desk.form !== form || state().stage !== 'declining') return;
      try {
        await form.records.decline(form.draftId, villageId);
        // The count is with its member. Whoever is here now is told nothing of it.
        if (desk.form === form) desk.leave({ isDeclined: true });
      } catch (error) {
        if (desk.form !== form) return;
        set({ trouble: { at: 'decline', isFull: isFull(error) } });
      }
    });
  }

  return {
    decline,
    again: () => decline(confirmed),
    async ask() {
      const { form } = desk;
      const writing = desk.settle();
      // From here on nothing is answered, so that nothing is under way when the village is confirmed.
      set({ stage: 'declining', page: 'consent', problems: [] });
      const isWritten = await writing;
      if (!isWritten && desk.form === form && !desk.isOpen()) set({ stage: 'form' });
    },
    turnBack() {
      const at = desk.form?.definition.consent.count_question;
      desk.isTurnedBack = true;
      set({ stage: 'form', look: at === undefined ? null : { at, person: null } });
    },
  };
}
