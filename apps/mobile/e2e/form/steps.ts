/** One question on each of the five steps of the form, where a flow of S13 ends the app. */
import type { Household, PlaceNames } from './household.ts';

/**
 * How an answer is given: by keys, in the words of the phone's `input`, or by a tap on a choice. A
 * long list has the choice in sight only when its name is typed before.
 */
export type Hand = { readonly keys: string } | { readonly choice: string; readonly typed?: string };

export interface AtStep {
  /** The page, its question, and the number of the card or `-`, as the page `reopen` says them. */
  readonly page: string;
  readonly question: string;
  readonly card: string;
  /** In sight when the form opens at this question. */
  readonly sight: string;
  /** What is tapped, one after another, until the answers can be given. Keys go to the last one. */
  readonly way: readonly string[];
  /** What the choices stand in. Two questions of a page can have the same ones. */
  readonly within: string;
  /** From another answer to the one that the family gave, and from that to another one. */
  readonly given: Hand;
  readonly other: Hand;
}

const choice = (code: string): Hand => ({ choice: `choice-${code}` });

/**
 * The questions of a household like `family-of-five`; `elsewhere` is another village of its taluk.
 * From one village to the other the form is never without a place.
 */
export function stepsOf(
  { place, answers, people }: Household,
  elsewhere: string,
  names: PlaceNames,
) {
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
  // The keys of the phone have only Latin letters, and `input` takes `%s` for a space.
  const village = (id: string): Hand => ({
    ...{ choice: `choice-${id}` },
    typed: `text ${names.typedFor(id, 'en').replaceAll(' ', '%s')}`,
  });
  const steps: readonly AtStep[] = [
    chosen('consent', 'consent_contact', 'no'),
    {
      ...{ page: 'place', question: 'place', card: '-', sight: 'place-village' },
      ...{ way: ['place-village', 'picker-search'], within: 'picker-list' },
      ...{ given: village(place.village_id), other: village(elsewhere) },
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
