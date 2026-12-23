import { CORE, HEAD, headOf } from '@/services/form-engine';
import type { Answer } from '@/services/record-store/types';

import { answerTo, give, isEmpty, newPerson, type Act } from './acts';

/**
 * The name that is typed as the head of the family. The draft holds it once, on the head, who is
 * the first person (PA-12): the first letter of it makes that person, with this ID. Until then
 * there is nobody to hold it, and what was typed stands with the household.
 */
export const nameHead =
  (name: Answer, headId: string, today: string): Act =>
  (content) => {
    const { [CORE.headName]: _held, ...answers } = content.answers;
    const { persons } = content;
    const head = headOf(persons);
    if (head !== undefined) {
      return answerTo(head.id, CORE.name, name, today)({ ...content, answers });
    }
    if (isEmpty(name)) return give(content, CORE.headName, name);
    const person = newPerson(headId, today, { [CORE.name]: name, [CORE.relation]: HEAD });
    return { ...content, answers, persons: [person, ...persons] };
  };

/**
 * For content that holds the name with the household: a draft of Phase 1, which knows no persons,
 * and a record, which says it twice. The name that the head has already stands. Where there are
 * people and none of them is the head, it is for the member to say who is (`no_head`).
 */
export const withHeadOnce =
  (headId: string, today: string): Act =>
  (content) => {
    const { [CORE.headName]: name = null } = content.answers;
    const { persons } = content;
    const head = headOf(persons);
    if (isEmpty(name) || (head === undefined && persons.length > 0)) return content;
    const own = head?.answers[CORE.name] ?? null;
    return nameHead(isEmpty(own) ? name : own, headId, today)(content);
  };
