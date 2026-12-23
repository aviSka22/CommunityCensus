import { memo, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/design-system/base/AppText';
import { Banner } from '@/design-system/components/feedback/Banner';
import { ReviewRow } from '@/design-system/components/records/ReviewRow';
import { InSight } from '@/design-system/components/structure/InSight';
import { Questions } from '@/design-system/components/structure/Questions';
import { SoftCheckSheet } from '@/design-system/form/SoftCheckSheet';
import { space } from '@/design-system/tokens';
import { useLanguage, type Words } from '@/i18n';
import {
  AT_HOME,
  PLACE,
  pageOf,
  softIn,
  type CollectionState,
  type Page,
} from '@/services/collection';
import { buildView, type Question, type SoftProblem } from '@/services/form-engine';
import { placeLine, placeOf } from '@/services/places/place';

import { nameWords, useFamilyWords } from './family-words';
import { FormPage } from './FormPage';
import { metWords } from './Meeting';
import type { StepProps } from './StepPage';

interface GroupProps {
  readonly title: Words;
  readonly children: ReactNode;
}
/** The answers of one page, or about one person. */
const Group = ({ title, children }: GroupProps) => (
  <View>
    <AppText words={title} role="heading" header />
    {children}
  </View>
);

/** What the lines say, and nothing else of the form. */
type LinesProps = Pick<StepProps, 'flow'> &
  Pick<
    CollectionState,
    'definition' | 'answers' | 'persons' | 'atHome' | 'place' | 'today' | 'look'
  >;

/**
 * A line for every answer: 125 of them for a family of 16. They are drawn again only when what they
 * say has changed, and not at each step of Save.
 */
const Lines = memo(function Lines({ flow, look, ...form }: LinesProps) {
  const { definition, persons, place, today } = form;
  const language = useLanguage();
  const words = useFamilyWords(form);
  const view = definition === null ? null : buildView(definition, form, today);

  /** `person` is the number of a card. What the review itself asks stands there as a question. */
  function rows(questions: readonly Question[], person: number | null = null) {
    const asked = person === null ? form : persons[person - 1];
    const id = person === null ? null : (persons[person - 1]?.id ?? null);
    return questions.map((question) => {
      const { code } = question;
      const line = (
        <ReviewRow
          key={code}
          question={{ text: question.label[language] }}
          answer={words.answer(question, asked?.answers[code]) ?? 'glossary.not_answered'}
          onChange={() => flow.change(pageOf(question), code, id)}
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
          answer={metWords(form)}
          onChange={() => flow.change('meeting', AT_HOME)}
          testID="review-at_home"
        />
        <ReviewRow
          question="review.lives"
          answer={
            place === null || placeOf(place) === null
              ? 'glossary.not_answered'
              : { text: placeLine(place, language) }
          }
          onChange={() => flow.change('place', PLACE)}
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

/** Everything that was answered, before it is saved. A line leads to its question and back. */
export function ReviewView(props: StepProps) {
  const { form, flow } = props;
  const { definition, answers, persons, atHome, place, today, look, soft } = form;
  const said = { definition, answers, persons, atHome, place, today, look };
  const { passed } = softIn(form, flow.lookups);
  /** The questions of Save that the member has closed, to look at the answers. */
  const [closed, setClosed] = useState<readonly SoftProblem[] | null>(null);
  const isSaving = form.stage === 'saving';

  return (
    <>
      <FormPage
        {...props}
        title="review.title"
        onNext={(passedNow) => void flow.save(passedNow)}
        nextWords={isSaving ? 'review.saving' : 'glossary.save'}
        nextBusy={isSaving}
        nextID="save"
      >
        {() => (
          <Questions>
            <Lines flow={flow} {...said} />
            {passed.length === 0 ? null : (
              <Group title="review.passed">
                <View style={styles.passed}>
                  {passed.map(({ code, about, words }) => (
                    <Banner
                      key={`${code} ${about}`}
                      kind="information"
                      words={words}
                      testID="passed"
                    />
                  ))}
                </View>
              </Group>
            )}
          </Questions>
        )}
      </FormPage>
      <SoftCheckSheet
        problems={soft === closed ? [] : soft}
        onPass={() => void flow.save(soft)}
        onClose={() => setClosed(soft)}
      />
    </>
  );
}

const styles = StyleSheet.create({ passed: { gap: space.md, paddingTop: space.md } });
