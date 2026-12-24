import { memo, type ReactNode } from 'react';
import { View } from 'react-native';

import { AppText } from '@/design-system/base/AppText';
import { ReviewRow } from '@/design-system/components/records/ReviewRow';
import { InSight } from '@/design-system/components/structure/InSight';
import { useLanguage, type TextKey, type Words } from '@/i18n';
import {
  AT_HOME,
  PLACE,
  pageOf,
  type Collection,
  type CollectionState,
  type Page,
} from '@/services/collection';
import { buildView, type Question } from '@/services/form-engine';
import { placeLine, placeOf } from '@/services/places/place';

import { nameWords, useFamilyWords } from './family-words';
import { metWords } from './Meeting';

interface GroupProps {
  readonly title: Words;
  readonly children: ReactNode;
}
/** The answers of one page, or about one person. */
export const Group = ({ title, children }: GroupProps) => (
  <View>
    <AppText words={title} role="heading" header />
    {children}
  </View>
);

/** What a family has said, whether it is still in the form or in a household that is saved. */
export type SaidByFamily = Pick<
  CollectionState,
  'definition' | 'answers' | 'persons' | 'atHome' | 'place' | 'today'
>;

export interface AnswerLinesProps extends SaidByFamily {
  /** The line to bring into sight. */
  readonly look?: CollectionState['look'];
  /** Said in the line of the place where there is none to be named. */
  readonly noPlace?: TextKey;
  /** Leads to the question of a line. Left out where the answers can only be read. */
  readonly onChange?: Collection['change'];
  /** What was said to the notice can only be read all the same: the household is saved. */
  readonly isOfSaved?: boolean;
}

/**
 * A line for every answer: 125 of them for a family of 16. They are drawn again only when what they
 * say has changed, and not at each step of Save.
 */
export const AnswerLines = memo(function AnswerLines(props: AnswerLinesProps) {
  const { look = null, noPlace = 'glossary.not_answered', onChange, isOfSaved, ...said } = props;
  const { definition, persons, place, today } = said;
  const language = useLanguage();
  const words = useFamilyWords(said);
  const view = definition === null ? null : buildView(definition, said, today);
  const leadsTo = (page: Page, code: string, person: string | null = null) =>
    onChange === undefined || (isOfSaved === true && page === 'consent')
      ? undefined
      : () => onChange(page, code, person);

  /** `person` is the number of a card. What the review itself asks stands there as a question. */
  function rows(questions: readonly Question[], person: number | null = null) {
    const asked = person === null ? said : persons[person - 1];
    const id = person === null ? null : (persons[person - 1]?.id ?? null);
    return questions.map((question) => {
      const { code } = question;
      const line = (
        <ReviewRow
          key={code}
          question={{ text: question.label[language] }}
          answer={words.answer(question, asked?.answers[code]) ?? 'glossary.not_answered'}
          onChange={leadsTo(pageOf(question), code, id)}
          testID={`review-${person === null ? '' : `${person}-`}${code}`}
        />
      );
      // The one that was being changed when the app ended.
      if (look?.at !== code || look.person !== id) return line;
      return (
        <InSight key={code} look={look}>
          {line}
        </InSight>
      );
    });
  }
  const askedOn = (page: Page) =>
    (view?.steps ?? [])
      .flatMap(({ questions }) => questions)
      .filter((question) => pageOf(question) === page);

  return (
    <>
      <Group title="meeting.title">
        <ReviewRow
          question="review.where"
          answer={metWords(said)}
          onChange={leadsTo('meeting', AT_HOME)}
          testID="review-at_home"
        />
        <ReviewRow
          question="review.lives"
          answer={
            place === null || placeOf(place) === null
              ? noPlace
              : { text: placeLine(place, language) }
          }
          onChange={leadsTo('place', PLACE)}
          testID="review-place"
        />
      </Group>
      <Group title="household.title">{rows([...askedOn('household'), ...askedOn('added')])}</Group>
      {view?.members.map(({ id, questions }, at) => (
        <Group key={id} title={nameWords(persons, id)}>
          {rows(questions, at + 1)}
        </Group>
      ))}
      <Group title="household.respondent_title">{rows(askedOn('respondent'))}</Group>
      <Group title="consent.title">{rows(askedOn('consent'))}</Group>
    </>
  );
});
