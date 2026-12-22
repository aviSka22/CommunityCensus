import { addPeople, removePeople, untouched } from './acts';
import type { Desk } from './desk';
import type { Collection } from './types';

/** A slip of the finger does not ask for a thousand cards (engineering default). */
export const MOST_PEOPLE = 99;

type Members = Pick<Collection, 'setPeople' | 'addPerson' | 'removePerson' | 'openCard'>;

/** The cards of the people. The first one is the head, and always stays. */
export function createMembers(desk: Desk): Members {
  const isOpen = () => desk.state().stage === 'form';
  /** Each is written, in its order: none of them stands in for another. */
  let acts = 0;
  const nextAct = () => `people ${(acts += 1)}`;

  function add(count: number): readonly string[] {
    const ids = Array.from({ length: count }, () => desk.parts.random.uuid());
    desk.act(nextAct(), addPeople(ids, desk.today()));
    return ids;
  }
  function remove(ids: readonly string[]): void {
    desk.act(nextAct(), removePeople(ids));
    if (ids.includes(desk.state().openCard ?? '')) desk.set({ openCard: null });
  }

  return {
    setPeople(count) {
      const { persons } = desk.content();
      if (!isOpen() || !Number.isInteger(count) || count < 1) return;
      const more = Math.min(count, MOST_PEOPLE) - persons.length;
      if (more > 0) add(more);
      if (more >= 0) return;
      const gone = untouched(persons, -more);
      if (gone.length > 0) remove(gone);
    },
    addPerson() {
      if (!isOpen() || desk.content().persons.length >= MOST_PEOPLE) return;
      const [openCard = null] = add(1);
      desk.set({ openCard });
    },
    removePerson(id) {
      if (isOpen() && desk.content().persons[0]?.id !== id) remove([id]);
    },
    openCard(id) {
      if (isOpen()) desk.set({ openCard: id });
    },
  };
}
