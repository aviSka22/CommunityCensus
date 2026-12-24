/**
 * Fills in one step of the form, again and again, until it is killed: the other half of
 * kill.test.ts. It says what stands on the screen before anything of it can be written, and says
 * again when all of it is.
 *
 *   node --import src/storage/node/typescript.mjs answer-until-killed.ts <folder> <keys as JSON>
 */
import { writeSync } from 'node:fs';
import { setTimeout as wait } from 'node:timers/promises';

import type { Answer } from '@/services/record-store/types';
import { PhoneFolder } from '@/storage/node/phone';

import { pageOf, stepOfPage, type Page } from './pages';
import { appOn, HERE, openNewest, THERE } from './testing';
import type { CollectionState, QuestionAt } from './types';

/** What a draft has to bring back: the page, the question on it, and all that was given. */
export interface Standing extends Pick<
  CollectionState,
  'page' | 'look' | 'atHome' | 'place' | 'answers' | 'persons'
> {
  readonly is: 'shown' | 'kept';
  /** How often the step was filled in before. */
  readonly round: number;
}

const [, , folder = '', keys = '{}'] = process.argv;
const phone = new PhoneFolder(folder);
for (const [name, key] of Object.entries(JSON.parse(keys) as Record<string, string>)) {
  phone.keys.set(name, key);
}
const { flow } = await appOn(phone);

let round = 0;
/** The question that was answered last, since the member came to the page. */
let asked: QuestionAt | null = null;
function say(is: Standing['is'], goesTo?: Page): void {
  const { page, isChanging, atHome, place, answers, persons } = flow.state();
  const stands = goesTo ?? (isChanging ? 'review' : page);
  const line: Standing = { is, round, page: stands, look: asked, atHome, place, answers, persons };
  writeSync(1, `${JSON.stringify(line)}\n`);
}

/** All that was begun is on the storage: the flow says so, and nothing here waits any longer. */
async function written(): Promise<void> {
  await flow.tryAgain();
  say('kept');
}
async function act(does: () => unknown): Promise<void> {
  const done = does();
  say('shown');
  await done;
  await written();
}
/** The other page is shown only when that is written, so it is said before. */
async function go(does: () => unknown, to: Page): Promise<void> {
  asked = null;
  say('shown', to);
  await does();
  await written();
  const { page } = flow.state();
  if (page !== to) throw new Error(`The form stands at ${page}, and not at ${to}.`);
}
const tap = (code: string, answer: Answer, person: string | null = null) =>
  act(() => {
    asked = { at: code, person };
    flow.answer(code, answer, person);
  });
/** Letter by letter, and then the field is left. */
const type = (code: string, text: string, person: string | null = null) =>
  act(async () => {
    asked = { at: code, person };
    for (let length = 1; length <= text.length; length += 1) {
      flow.answer(code, text.slice(0, length), person);
      say('shown');
      await wait(1);
    }
    flow.leaveField(code, person);
  });
const next = (to: Page) => go(() => flow.next(), to);
const back = (to: Page) => go(() => flow.back(), to);
const change = (code: string, person: string | null = null) =>
  act(() => {
    const question = flow.state().definition?.questions.find((one) => one.code === code);
    if (question !== undefined) flow.change(pageOf(question), code, person);
  });

/** One time through all that a member can do in a step. Every second time it says the other thing. */
const STEPS = {
  async consent(isOdd: boolean) {
    await act(() => flow.meetAt(isOdd ? 'no' : 'yes'));
    await next('consent');
    await tap('consent_count', 'yes');
    await tap('consent_contact', isOdd ? 'no' : 'yes');
    await back('meeting');
  },
  place: (isOdd: boolean) => act(() => flow.choosePlace(isOdd ? THERE : HERE)),
  async household(isOdd: boolean) {
    await tap('sub_community', isOdd ? 'sc09' : 'sc04');
    await type('head_name', isOdd ? 'ಎನ್. ಮಹೇಶ' : 'Sample');
    await type('mobile', isOdd ? '0987654321' : '0912345678');
    await tap('ration_card', isOdd ? 'apl' : 'bpl');
  },
  async members(isOdd: boolean) {
    for (const { id, answers } of flow.state().persons) {
      await type('name', isOdd ? 'ಸೀತಾ ಆರ್.' : 'Sample', id);
      // The boy who goes to school stays one, or the form would ask more of him.
      const isChild = answers['studying'] === 'yes';
      const birth = isChild
        ? { birth_date: isOdd ? '2013-07-02' : '2012-06-01' }
        : { age: isOdd ? 31 : 45 };
      await act(() => {
        asked = { at: 'birth', person: id };
        flow.answer('birth', birth, id);
        flow.leaveField('birth', id);
      });
      if (!isChild) await tap('work', isOdd ? 'home' : 'own_farm', id);
    }
    await act(() => flow.addPerson());
    await act(() => flow.removePerson(flow.state().persons.at(-1)?.id ?? ''));
    await next('respondent');
    await tap('respondent', flow.state().persons[isOdd ? 1 : 0]?.id ?? null);
    await back('members');
  },
  async review(isOdd: boolean) {
    await change('mobile');
    await type('mobile', isOdd ? '0987654321' : '0912345678');
    await next('review');
    const person = flow.state().persons[2]?.id ?? null;
    await change('work', person);
    await tap('work', isOdd ? 'home' : 'own_farm', person);
    await next('review');
  },
};

await openNewest(flow);
say('kept');
const fill = STEPS[stepOfPage(flow.state().page)];
for (; ; round += 1) await fill(round % 2 === 0);
