import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/design-system/base/AppText';
import { Icon } from '@/design-system/base/Icon';
import {
  MainButton,
  SecondaryButton,
  WarningButton,
} from '@/design-system/components/actions/buttons';
import { Card } from '@/design-system/components/structure/Card';
import { Dialog } from '@/design-system/components/structure/Dialog';
import type { IconName } from '@/design-system/icons/paths';
import { ScreenStates } from '@/design-system/states/ScreenStates';
import { useAppearance } from '@/design-system/theme/appearance';
import { space, type TextTone } from '@/design-system/tokens';
import { useFormat, useLanguage, useSpoken, type Words } from '@/i18n';
import type { DraftLine } from '@/services/collection';
import { STEPS } from '@/services/form-engine';

import type { TooOld } from './LowSpace';
import { aroundStep, type PageProps } from './StepPage';

/** What a family is called where it must not be taken for another one: also without a name yet. */
export function useDraftName() {
  const language = useLanguage();
  const format = useFormat();
  return ({ headName, village, startedAt }: DraftLine): Exclude<Words, string> => {
    if (headName !== null) return { text: headName };
    const when = format.dateTime(new Date(startedAt));
    return village === null
      ? { key: 'drafts.nameless', values: { when } }
      : { key: 'drafts.unnamed', values: { village: village[language], when } };
  };
}

export interface DiscardQuestionProps {
  readonly name: Exclude<Words, string>;
  readonly onDiscard: () => void;
  readonly onKeep: () => void;
}
/** Nothing that was written goes without a word: this says which family (PA-11). */
export const DiscardQuestion = ({ name, onDiscard, onKeep }: DiscardQuestionProps) => (
  <Dialog
    open
    title={{ key: 'drafts.discard_question', values: { name } }}
    body="drafts.discard_body"
    actions={
      <>
        <WarningButton words="drafts.discard" onPress={onDiscard} testID="discard" />
        <SecondaryButton words="drafts.keep" onPress={onKeep} testID="keep" />
      </>
    }
    onClose={onKeep}
    testID="discard-question"
  />
);

interface MarkProps {
  readonly icon: IconName;
  readonly words: Words;
  readonly tone: TextTone;
}
const Mark = ({ icon, words, tone }: MarkProps) => (
  <View style={styles.mark}>
    <Icon name={icon} tone={tone} />
    <AppText words={words} tone={tone} />
  </View>
);

interface DraftCardProps {
  readonly draft: DraftLine;
  /** From 1. */
  readonly number: number;
  readonly onResume: () => void;
  readonly onDiscard: () => void;
}
function DraftCard({ draft, number, onResume, onDiscard }: DraftCardProps) {
  const { headName, village, changedAt, step, isOld, isChange, canOpen, canDiscard } = draft;
  const { stacks } = useAppearance();
  const language = useLanguage();
  const format = useFormat();
  const spoken = useSpoken();
  const name = useDraftName()(draft);
  return (
    <Card testID={`draft-${number}`}>
      <AppText
        words={headName === null ? 'drafts.no_name' : { text: headName }}
        // At 200 percent a long name would be broken in two on the smallest phone.
        role={stacks ? 'labelStrong' : 'heading'}
        header
      />
      {village === null ? null : <AppText words={{ text: village[language] }} />}
      <AppText
        words={{ key: 'drafts.changed', values: { when: format.dateTime(new Date(changedAt)) } }}
        tone="textSecondary"
      />
      <AppText
        words={{
          key: 'step.progress',
          values: { step: String(step), total: String(STEPS.length) },
        }}
        tone="textSecondary"
      />
      {isOld ? <Mark icon="waiting" words="drafts.old" tone="waiting" /> : null}
      {/* Its household waits for it, and nothing else says so to whoever comes by Add household. */}
      {isChange ? <Mark icon="edit" words="syncDetails.being_changed" tone="text" /> : null}
      {canOpen ? (
        <SecondaryButton
          words="drafts.resume"
          name={spoken('drafts.resume', name)}
          onPress={onResume}
          testID={`resume-${number}`}
        />
      ) : (
        <Mark icon="information" words="drafts.not_yet" tone="text" />
      )}
      {canDiscard ? (
        <SecondaryButton
          words="drafts.discard"
          name={spoken('drafts.discard', name)}
          onPress={onDiscard}
          testID={`discard-${number}`}
        />
      ) : null}
    </Card>
  );
}

/** Add household, where households are unfinished: one of them, or a new one. */
export function DraftsView(
  props: PageProps<'startNew' | 'resume' | 'discard'> & { readonly tooOld: TooOld },
) {
  const { form, flow, tooOld } = props;
  const { drafts, trouble } = form;
  const nameOf = useDraftName();
  const [asked, setAsked] = useState<DraftLine | null>(null);
  // Beside Try again it is not the main thing any more.
  const Button = trouble === null ? MainButton : SecondaryButton;

  function discard({ id }: DraftLine) {
    setAsked(null);
    void flow.discard(id);
  }
  return (
    <>
      <ScreenStates
        {...aroundStep(props, 'drafts.title')}
        tooOld={tooOld}
        action={
          trouble?.at === 'discard' ? undefined : (
            <Button
              words="drafts.start_new"
              icon="add"
              onPress={() => void flow.startNew()}
              // One that is there can still be finished (PA-34).
              disabled={tooOld !== undefined}
              testID="start-new"
            />
          )
        }
        testID="drafts"
      >
        <View style={styles.drafts}>
          {drafts.map((draft, at) => (
            <DraftCard
              key={draft.id}
              draft={draft}
              number={at + 1}
              onResume={() => void flow.resume(draft.id)}
              onDiscard={() => setAsked(draft)}
            />
          ))}
        </View>
      </ScreenStates>
      {asked === null ? null : (
        <DiscardQuestion
          name={nameOf(asked)}
          onDiscard={() => discard(asked)}
          onKeep={() => setAsked(null)}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  drafts: { gap: space.lg },
  mark: { flexDirection: 'row', gap: space.sm },
});
