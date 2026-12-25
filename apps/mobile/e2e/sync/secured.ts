/** The flow in which the phone lets go of the households that are safe elsewhere (S17). */
import { closeApp } from '../form/phone.ts';

import { enterTwenty, look, sendTheRest, TWENTY, type Check } from './check.ts';
import { filesOf } from './files.ts';
import { withApp } from './phone.ts';
import { AT_ONCE } from './relay.ts';

/** So long after they were secured (sync-protocol, section 10). */
const DAYS = 7;
/** One check-in asks the server whether it still has so many. */
const MOST_IN_ONE = 500;
/** Each household that goes leaves at least so much room in the file, or its details are still there. */
const LEAST_BYTES = 1000;

export const secureAndTrim: Check = (run) => {
  const { appId, relay, server } = run;
  const files = filesOf(run);
  return withApp(run, async (app) => {
    await relay.shut();
    await enterTwenty(run, app);
    const { all } = (await sendTheRest(run, app)).phone;

    /** By now the phone has heard the server's time, and has asked for each that is due by it. */
    async function mustHaveLetGo(count: number, when: string): Promise<void> {
      for (let asked = -MOST_IN_ONE; asked < all; asked += MOST_IN_ONE) {
        const ending = await app.send();
        if (ending !== 'all_sent') throw new Error(`${when}, a run ended as ${ending}`);
      }
      const { secured, trimmed } = (await look(run, app)).phone;
      if (trimmed === count && secured === all - count) return;
      throw new Error(`${when}, ${secured} of ${all} are secured and ${trimmed} are let go`);
    }

    await relay.open(AT_ONCE);
    let freed: number;
    try {
      await server.secure();
      await mustHaveLetGo(0, 'with a marker over all of them');
      server.setAhead(DAYS - 1);
      await mustHaveLetGo(0, `${DAYS - 1} days later`);
      // A start brings into the file what stands in the log beside it.
      closeApp(appId);
      await look(run, app);
      const before = files.size();
      server.setAhead(DAYS);
      await mustHaveLetGo(all, `${DAYS} days later`);
      freed = before - files.size();
    } finally {
      server.setAhead(0);
    }
    if (freed < all * LEAST_BYTES) {
      throw new Error(`${all} were let go, and the file is only ${freed} bytes smaller`);
    }

    // The file was written anew. The app starts with it, and goes on.
    closeApp(appId);
    await look(run, app);
    await relay.shut();
    await enterTwenty(run, app);
    const { trimmed, received } = (await sendTheRest(run, app)).phone;
    if (trimmed !== all || received !== TWENTY) {
      throw new Error(`after that, ${trimmed} of ${all} are let go, and ${received} are received`);
    }
    return [
      `${all} households were secured by a stand-in marker, and all of them were there with their`,
      `right bytes ${DAYS - 1} days later; after ${DAYS} days by the server's clock ${trimmed} of ${all}`,
      `were let go, the file is ${Math.round(freed / 1024)} KB smaller, and the phone still counts`,
      `each of them; ${received} of ${TWENTY} that came afterwards were saved and sent`,
    ].join(' ');
  });
};
