/**
 * The flows in which the phone itself comes between a member and the form (S13). The call and the
 * full storage are real. Only a real phone shows how its own call screen lies over the app in the
 * hand, and how the message of a full phone looks to a member who has filled it with pictures.
 */
import { setTimeout as pause } from 'node:timers/promises';

import { endedByACall } from './call.ts';
import {
  fiveNumber,
  mustHold,
  mustStand,
  storedNow,
  TEXTS,
  type Check,
  type Run,
} from './check.ts';
import { at, PAUSE_MS, stepsWith } from './cut-short.ts';
import { lastDiscarded } from './drafts.ts';
import { inputWhileFull } from './full.ts';
import { whichOf, type Stands } from './kills.ts';
import { closeApp, input, screenWith, withApp, type App } from './phone.ts';

/** For the app, to write an answer down and to draw what it says of it. */
const SETTLED_MS = PAUSE_MS * 3;
const LANGUAGES = ['kn', 'en'] as const;

/** Nothing but the answer to the question has changed, and that has. */
function mustHaveAnother(given: Stands, found: Stands, otherwise: string) {
  whichOf(found, [{ ...given, all: found.all }]);
  if (found.all === given.all) throw new Error(otherwise);
}

/** With one unfinished form more than before, which is thrown away when all of it was right. */
async function withOneForm(
  { appId, maestro }: Run,
  act: (app: App, step: ReturnType<typeof at>, given: Stands) => Promise<void>,
): Promise<number> {
  const before = await storedNow(appId);
  const { records } = before;
  mustHold(records, before);
  const five = fiveNumber(records);
  // On the last card of the family. The others are killed there too (`kill-each-step`).
  const onCard = stepsWith(five).find(({ page }) => page === 'members');
  if (onCard === undefined) throw new Error('no step has a card');
  await withApp(appId, async (app) => {
    const step = at(onCard, five, app, appId);
    await act(app, step, await step.filled(true));
    screenWith(onCard.sight);
  });
  maestro(lastDiscarded(five.household));
  mustHold(records, await storedNow(appId));
  return records;
}

/** `call-interrupt`: an answer is given, a call is taken, and Android ends the app behind it. */
export const callInterrupt: Check = async (run) => {
  const records = await withOneForm(run, async (app, { leadToOther }, given) => {
    input(await leadToOther());
    await pause(SETTLED_MS);
    await endedByACall(run.appId);
    mustHaveAnother(given, await app.reopened(), 'the answer before the call is gone');
  });
  return [
    `a call rang over the form and was answered, and Android ended the app out of sight; the form`,
    `opened again at its question, in sight, with every answer and the one given just before the`,
    `call; it was then discarded, and ${records} are held as before`,
  ].join(' ');
};

/** The page says that the phone is full, and that the earlier answers are safe. */
function mustSayFull(screen: string) {
  const isSaid = LANGUAGES.some((language) =>
    ['space.full', 'space.full_earlier'].every((key) =>
      screen.includes(`text="${TEXTS.text(key, language)}"`),
    ),
  );
  if (!isSaid) throw new Error('the page has an error, and does not say that the phone is full');
}

/** `storage-full-mid-form`: an answer is given while the phone can write nothing. */
export const storageFull: Check = async (run) => {
  const { appId } = run;
  const records = await withOneForm(run, async (app, { leadToOther, giveOther }, given) => {
    const { unfinished } = await app.stored();
    // Each start empties the log of the database, so the next answer needs room that is new.
    closeApp(appId);
    whichOf(await app.reopened(), [given]);
    inputWhileFull(await leadToOther(), SETTLED_MS / 1000);
    mustSayFull(screenWith('retry'));
    closeApp(appId);
    mustStand([...unfinished], await app.stored());
    closeApp(appId);
    whichOf(await app.reopened(), [given]);
    mustHaveAnother(given, await giveOther(), 'with room again the same answer is not kept either');
  });
  return [
    `with no room for one more block the page said that the phone is full and the earlier answers`,
    `are safe; the form was as before; with room again the same answer was kept; the form was then`,
    `discarded, and ${records} are held as before`,
  ].join(' ');
};
