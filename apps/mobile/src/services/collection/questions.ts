import { CORE, HEAD, headOf, isTapped } from '@/services/form-engine';

import { answerTo } from './acts';
import { noteConsent } from './consent';
import { keyOf, type Desk } from './desk';
import { nameHead } from './head-member';
import { pageOf } from './pages';
import type { Collection } from './types';

/** What the member does with a question, on whatever page it stands. */
export const createAnswering = (desk: Desk): Pick<Collection, 'answer' | 'leaveField'> => ({
  answer(code, answer, person = null) {
    const { form } = desk;
    if (form === null || desk.state().stage !== 'form') return;
    const { definition, headId } = form;
    const [today, what] = [desk.today(), keyOf(code, person)];

    if (code === definition.consent.count_question && answer === 'no') {
      // A refusal is not written down, and a yes from before does not stay. Next then erases all.
      desk.act(what, answerTo(null, code, answer, today), answerTo(null, code, null, today));
      return;
    }
    if (code === CORE.relation) {
      // The head stays the head, and only the first person can be made it.
      const { persons } = desk.content();
      const isHead = headOf(persons)?.id === person;
      if (isHead ? answer !== HEAD : answer === HEAD && persons[0]?.id !== person) return;
    }
    const question = definition.questions.find((one) => one.code === code);
    if (question !== undefined && pageOf(question) === 'consent') noteConsent(desk);
    const act =
      code === CORE.headName && person === null
        ? nameHead(answer, headId, today)
        : answerTo(person, code, answer, today);
    if (question === undefined || isTapped(question)) desk.act(what, act);
    else desk.type(what, act);
  },
  leaveField: (code, person = null) => desk.endTyping(keyOf(code, person)),
});
