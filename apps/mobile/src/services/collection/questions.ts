import { CORE, HEAD, headOf, isTapped } from '@/services/form-engine';

import { answerTo } from './acts';
import { noteConsent } from './consent';
import type { Desk } from './desk';
import { nameHead } from './head-member';
import { pageOf } from './pages';
import type { Collection } from './types';

/** What the member does with a question, on whatever page it stands. */
export const createAnswering = (
  desk: Desk,
  /** The mobile number of the household was typed. */
  onNumber: () => void,
): Pick<Collection, 'answer' | 'leaveField'> => ({
  answer(code, answer, person = null) {
    const { form } = desk;
    if (form === null || !desk.isOpen()) return;
    const { definition, headId } = form;
    const today = desk.today();
    const here = { at: code, person };
    const question = definition.questions.find((one) => one.code === code);
    const isOnNotice = question !== undefined && pageOf(question) === 'consent';

    // What was said to the notice stands with a household that was saved (S16): its record may be
    // with the server already, and is not taken out of the register by the form.
    if (isOnNotice && form.baseRev > 0) return;
    if (code === definition.consent.count_question && answer === 'no') {
      // A refusal is not written down, and a yes from before does not stay. Next asks for the
      // village, and all goes when that is confirmed.
      desk.isTurnedBack = false;
      desk.act(here, answerTo(null, code, answer, today), answerTo(null, code, null, today));
      return;
    }
    if (code === CORE.relation) {
      // The head stays the head, and only the first person can be made it.
      const { persons } = desk.content();
      const isHead = headOf(persons)?.id === person;
      if (isHead ? answer !== HEAD : answer === HEAD && persons[0]?.id !== person) return;
    }
    if (isOnNotice) noteConsent(desk);
    const act =
      code === CORE.headName && person === null
        ? nameHead(answer, headId, today)
        : answerTo(person, code, answer, today);
    if (question === undefined || isTapped(question)) desk.act(here, act);
    else desk.type(here, act);
  },
  leaveField(code, person = null) {
    desk.endTyping({ at: code, person });
    if (code === CORE.mobile && person === null) onNumber();
  },
});
