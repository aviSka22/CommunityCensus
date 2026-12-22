import type { Answer, Answers } from '@/services/record-store/types';
import type { Clock } from '@/storage/ports';

import { noteConsent } from './consent';
import type { Desk } from './desk';
import { CONSENT, COUNT, HOUSEHOLD, isAsked, type Page, type Question } from './fixed-form';
import { isGiven, problemOf, type Problems } from './hard-checks';

/** What the member does with a question, on whatever page it stands. */
export interface Answering {
  /** One tap. The form then moves to the next question that has no answer. */
  choose(code: string, option: string): void;
  type(code: string, text: string): void;
  /** The field was left: its text is written down, and its form is checked. */
  leaveField(code: string): void;
}

const ALL_QUESTIONS: readonly Question[] = [...CONSENT, ...HOUSEHOLD];

const questionsOn = (page: Page): readonly Question[] =>
  page === 'consent' ? CONSENT : page === 'household' ? HOUSEHOLD : [];

/** What the record is to say: every question that was asked, and null where it was left open. */
export const finalAnswers = (answers: Answers): Answers =>
  Object.fromEntries(
    ALL_QUESTIONS.filter((question) => isAsked(question, answers)).map(({ code }) => [
      code,
      answers[code] ?? null,
    ]),
  );

export function createAnswering(desk: Desk, clock: Clock): Answering {
  const without = (code: string): Problems =>
    Object.fromEntries(Object.entries(desk.state().problems).filter(([where]) => where !== code));

  function setAnswer(code: string, answer: Answer): void {
    desk.set({ answers: { ...desk.state().answers, [code]: answer }, problems: without(code) });
  }

  return {
    choose(code, option) {
      const isNew = !isGiven(desk.state().answers[code]);
      setAnswer(code, option);
      if (code === COUNT.code && option === 'no') {
        // A refusal is not written down, and a yes from before does not stay. Next then erases all.
        desk.keepAnswer(code, null);
        return;
      }
      noteConsent(desk, clock);
      desk.keepAnswer(code, option);
      if (!isNew) return;
      const { page, answers } = desk.state();
      const questions = questionsOn(page);
      const later = questions.slice(questions.findIndex((one) => one.code === code) + 1);
      const following = later.find(
        (question) => isAsked(question, answers) && !isGiven(answers[question.code]),
      );
      if (following !== undefined) desk.set({ look: { at: following.code } });
    },

    type(code, text) {
      setAnswer(code, text);
      desk.pause(code);
    },

    leaveField(code) {
      desk.endPause(code);
      const { answers, problems } = desk.state();
      const question = ALL_QUESTIONS.find((one) => one.code === code);
      if (question === undefined || !isGiven(answers[code])) return;
      const problem = problemOf(question, answers);
      if (problem !== null) desk.set({ problems: { ...problems, [code]: problem } });
    },
  };
}
