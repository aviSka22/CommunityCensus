/**
 * The flows in which the storage of the phone is in trouble (S16): no room for the receipts, a file
 * that a newer app has made, and a change of the file's structure that fails.
 */
import { setTimeout as pause } from 'node:timers/promises';

import { shell } from '../adb.ts';
import { inputWhileFull } from '../form/full.ts';
import { closeApp, tapOn } from '../form/phone.ts';

import {
  enterTwenty,
  look,
  ready,
  sendTheRest,
  setting,
  TWENTY,
  untilItSays,
  type Check,
} from './check.ts';
import { withApp } from './phone.ts';
import { AT_ONCE } from './relay.ts';

/** For so long there is no room: the answer comes, and its receipts cannot be written. */
const FULL_MS = setting('SYNC_FULL_MS', 10_000);

export const storageFullOnReceipt: Check = (run) =>
  withApp(run.appId, async (app) => {
    const { relay } = run;
    await relay.shut();
    const before = await enterTwenty(run, app);
    // Each start empties the log of the database, so whatever is written then needs new room (S13).
    closeApp(run.appId);
    const spot = await ready(run, app);
    await relay.open(AT_ONCE);
    inputWhileFull(tapOn(spot), FULL_MS / 1000);
    await relay.shut();
    const after = await look(run, app);
    const [stored, kept] = [
      after.server.stored - before.server.stored,
      after.phone.received - before.phone.received,
    ];
    if (stored === 0) throw new Error('nothing was sent while the phone was full');
    if (kept > 0) throw new Error(`${kept} receipts were kept on a phone that was full`);
    await sendTheRest(run, app);
    return [
      `${stored} households were stored by the server while the phone had no room for one more`,
      `block: ${after.phone.saved} still waited there, without a receipt; with room again they went`,
      `once more, and the server holds each of ${run.entered} once`,
    ].join(' ');
  });

const KEPT = '/data/local/tmp/census-kept';
/** All but what SQLite makes anew at each start. */
const OF_MEMBERS = "ls | grep '^member-' | grep -v 'shm$'";

/** The members' files of the app, for an adb that may do everything. The app must not run. */
function filesOf(appId: string) {
  const inside = (command: string) =>
    `${shell(`cd /data/data/${appId}/files/census-db && ${command}`)}`.trim();
  return {
    /** The checksum of each. */
    look: () => inside(`md5sum $(${OF_MEMBERS})`),
    keep: () =>
      void inside(`rm -rf ${KEPT} && mkdir ${KEPT} && cp $(${OF_MEMBERS}) ${KEPT} && echo kept`),
    /** Into the files that are there, so that they stay the app's own. */
    putBack: () =>
      void inside(`for one in $(${OF_MEMBERS}); do cat ${KEPT}/$one >$one || exit 1; done`),
  };
}

/** Longer than the first wait of the engine, with its random part. */
const CLOSED_MS = setting('SYNC_CLOSED_MS', 40_000);

export const newerSchema: Check = (run) => run.phone.asRoot(() => besideANewerFile(run));

const besideANewerFile: Check = (run) => {
  const { appId, relay } = run;
  const files = filesOf(appId);
  return withApp(appId, async (app) => {
    await relay.shut();
    const { server } = await enterTwenty(run, app);
    closeApp(appId);
    files.keep();
    const marked = await app.markStructure('newer');
    closeApp(appId);

    const before = files.look();
    const passed = await relay.passed();
    await relay.open(AT_ONCE);
    app.home();
    await untilItSays('gate.newerData.what');
    await pause(CLOSED_MS);
    closeApp(appId);
    await relay.shut();
    const asked = (await relay.passed()) - passed;
    if (asked > 0) throw new Error(`the app asked the server ${asked} times beside such a file`);
    if (files.look() !== before) throw new Error('the app wrote in a file that is newer than it');

    // No newer app is here that could go on with it, so the file of before takes its place again.
    files.putBack();
    const { stored } = (await sendTheRest(run, app)).server;
    return [
      `with the member's file marked ${marked} the app said that it is older than the records, and in`,
      `${CLOSED_MS / 1000} s it wrote nothing in the file and asked the server for nothing; with the`,
      `file of before in its place ${stored - server.stored} of ${TWENTY} went`,
    ].join(' ');
  });
};

export const migrationFailure: Check = (run) =>
  withApp(run.appId, async (app) => {
    await run.relay.shut();
    await enterTwenty(run, app);
    const marked = await app.markStructure('older');
    closeApp(run.appId);
    // This start tries the change and fails, for all that it adds is there. It puts the copy back.
    const { phone } = await look(run, app);
    await sendTheRest(run, app);
    const found = await app.markStructure('own');
    const [own, behind] = marked.split(' to ');
    if (found !== `${behind} to ${own}`) {
      throw new Error(`the file was marked ${marked}, and after the start it was ${found}`);
    }
    closeApp(run.appId);
    await look(run, app);
    return [
      `with the member's file marked ${marked} the change to ${own} failed at the start, and the copy`,
      `was put back: ${phone.saved} of ${phone.saved} waited there with their right bytes, and all`,
      `of them went`,
    ].join(' ');
  });
