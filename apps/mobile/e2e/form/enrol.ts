/**
 * The flows that S12 names: a family of five in one language, with a look at every answer that
 * the form has chosen by itself (`enrol-five`); and what the form refuses or asks about, each
 * thing beside its question (`checks-on-screen`).
 */
import {
  agree,
  answerFlow,
  flow,
  impliedGender,
  levelsOf,
  nameOnCard,
  QUESTIONS,
  upToReview,
  type Flow,
  type Household,
  type Manner,
} from './household.ts';

export type Language = 'kn' | 'en';

export interface Texts {
  /** A text of the app, by its key. */
  text(key: string, language: Language): string;
  /** A question of the form. */
  label(code: string, language: Language): string;
  /** A place in either language, as a pattern. */
  nameOf(placeId: string): string;
}

/** Maestro takes what it looks for as a pattern: whatever is no letter there can be any mark. */
export const asPattern = (text: string) => text.replaceAll(/[^\p{L}\p{M}\p{N}\p{Cf} ]/gu, '.');

/** How the flows begin: the app speaks this language, and perhaps has no network. */
export interface Setting {
  readonly language: Language;
  /** The iPhone simulator has no aeroplane mode. There only the server is away. */
  readonly isOffline: boolean;
}
const begin = ({ language, isOffline }: Setting, { text }: Texts) => [
  flow('language', { LANGUAGE: language, ADD: asPattern(text('home.add', language)) }),
  ...(isOffline ? [flow('offline')] : []),
];
const at = ({ place }: Household, { nameOf }: Texts) =>
  flow('place', { ...levelsOf(place), NAME: nameOf(place.village_id) });

/**
 * Before anybody has answered, exactly three kinds of answer stand there (PA-39): the gender where
 * the relation says it, "lives here", and the head as the one who answers. Each is seen to change
 * with one tap. Every other question is seen to be open.
 */
function watching(household: Household, labelOf: (code: string) => string): Manner {
  const { people } = household;
  const [head, second] = [1, 2].map((number) => nameOnCard(household, number));
  const son = people.find(({ relation }) => impliedGender(relation) !== null);

  return (code, answering, card) => {
    if (code === 'respondent') {
      return [
        flow('respondent-change', { FROM: `${head}`, TO: `${second}` }),
        flow('respondent-change', { FROM: `${second}`, TO: `${head}` }),
        ...answering,
      ];
    }
    const [given] = answering;
    if (code === 'lives_where') {
      const TO = given?.env?.['OPTION'];
      return [
        TO === undefined
          ? flow('preset', { CODE: code, OPTION: 'here' })
          : flow('change', { CODE: code, FROM: 'here', TO }),
      ];
    }
    const implied = code === 'gender' ? impliedGender(card?.['relation']) : null;
    if (implied !== null) {
      const other = implied === 'male' ? 'female' : 'male';
      return [
        flow('back-to', { CODE: code }),
        ...(card === son
          ? [
              flow('change', { CODE: code, FROM: implied, TO: other }),
              flow('change', { CODE: code, FROM: other, TO: implied }),
            ]
          : [flow('preset', { CODE: code, OPTION: implied })]),
      ];
    }
    if (given?.file === 'choose.yaml') return [flow('unanswered', { CODE: code }), ...answering];
    if (given?.file !== 'pick.yaml') return answering;
    return [flow('unanswered-list', { CODE: code, LABEL: labelOf(code) }), ...answering];
  };
}

/** `enrol-five`: from any page of the app to Home, which counts `count` families then. */
export function enrol(
  household: Household,
  count: number,
  setting: Setting,
  texts: Texts,
): readonly Flow[] {
  const { language } = setting;
  const labelOf = (code: string) => asPattern(texts.label(code, language));
  return [
    ...begin(setting, texts),
    agree(household),
    at(household, texts),
    ...upToReview(household, watching(household, labelOf)),
    flow('enrolled', {
      LANGUAGE: language,
      NAME: texts.nameOf(household.place.village_id),
      COUNT: `${count}`,
    }),
  ];
}

/** The soft checks that need nothing but the form itself, by their codes. */
export const PASSED_IN_SIXTEEN = ['family_over_15', 'head_under_18', 'same_name_twice'];

interface Checked {
  /** One person, who comes to be stopped four times and is then not saved. */
  readonly one: Household;
  /** The page of the test build takes their head away. */
  readonly five: Household;
  /** They raise the three soft checks. */
  readonly sixteen: Household;
  /** In which nobody can be born yet. */
  readonly nextYear: number;
}
/** `checks-on-screen`. Two families are saved in the end, and Home counts `count` then. */
export function checksOnScreen(
  { one, sixteen, nextYear }: Checked,
  count: number,
  setting: Setting,
  texts: Texts,
): readonly Flow[] {
  const stopped = (CHECK: string, PAGE: string, FIELD: string, BUTTON = 'next') => {
    const TEXT = asPattern(texts.text(`check.hard.${CHECK}`, setting.language));
    return flow('stopped', { CHECK, PAGE, FIELD, BUTTON, TEXT });
  };
  const type = (FIELD: string, TEXT: string) => flow('type', { FIELD, TEXT });
  const { mobile = '', ...others } = one.answers;
  const answers = { ...others, mobile: `${mobile}`.slice(0, 9) };
  const respondent = nameOnCard(sixteen, sixteen.respondent ?? 1);
  return [
    ...begin(setting, texts),
    agree(one),
    at(one, texts),
    flow('go-on', { PAGE: 'household' }),
    stopped('mandatory_missing', 'household', 'field-sub_community'),
    ...QUESTIONS.flatMap((code) => {
      const answer = answers[code as keyof typeof answers] ?? null;
      return answer === null ? [] : [answerFlow(code, answer)];
    }),
    stopped('mobile_not_ten_digits', 'household', 'field-mobile'),
    flow('clear', { FIELD: 'field-mobile' }),
    type('field-mobile', `${mobile}`),
    flow('go-on', { PAGE: 'members' }),
    type('people-count', '1'),
    answerFlow('gender', `${one.people[0]?.['gender']}`),
    type('age', '121'),
    stopped('age_over_120', 'members', 'field-birth'),
    flow('clear', { FIELD: 'age' }),
    flow('date', { DAY: '1', MONTH: '1', YEAR: `${nextYear}` }),
    stopped('date_in_future', 'members', 'field-birth'),
    flow('leave'),

    flow('filled', { FAMILY: 'family-of-five', HOW: 'without=head', AT: 'review' }),
    stopped('no_head', 'members', 'field-relation', 'save'),
    flow('relation', { OPTION: 'head' }),
    flow('go-on', { PAGE: 'review' }),
    flow('save', { COUNT: `${count - 1}` }),

    flow('filled', { FAMILY: 'family-of-sixteen', HOW: 'until=members', AT: 'members' }),
    flow('soft-checks'),
    flow('respondent', { NAME: respondent }),
    flow('go-on', { PAGE: 'review' }),
    flow('save', { COUNT: `${count}` }),
  ];
}
