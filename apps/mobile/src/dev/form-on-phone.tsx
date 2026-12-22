import { act, fireEvent, screen, within } from '@testing-library/react-native';

import { CollectionScreen } from '@/screens/collection/Collection';
import { CollectionProvider, type Collection, type Page } from '@/services/collection';
import {
  answerFor,
  appOn,
  familyOf,
  fillPage,
  fillUpTo,
  quiet,
  type App,
  type Family,
} from '@/services/collection/testing';
import type { FormDefinition } from '@/services/form-engine';
import type { Answers } from '@/services/record-store/types';
import { failing, PhoneFolder } from '@/storage/node/phone';

import { renderIn, type Cell } from './render';

interface Opened extends Partial<Cell> {
  /** The pages before this one are filled in with this family, without drawing them. */
  readonly at?: Page;
  readonly family?: Family;
  /** So is the page itself. A test types only what it is about: every letter draws the page. */
  readonly isFilled?: boolean;
  readonly phone?: PhoneFolder;
  /** The form in place of version 1. */
  readonly definition?: FormDefinition;
}

export const draw = ({ flow }: App, cell: Partial<Cell> = {}) =>
  renderIn(
    { language: 'en', theme: 'light', textSize: 'normal', ...cell },
    <CollectionProvider flow={flow}>
      <CollectionScreen />
    </CollectionProvider>,
  );

/** The form as the app draws it, on a phone of its own: from the screens down to the file. */
export async function openForm({
  at = 'meeting',
  family = familyOf(5),
  isFilled = false,
  phone = new PhoneFolder(),
  definition,
  ...cell
}: Opened = {}) {
  const app = await appOn(phone);
  if (definition !== undefined) {
    const { version_no: versionNo } = definition;
    app.world.versions = [{ versionNo, status: 'published', startsAt: null, definition }];
  }
  await fillUpTo(app, at, family);
  if (isFilled) fillPage(app.flow, family);
  await draw(app, cell);
  return { ...app, phone };
}

/** From now on the phone is full and writes nothing more, or has room again. */
export function setFull(phone: PhoneFolder, isFull: boolean) {
  phone.fault = isFull ? failing(/INSERT|UPDATE|DELETE/, 13) : () => undefined;
}

/** What was begun by it is on the storage, and what follows from that is on the screen. */
const done = () => act(quiet);
type Element = ReturnType<typeof screen.getByTestId>;

export async function tap(element: Element) {
  await fireEvent.press(element);
  await done();
}
export const press = (testID: string) => tap(screen.getByTestId(testID));
/** Writes in place of what stood there, and leaves the field. */
export async function write(testID: string, text: string) {
  await fireEvent.changeText(screen.getByTestId(testID), text);
  await fireEvent(screen.getByTestId(testID), 'blur');
  await done();
}

/** One question of the page. */
export const field = (code: string) => within(screen.getByTestId(`field-${code}`));
/** One answer of one question: several questions of a page have a Yes. */
export const option = (code: string, answer: string) => field(code).getByTestId(`choice-${answer}`);
export const answer = (code: string, given: string) => tap(option(code, given));
/** A long list, and the relation, open over the page. */
export async function pick(code: string, given: string) {
  await press(`field-${code}`);
  await press(`choice-${given}`);
}

const TYPED = new Set(['name', 'own_mobile']);
const LISTS = new Set(['relation', 'education', 'work', 'study_class']);
async function writeBirth({ age, birth_date: date = '' }: Partial<Record<string, unknown>>) {
  if (age !== undefined) return write('age', String(age));
  const [year = '', month = '', day = ''] = String(date).split('-');
  await write('day', day);
  await write('month', month);
  await write('year', year);
}
/** Everything that a family answers about one person, on the card that stands open. */
export async function fillCard(answers: Answers) {
  for (const [code, given] of Object.entries(answers)) {
    if (code === 'birth') await writeBirth(given as Record<string, unknown>);
    else if (TYPED.has(code)) await write(`field-${code}`, String(given));
    else if (LISTS.has(code)) await pick(code, String(given));
    else await answer(code, String(given));
  }
}

/** The same without the hand, where a test is not about it: the page is drawn once for them all. */
export const giveCard = (flow: Collection, id: string, answers: Answers) =>
  act(async () => {
    answerFor(flow, id, answers);
    await quiet();
  });

/** The options that are chosen, of every question on the page, in its order. */
export const chosen = () =>
  screen
    .queryAllByRole('radio', { checked: true })
    .map(({ props }) => String(props['testID']).replace('choice-', ''));
/** What is wrong, as the page says it, in its order. */
export const problems = () =>
  screen.queryAllByTestId('question-error').map(({ children }) => children[0]);
