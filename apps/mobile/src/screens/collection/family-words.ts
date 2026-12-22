import { useFormat, useLanguage, useSpoken, type Words } from '@/i18n';
import type { CollectionState } from '@/services/collection';
import { ageOn, CORE, saidBy, type Question, type Said } from '@/services/form-engine';
import type { Answer, Person } from '@/services/record-store/types';
import { normaliseForSave } from '@/services/text/normalise';

/** A person of the family by name, as it will be saved, or by number while there is none. */
export function nameWords(persons: readonly Person[], id: string): Exclude<Words, string> {
  const at = persons.findIndex((one) => one.id === id);
  const typed = persons[at]?.answers[CORE.name];
  const name = typeof typed === 'string' ? normaliseForSave(typed) : '';
  return name === '' ? { key: 'form.person', values: { number: String(at + 1) } } : { text: name };
}

/** What was answered, and who the people of the family are, in the member's language. */
export function useFamilyWords({
  definition,
  persons,
  today,
}: Pick<CollectionState, 'definition' | 'persons' | 'today'>) {
  const language = useLanguage();
  const format = useFormat();
  const spoken = useSpoken();
  const ageWords = (age: number): Words => ({ key: 'household.age', count: age });

  function wordsOf(said: Said): Words {
    if ('option' in said) return { text: said.option[language] };
    if ('day' in said) return { text: format.calendarDate(said.day) };
    if ('age' in said) return ageWords(said.age);
    return 'person' in said ? nameWords(persons, said.person) : said;
  }
  /** Null where nothing was answered. */
  function answer(question: Question, given: Answer | undefined): Words | null {
    if (definition === null) return null;
    const said = saidBy(definition, question, given, { today, persons });
    return said.length === 0 ? null : spoken(...said.map(wordsOf));
  }
  const relation = definition?.questions.find(({ code }) => code === CORE.relation);

  return {
    answer,
    /** Name and relation, as far as they are known, and the age where it is asked for. */
    person({ id, answers }: Person, { withAge = false } = {}): readonly Words[] {
      const related = relation === undefined ? null : answer(relation, answers[relation.code]);
      const age = withAge ? ageOn(answers[CORE.birth], today) : null;
      return [
        nameWords(persons, id),
        ...(related === null ? [] : [related]),
        ...(age === null ? [] : [ageWords(age)]),
      ];
    },
  };
}
