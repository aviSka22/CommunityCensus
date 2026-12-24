/** The flow in which somebody sets the clock of the phone while its households wait (S16). */
import { closeApp } from '../form/phone.ts';

import {
  enterTwenty,
  look,
  messageOf,
  sendTheRest,
  TWENTY,
  untilItSays,
  type Check,
  type Run,
} from './check.ts';
import { withApp, type App } from './phone.ts';
import { AT_ONCE } from './relay.ts';

const DAY = 24 * 60 * 60 * 1000;
/** The certificate of a job counts from two days ago to sixty days on (`tools/phone/job-server`). */
const JUMPS = [
  { name: 'a day back', by: -DAY, isTooFar: false },
  { name: 'three years back', by: -3 * 365 * DAY, isTooFar: true },
  { name: 'thirty days on', by: 30 * DAY, isTooFar: false },
];
/** For the commands on their way. The clock itself goes as it should. */
const INACCURACY_MS = 60_000;

function mustBeOff(run: Run, by: number): void {
  const off = run.phone.clock();
  if (Math.abs(off - by) > INACCURACY_MS) {
    const inDays = (time: number) => (time / DAY).toFixed(1);
    throw new Error(`the phone's clock is ${inDays(off)} days off, and not ${inDays(by)}`);
  }
}

/** Nothing can be sent before the date is right. The app says so, and holds every household. */
async function mustWaitForTheDate(run: Run, app: App, waiting: number): Promise<void> {
  // One that starts anew has no connection to go on with, so it has to look at the certificate.
  closeApp(run.appId);
  await run.relay.open(AT_ONCE);
  const ending = await app.send();
  if (ending !== 'certificate_date') throw new Error(`with such a date the run was: ${ending}`);
  app.home();
  await untilItSays('home.sync.check_date');
  await run.relay.shut();
  const { saved } = (await look(run, app)).phone;
  if (saved !== waiting) throw new Error(`${waiting - saved} were sent with such a date`);
}

export const clockJump: Check = async (run) => {
  const { phone, relay } = run;
  try {
    await withApp(run, async (app) => {
      for (const { name, by, isTooFar } of JUMPS) {
        try {
          await relay.shut();
          phone.setClock(0);
          await enterTwenty(run, app);
          phone.setClock(by);
          // Twenty wait that were saved by the right time, and twenty more come by the other one.
          const { saved } = (await enterTwenty(run, app)).phone;
          mustBeOff(run, by);
          if (isTooFar) {
            await mustWaitForTheDate(run, app, saved);
            mustBeOff(run, by);
            phone.setClock(0);
          }
          await sendTheRest(run, app);
          mustBeOff(run, isTooFar ? 0 : by);
        } catch (error) {
          throw new Error(`${name}: ${messageOf(error)}`);
        }
      }
    });
  } catch (error) {
    try {
      phone.setClock(0);
    } catch {
      // What went wrong first is what has to be said.
    }
    throw error;
  }
  phone.setClock(0);
  const each = TWENTY * 2;
  return [
    `with the clock set ${JUMPS.map(({ name }) => name).join(', ')}, while ${TWENTY} waited and`,
    `before ${TWENTY} more were saved, ${each} of ${each} arrived each time, none twice; three years`,
    `back the run ended as certificate_date, Home said that the date is to be checked, and all`,
    `${each} went once it was right`,
  ].join(' ');
};
