/** @jest-environment node */
import type { Answer } from '@/services/record-store/types';
import { failing, PhoneFolder } from '@/storage/node/phone';

import type { Page } from './pages';
import {
  appOn,
  familyOf,
  fillPage,
  fillUpTo,
  HERE,
  openNewest,
  quiet,
  THERE,
  type App,
} from './testing';

const FAMILY = familyOf(5);

/** What stands before the member when the app is ended now, and started again. */
async function reopened(phone: PhoneFolder) {
  await quiet();
  const { flow } = await appOn(phone.twin());
  await openNewest(flow);
  const { stage, page, look, openCard, trouble } = flow.state();
  expect({ stage, trouble }).toEqual({ stage: 'form', trouble: null });
  return { page, look, openCard };
}
const atBeginning = (page: Page, openCard: string | null = null) => ({
  page,
  look: null,
  openCard,
});
const at = (page: Page, code: string, person: string | null = null) => ({
  page,
  look: { at: code, person },
  openCard: page === 'members' ? person : null,
});

/** A form that stands at the beginning of a page, on a phone of its own. */
async function formAt(page: Page) {
  const phone = new PhoneFolder();
  const app = await appOn(phone);
  await fillUpTo(app, page, FAMILY);
  return { ...app, phone, again: () => reopened(phone) };
}
const idAt = ({ flow }: Pick<App, 'flow'>, card: number) => flow.state().persons[card]?.id ?? '';

describe('a draft that is opened again stands', () => {
  it('at the question of the household that was answered last, on every page that has some', async () => {
    const { flow, again } = await formAt('meeting');
    expect(await again()).toEqual(atBeginning('meeting'));
    for (const page of ['meeting', 'consent', 'place', 'household'] as const) {
      expect(flow.state().page).toBe(page);
      expect(await again()).toEqual(atBeginning(page));
      const answers: Record<string, Answer> =
        page === 'consent'
          ? { consent_count: 'yes', consent_contact: 'no' }
          : page === 'household'
            ? FAMILY.household
            : {};
      for (const [code, answer] of Object.entries(answers)) {
        flow.answer(code, answer);
        flow.leaveField(code);
        expect(await again()).toEqual(at(page, code));
      }
      fillPage(flow, FAMILY);
      await flow.next();
    }
    expect(flow.state().page).toBe('members');
  });

  it('at the page alone where the family is met and where it lives, which are one question', async () => {
    const { flow, again } = await formAt('place');
    flow.choosePlace(THERE);
    expect(await again()).toEqual(atBeginning('place'));
    flow.choosePlace(HERE);
    flow.back();
    expect(await again()).toEqual(atBeginning('consent'));
  });

  it('at the card and the question of the person who was asked last', async () => {
    const app = await formAt('members');
    const { flow, again } = app;
    // The first card with something missing is open on arrival: that of the head.
    expect(await again()).toEqual(atBeginning('members', idAt(app, 0)));
    fillPage(flow, FAMILY);
    expect(await again()).toMatchObject({ look: { person: idAt(app, 4) } });
    for (const [card, code, answer] of [
      [2, 'birth', { age: 23 }],
      [0, 'work', 'home'],
      [4, 'name', 'Sample'],
      [1, 'relation', 'mother'],
    ] as const) {
      flow.answer(code, answer, idAt(app, card));
      flow.leaveField(code, idAt(app, card));
      expect(await again()).toEqual(at('members', code, idAt(app, card)));
    }
    // One more card is no answer. When the person goes, the question to them goes too.
    flow.addPerson();
    expect(await again()).toEqual(at('members', 'relation', idAt(app, 1)));
    flow.removePerson(idAt(app, 1));
    expect(await again()).toEqual(atBeginning('members', idAt(app, 4)));
  });

  it('at who answers, once that was tapped', async () => {
    const app = await formAt('respondent');
    // The head was chosen by the form, and by nobody on the page.
    expect(await app.again()).toEqual(atBeginning('respondent'));
    app.flow.answer('respondent', idAt(app, 1));
    expect(await app.again()).toEqual(at('respondent', 'respondent'));
  });

  it('at Review, also where a change from there was under way', async () => {
    const app = await formAt('review');
    const { flow, again } = app;
    expect(await again()).toEqual(atBeginning('review'));
    flow.change('household', 'mobile');
    expect(await again()).toEqual(atBeginning('review'));
    flow.answer('mobile', '0987654321');
    flow.leaveField('mobile');
    expect(await again()).toEqual(at('review', 'mobile'));
    await flow.next();
    expect(await again()).toEqual(atBeginning('review'));
    flow.change('members', 'birth', idAt(app, 1));
    flow.answer('birth', { age: 48 }, idAt(app, 1));
    flow.leaveField('birth', idAt(app, 1));
    expect(await again()).toEqual(at('review', 'birth', idAt(app, 1)));
  });

  it('at the page that the member went to while the last answer was still being typed', async () => {
    const { flow, again, store } = await formAt('household');
    fillPage(flow, FAMILY);
    // No field says that it was left: the keyboard is still open when Next is pressed.
    flow.answer('mobile', '0987654321');
    await flow.next();
    expect(flow.state().page).toBe('members');
    expect(await again()).toMatchObject({ page: 'members', look: null });
    flow.answer('name', 'Sample', idAt({ flow }, 0));
    flow.back();
    expect(await again()).toEqual(atBeginning('household'));
    const [draft] = await store.listDrafts();
    expect(draft?.answers['mobile']).toBe('0987654321');
    expect(draft?.persons[0]?.answers['name']).toBe('Sample');
  });

  it('at the page that came once a full phone had room, though an answer was given after Next', async () => {
    const { flow, phone, again, store } = await formAt('respondent');
    phone.fault = failing(/INSERT|UPDATE|DELETE/, 13);
    await flow.next();
    expect(flow.state()).toMatchObject({ page: 'respondent', trouble: { isFull: true } });
    flow.answer('respondent', idAt({ flow }, 1));
    await quiet();
    phone.fault = () => undefined;
    await flow.tryAgain();
    expect(flow.state()).toMatchObject({ page: 'review', trouble: null });
    expect((await store.listDrafts())[0]?.answers['respondent']).toBe(idAt({ flow }, 1));
    expect(await again()).toEqual(atBeginning('review'));
  });

  it('at its first page where this app does not know the one that it stood on', async () => {
    const { store, again } = await formAt('household');
    const [draft] = await store.listDrafts();
    const elsewhere = { page: 'of_a_later_app', person: null, code: 'mobile' };
    await store.updateDraft(draft?.recordId ?? '', (content) => content, elsewhere);
    expect(await again()).toEqual(atBeginning('meeting'));
  });
});
