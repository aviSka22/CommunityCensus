/** The flow in which another member signs in on a phone where households wait (S16). */
import { flow } from '../form/household.ts';

import {
  enterTwenty,
  ready,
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
import { AT_ONCE } from './relay.ts';

/** So many households are in the list of who is signed in, and none of them waits. */
async function mustShow(run: Run, who: string, count: number): Promise<void> {
  const { all, saved, received, held, verified }: OnPhone = await withApp(run.appId, (app) =>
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
  const again = flow('../parts/sign-in-again');
  const first = run.member;
  await relay.shut();
  await withApp(run.appId, async (app) => {
    await enterTwenty(run, app);
    await ready(run, app);
  });
  // The road opens while Sync details stands there and the app waits an hour for its next try. So nothing
  // goes in the name of the first member before the second one is signed in.
  await relay.open(AT_ONCE);
  signInNext(run, again);
  await until('the households of the first member are at the server', async () => {
    return (await heldNow(run)).stored >= TWENTY;
  });
  await relay.quiet(SENT_MS);
  const { stored, held, problems } = await heldNow(run);
  if (stored !== TWENTY || held !== TWENTY || problems.length > 0) {
    throw new Error(`the server: ${stored} stored, ${held} held; ${problems.join('; ')}`);
  }
  await mustShow(run, 'second', 0);

  await withApp(run.appId, async (app) => app.home());
  signInAs(run, first, again);
  await mustShow(run, 'first', TWENTY);
  return [
    `the ${TWENTY} households of the first member went once the second one had signed in, and the`,
    `server holds them; the phone shows the second one none, and the first one, who signed in`,
    `again, all of them`,
  ].join(' ');
};
