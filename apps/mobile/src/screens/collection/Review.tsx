import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Banner } from '@/design-system/components/feedback/Banner';
import { Questions } from '@/design-system/components/structure/Questions';
import { SoftCheckSheet } from '@/design-system/form/SoftCheckSheet';
import { space } from '@/design-system/tokens';
import { softIn } from '@/services/collection';
import type { SoftProblem } from '@/services/form-engine';

import { AnswerLines, Group } from './AnswerLines';
import { FormPage } from './FormPage';
import type { StepProps } from './StepPage';

/** Everything that was answered, before it is saved. A line leads to its question and back. */
export function ReviewView(props: StepProps) {
  const { form, flow } = props;
  const { definition, answers, persons, atHome, place, today, look, isOfSaved, soft } = form;
  const said = { definition, answers, persons, atHome, place, today, look, isOfSaved };
  const { passed } = softIn(form);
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
            <AnswerLines {...said} onChange={flow.change} />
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
