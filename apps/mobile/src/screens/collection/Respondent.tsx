import type { Choice } from '@/design-system/form/QuestionField';
import { useSpoken } from '@/i18n';
import { whoCanAnswer } from '@/services/collection';
import { CORE } from '@/services/form-engine';

import { useFamilyWords } from './family-words';
import { FormPage } from './FormPage';
import type { StepProps } from './StepPage';

/** Who is answering: the grown-ups of the family, or all of it where nobody is 18 (Part 9, D3). */
export function RespondentView(props: StepProps) {
  const { persons, today } = props.form;
  const words = useFamilyWords(props.form);
  const spoken = useSpoken();
  const people = whoCanAnswer(persons, today).map((person): Choice => {
    const name = person.answers[CORE.name];
    return {
      id: person.id,
      words: spoken(...words.person(person)),
      names: typeof name === 'string' ? [name] : [],
    };
  });
  return <FormPage {...props} title="household.respondent_title" people={people} />;
}
