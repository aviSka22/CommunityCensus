/** One question on each of the five steps of the form, where a flow of S13 ends the app. */
import type { Household } from './household.ts';

/** How an answer is given: by a tap on a choice, or by keys, in the words of the phone's `input`. */
export type Hand = { readonly choice: string } | { readonly keys: string };

export interface AtStep {
  /** The page, its question, and the number of the card or `-`, as the page `reopen` says them. */
  readonly page: string;
  readonly question: string;
  readonly card: string;
  /** In sight when the form opens at this question. */
  readonly sight: string;
  /** What is tapped, one after another, until the answers can be given. */
  readonly way: readonly string[];
  /** What the choices stand in. Two questions of a page can have the same ones. */
  readonly within: string;
  /** From another answer to the one that the family gave, and from that to another one. */
  readonly given: Hand;
  readonly other: Hand;
}

const choice = (code: string | undefined | null): Hand => ({ choice: `choice-${code}` });

/** The questions of a household like `family-of-five`; `elsewhere` is a village of its hobli. */
export function stepsOf({ place, answers, people }: Household, elsewhere: string) {
  const chosen = (page: string, question: string, other: string, card = '-'): AtStep => {
    const field = `field-${question}`;
    const asked = card === '-' ? answers : people[Number(card) - 1];
    const given = choice(`${asked?.[question] as string}`);
    const all = { page, question, card, within: field, given, other: choice(other) };
    // On Review the question is a line first, and its answers stand on its own page.
    const line = `review-${question}`;
    return page === 'review'
      ? { ...all, sight: line, way: [line] }
      : { ...all, sight: field, way: [] };
  };
  const steps: readonly AtStep[] = [
    chosen('consent', 'consent_contact', 'no'),
    {
      ...{ page: 'place', question: 'place', card: '-', sight: 'change-place' },
      ...{ way: ['change-place', 'place-village'], within: 'picker-list' },
      ...{ given: choice(place.village_id), other: choice(elsewhere) },
    },
    {
      ...{ page: 'household', question: 'mobile', card: '-', sight: 'field-mobile' },
      ...{ way: ['field-mobile'], within: 'field-mobile' },
      // The last digit, and without it.
      given: { keys: `text ${answers['mobile']?.at(-1)}` },
      other: { keys: 'keyevent KEYCODE_DEL' },
    },
    chosen('members', 'marital_status', 'married', `${people.length}`),
    chosen('review', 'ration_card', 'apl'),
  ];
  return steps;
}
