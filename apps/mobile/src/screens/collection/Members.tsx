import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { SecondaryButton, WarningButton } from '@/design-system/components/actions/buttons';
import { NumberField } from '@/design-system/components/entry/NumberField';
import { ShortNotice } from '@/design-system/components/feedback/ShortNotice';
import { MemberCard } from '@/design-system/components/records/MemberCard';
import { Dialog } from '@/design-system/components/structure/Dialog';
import { InSight } from '@/design-system/components/structure/InSight';
import { Questions } from '@/design-system/components/structure/Questions';
import type { PeopleOnPage } from '@/design-system/form/FormStep';
import { space } from '@/design-system/tokens';
import { useSpoken, type Words } from '@/i18n';
import { MOST_PEOPLE } from '@/services/collection';

import { nameWords, useFamilyWords } from './family-words';
import { FormPage } from './FormPage';
import type { StepProps } from './StepPage';

interface RemoveQuestionProps {
  readonly name: Exclude<Words, string>;
  readonly onRemove: () => void;
  readonly onClose: () => void;
}
/** Nothing that was written goes without a word: this says who goes, and what with them. */
export const RemoveQuestion = ({ name, onRemove, onClose }: RemoveQuestionProps) => (
  <Dialog
    open
    title={{ key: 'household.remove_person_question', values: { name } }}
    body="household.remove_person_body"
    actions={
      <>
        <WarningButton words="household.remove_person" onPress={onRemove} testID="remove" />
        <SecondaryButton words="common.cancel" onPress={onClose} testID="cancel" />
      </>
    }
    onClose={onClose}
    testID="remove-question"
  />
);

export interface MembersViewProps extends StepProps {
  /** How many people the member has said there are. 0 while nobody has said it on this page. */
  readonly said?: number;
}

/** How many people, and then one card for each of them, of which one is open (PA-39, PA-52). */
export function MembersView({ said = 0, ...props }: MembersViewProps) {
  const { form, flow } = props;
  const { persons, openCard } = form;
  const words = useFamilyWords(form);
  const spoken = useSpoken();
  /** The number while it is being typed. After that the field says how many cards there are. */
  const [typed, setTyped] = useState<string | null>(null);
  const [wanted, setWanted] = useState(said);
  /** The card that was opened, to bring it to the top: the one above it has folded. */
  const [opened, setOpened] = useState<{ readonly at: number } | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);

  function count(now: string) {
    setTyped(now);
    setWanted(Number(now));
    flow.setPeople(Number(now));
  }
  function toggle(id: string, at: number) {
    setTyped(null);
    setOpened(id === openCard ? null : { at });
    flow.openCard(id === openCard ? null : id);
  }
  function add() {
    setTyped(null);
    setWanted(persons.length + 1);
    setOpened({ at: persons.length });
    flow.addPerson();
  }
  function remove(id: string) {
    setTyped(null);
    setWanted(persons.length - 1);
    setOpened(null);
    setRemoving(null);
    flow.removePerson(id);
  }

  const cards = ({ members, field, problems }: PeopleOnPage) => {
    const isComplete = (id: string) => !problems.some(({ person }) => person === id);
    const [head] = persons;
    // The head stands here from the step before, which says nothing about how many there are.
    const isUnsaid = persons.length === 1 && wanted === 0 && head !== undefined;
    const number = isUnsaid && !isComplete(head.id) ? '' : String(persons.length);
    return (
      <Questions>
        <View style={styles.number}>
          <NumberField
            label="household.how_many_people"
            maxLength={2}
            value={typed ?? number}
            onChange={count}
            onLeave={() => setTyped(null)}
            testID="people-count"
          />
          {wanted > 0 && wanted < persons.length ? (
            <ShortNotice kind="information" words="household.people_stay" testID="people-stay" />
          ) : null}
        </View>
        <View style={styles.cards}>
          {members.map(({ id, questions }, at) => (
            <InSight key={id} look={opened?.at === at ? opened : null}>
              <MemberCard
                summary={persons[at] === undefined ? [] : words.person(persons[at], WITH_AGE)}
                open={id === openCard}
                complete={isComplete(id)}
                onToggle={() => toggle(id, at)}
                testID={`card-${at + 1}`}
              >
                {questions.map((question) => field(question, id))}
                {at === 0 ? null : (
                  <SecondaryButton
                    words="household.remove_person"
                    name={spoken('household.remove_person', nameWords(persons, id))}
                    onPress={() => setRemoving(id)}
                    testID={`remove-${at + 1}`}
                  />
                )}
              </MemberCard>
            </InSight>
          ))}
        </View>
        {persons.length >= MOST_PEOPLE ? null : (
          <SecondaryButton
            words="household.add_person"
            icon="add"
            onPress={add}
            testID="add-person"
          />
        )}
      </Questions>
    );
  };

  return (
    <>
      <FormPage
        {...props}
        title="household.people_title"
        onShow={(id) => {
          setTyped(null);
          flow.openCard(id);
        }}
      >
        {cards}
      </FormPage>
      {removing === null ? null : (
        <RemoveQuestion
          name={nameWords(persons, removing)}
          onRemove={() => remove(removing)}
          onClose={() => setRemoving(null)}
        />
      )}
    </>
  );
}

const WITH_AGE = { withAge: true };
const styles = StyleSheet.create({ number: { gap: space.sm }, cards: { gap: space.md } });
