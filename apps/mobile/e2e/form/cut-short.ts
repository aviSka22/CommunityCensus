/** The flows that end the app while an answer is given (S13). */
import { setTimeout as pause } from 'node:timers/promises';

import { fiveNumber, HOUSEHOLDS, TEXTS, type Check } from './check.ts';
import type { Fillable } from './given.ts';
import { around, FIRST_AIM, steer, whichOf, type Aim, type Fate, type Stands } from './kills.ts';
import {
  closeApp,
  input,
  inputAndKill,
  screenWith,
  spotOf,
  tap,
  tapOn,
  withApp,
  type App,
} from './phone.ts';
import { middleOf } from './said.ts';
import { stepsOf, type AtStep, type Hand } from './steps.ts';

/** At each of the five steps. */
const KILLS = Number(process.env['FORM_STEP_KILLS'] ?? 20);
/** For what the phone does by itself, such as to bring up its keyboard. */
export const PAUSE_MS = Number(process.env['FORM_PAUSE_MS'] ?? 1000);
/** The app writes down what was typed so long after the last key (`TYPING_PAUSE_MS` there). */
const AFTER_TYPING: Aim = { ...FIRST_AIM, wait: FIRST_AIM.wait + 1000 };

/** The questions of such a family at which it is ended. */
export const stepsWith = ({ household }: Fillable) =>
  stepsOf(household, `${HOUSEHOLDS.at(-1)?.place.village_id}`, TEXTS);

/** The form of a family at one of its steps. Whoever opens it here has ended the app before. */
export function at(step: AtStep, family: Fillable, app: App, appId: string) {
  /**
   * Goes to where this answer is given, and gives the words of `input` that give it. The form has
   * just opened, so its question has to be in sight already.
   */
  async function leadTo(hand: Hand): Promise<string> {
    const screen = screenWith(step.sight);
    const spot = (id: string, within?: string) =>
      middleOf(id, screen, within) ?? spotOf(id, within);
    for (const id of step.way) tap(spot(id));
    const typed = 'keys' in hand ? 'keyevent KEYCODE_MOVE_END' : hand.typed;
    if (typed !== undefined) {
      await pause(PAUSE_MS);
      input(typed);
    }
    if ('keys' in hand) return hand.keys;
    // Not where it stood before the list was searched.
    if (typed !== undefined) await pause(PAUSE_MS);
    return tapOn(spot(hand.choice, step.within));
  }
  /** Gives an answer, and leaves the app all the time that it needs. */
  async function give(hand: Hand): Promise<Stands> {
    input(await leadTo(hand));
    await pause(PAUSE_MS * 3);
    closeApp(appId);
    return app.reopened();
  }
  return {
    /** Fills the form up to this step. It opens with all that was given, at the last question. */
    async filled(isFirst: boolean): Promise<Stands> {
      const { page, question, card } = step;
      closeApp(appId);
      const all = await app.fill(family.name, 'filled', {
        until: page,
        // The page of the place asks nothing else.
        ...(question === page ? {} : { at: question }),
        ...(isFirst ? { beside: 'yes' } : {}),
      });
      closeApp(appId);
      const stands = await app.reopened();
      whichOf(stands, [{ page, question, card, all, others: stands.others }]);
      return stands;
    },
    give,
    giveOther: () => give(step.other),
    leadToOther: () => leadTo(step.other),
    /** Kills the app so long after an answer. */
    async cut(hand: Hand, wait: number): Promise<Stands> {
      inputAndKill(appId, await leadTo(hand), wait);
      return app.reopened();
    },
  };
}

/**
 * Both ways in which the form can open at a step are read from the phone first, in peace. Then each
 * kill falls around the moment at which the other answer is written.
 */
async function killsAt(
  step: AtStep,
  family: Fillable,
  app: App,
  appId: string,
  isFirst: boolean,
): Promise<string> {
  const { question } = step;
  const { filled, give, cut } = at(step, family, app, appId);
  const given = await filled(isFirst);
  const other = await give(step.other);
  whichOf(other, [{ ...given, all: other.all }]);
  if (other.all === given.all) throw new Error(`${question} took no other answer in peace`);
  const known = [given, other];
  let now = 1;
  let aim = 'keys' in step.other ? AFTER_TYPING : FIRST_AIM;
  const fell = { kept: 0, saved: 0 };
  for (let kill = 0; kill < KILLS; kill += 1) {
    const stands = await cut(now === 0 ? step.other : step.given, around(aim, Math.random()));
    const found = whichOf(stands, known);
    const fate: Fate = found === now ? 'kept' : 'saved';
    fell[fate] += 1;
    aim = steer(aim, fate);
    now = found;
  }
  if (fell.kept === 0) throw new Error(`no kill fell before ${question} was written`);
  if (fell.saved === 0) throw new Error(`no kill fell after ${question} was written`);
  // The next step goes on with what the family said.
  if (now === 1) whichOf(await give(step.given), [given]);
  screenWith(step.sight);
  return `${question} ${fell.kept} before and ${fell.saved} after`;
}

/** Five times twenty kills in one form, each at the question that is answered in that moment. */
export const killEachStep: Check = ({ appId }) =>
  withApp(appId, async (app) => {
    const before = await app.stored();
    const five = fiveNumber(before.records);
    const steps = stepsWith(five);
    const fell: string[] = [];
    for (const step of steps) fell.push(await killsAt(step, five, app, appId, fell.length === 0));
    // The family is saved in peace. The app says itself that every answer stands there.
    closeApp(appId);
    await app.fill(five.name, 'kept');
    tap(spotOf('save'));
    spotOf('reference');
    const { records, verified, unfinished } = await app.stored();
    if (records !== before.records + 1 || verified !== records) {
      throw new Error(`${records} held after ${before.records}, ${verified} verified`);
    }
    if (unfinished.size !== before.unfinished.size) {
      throw new Error(`${unfinished.size} unfinished after ${before.unfinished.size}`);
    }
    const kills = KILLS * steps.length;
    return [
      `${kills} of ${kills} kills left the form at its question, in sight, with every answer but at`,
      `most the one that was being given (killed before it was written, or after it:`,
      `${fell.join(', ')}); the family was then saved with all that it had said`,
    ].join(' ');
  });
