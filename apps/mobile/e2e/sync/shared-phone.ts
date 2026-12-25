/** The flow in which another member signs in on a phone where households wait (S16). */
import {
  enterTwenty,
  leadToSignIn,
  SENT_MS,
  signInAs,
  signInNext,
  heldNow,
  TWENTY,
  until,
  type Check,
  type Run,
} from './check.ts';
import type { OnPhone } from './holdings.ts';
import { withApp } from './phone.ts';

/** So many households are in the list of who is signed in, and none of them waits. */
async function mustShow(run: Run, who: string, count: number): Promise<void> {
  const { all, saved, received, held, verified }: OnPhone = await withApp(run, (app) =>
    app.holdings(),
  );
  const isRight = all === count && saved === 0 && received + held === count;
  if (isRight && verified === `${count} of ${count}`) return;
  const shown = `${all} households, ${saved} of them waiting, ${verified} with their bytes`;
  throw new Error(`the phone shows the ${who} member ${shown}, and not ${count} that were sent`);
}

/** It begins with a fresh install, on which one member has signed in. */
export const sharedPhone: Check = async (run) => {
  const { relay } = run;
  const first = run.member;
  await withApp(run, (app) => enterTwenty(run, app));
  await leadToSignIn(run);
  signInNext(run);
  await until('the households of the first member are at the server', async () => {
    return (await heldNow(run)).stored >= TWENTY;
  });
  await relay.quiet(SENT_MS);
  const { stored, held, problems } = await heldNow(run);
  if (stored !== TWENTY || held !== TWENTY || problems.length > 0) {
    throw new Error(`the server: ${stored} stored, ${held} held; ${problems.join('; ')}`);
  }
  await mustShow(run, 'second', 0);

  await leadToSignIn(run);
  signInAs(run, first);
  await mustShow(run, 'first', TWENTY);
  return [
    `the ${TWENTY} households of the first member went once the second one had signed in, and the`,
    `server holds them; the phone shows the second one none, and the first one, who signed in`,
    `again, all of them`,
  ].join(' ');
};
