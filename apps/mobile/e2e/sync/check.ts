/** What each flow of the sending is given, and what several of them do with both sides. */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';

import { screenNow } from '../adb.ts';
import { flow, type Flow } from '../form/household.ts';
import { tap } from '../form/phone.ts';
import type { Spot } from '../form/said.ts';

import { mustAccountFor, mustAllBeSent, type Both } from './holdings.ts';
import { syncNow, type App, type Phone } from './phone.ts';
import { AT_ONCE, type Relay } from './relay.ts';
import type { Held, Server } from './server.ts';

export const setting = (name: string, usual: number) => Number(process.env[name] ?? usual);
/** In this time a run begins that a link, a start or a save has asked for. */
const QUIET_MS = setting('SYNC_QUIET_MS', 700);
/** Longer than the phone takes to check a batch of receipts, before it sends the next. */
export const SENT_MS = setting('SYNC_SENT_MS', 4_000);
const PATIENCE_MS = setting('SYNC_PATIENCE_MS', 60_000);

/** What the self-check screen enters at a time, and what one request holds. */
export const TWENTY = 20;

export interface Run {
  readonly appId: string;
  readonly phone: Phone;
  readonly relay: Relay;
  readonly server: Server;
  /** These flows one after another, as one run. Throws when one fails. */
  readonly maestro: (flows: readonly Flow[], env?: Readonly<Record<string, string>>) => void;
  /** Who signed in last: the first member of the server, the second and so on. */
  member: number;
  /** Households that were entered since the last fresh install. */
  entered: number;
  /** What the server held at that time. */
  before: Pick<Held, 'stored' | 'held'>;
}
/** What it found, in a few words. Throws when something is wrong. */
export type Check = (run: Run) => Promise<string>;

export const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

export async function until(what: string, isSo: () => boolean | Promise<boolean>): Promise<void> {
  const last = Date.now() + PATIENCE_MS;
  while (!(await isSo())) {
    if (Date.now() > last) throw new Error(`not within ${PATIENCE_MS / 1000} s: ${what}`);
    await pause(50);
  }
}

/** Signs a member in with the code of the stand-in, from the mobile number on, or from `before`. */
export function signInAs(run: Run, member: number, ...before: readonly Flow[]): void {
  const { mobile, code } = run.server;
  run.member = member;
  run.maestro([...before, flow('../parts/ask-for-code')], { MOBILE: mobile(member) });
  run.maestro([flow('../parts/enter-code')], { CODE: code(member) });
}
/** The next member. After the last one, as after many failures, the first comes again. */
export const signInNext = (run: Run, ...before: readonly Flow[]) =>
  signInAs(run, (run.member % run.server.members) + 1, ...before);

/**
 * To the mobile number, where somebody is signed in already. An address asks for a run, as every one
 * does, so the road is shut until that is over: nothing goes in the name of the member before.
 */
export async function leadToSignIn({ relay, maestro }: Run): Promise<void> {
  await relay.shut();
  maestro([flow('../parts/sign-in-again')]);
  await relay.quiet(QUIET_MS);
  await relay.open(AT_ONCE);
}

/** The app as on a new phone, and a member who signs in. */
export async function signIn(run: Run): Promise<void> {
  run.phone.comeBack();
  run.phone.network(true);
  await run.relay.open(AT_ONCE);
  signInNext(run, flow('fresh'));
  run.phone.trustTheServer();
  run.entered = 0;
  run.before = await run.server.holds();
}

export async function loseNetwork({ relay, phone }: Run): Promise<void> {
  await relay.cut();
  phone.network(false);
}

/** Tells a phone that asks nothing from one whose requests come to nothing. */
export const askedTheServer = ({ relay }: Run, passed: number) =>
  until('Sync now has asked the server', async () => (await relay.passed()) > passed);

/** What the server holds since the last fresh install. */
export async function heldNow({ server, before }: Run): Promise<Held> {
  const { stored, held, ...others } = await server.holds();
  return { ...others, stored: stored - before.stored, held: held - before.held };
}

/** What both sides hold now, with every household accounted for. */
export async function look(run: Run, app: App): Promise<Both> {
  const phone = await app.holdings();
  const { held, ...others } = await run.server.holds();
  const both = { phone, server: { ...others, held: held - run.before.held } };
  mustAccountFor(run.entered, run.before.stored, both);
  return both;
}

/**
 * They stay on the phone until the road is open. It is cut and not only shut: over a connection that
 * the app still has they would go at once, whatever the date of the phone is by then.
 */
export async function enterTwenty(run: Run, app: App): Promise<Both> {
  await run.relay.cut();
  await app.enter();
  run.entered += TWENTY;
  return look(run, app);
}
export async function enterUntil(waiting: number, run: Run, app: App): Promise<Both> {
  let both: Both;
  do both = await enterTwenty(run, app);
  while (both.phone.saved < waiting);
  return both;
}

/** With the road shut: Sync details stands there, and the app begins to send nothing by itself. */
export async function ready({ relay }: Run, app: App, known: Spot | null = null): Promise<Spot> {
  app.syncDetails();
  const spot = known ?? syncNow();
  await relay.quiet(QUIET_MS);
  return spot;
}

/** With the road shut. Gives what lets the app send: nothing here can tap on an iPhone. */
async function toSend(run: Run, app: App): Promise<() => void> {
  if (run.phone.process !== null) return () => app.beginToSend();
  const spot = await ready(run, app);
  return () => void tap(spot);
}

/** Sync now, in peace. Whatever it leaves behind is a fault. */
export async function sendTheRest(run: Run, app: App): Promise<Both> {
  const { relay } = run;
  await relay.shut();
  const send = await toSend(run, app);
  const passed = await relay.passed();
  await relay.open(AT_ONCE);
  send();
  await askedTheServer(run, passed);
  // A slow phone rests between two batches. What it has left behind in the end is told below.
  const last = Date.now() + PATIENCE_MS;
  while ((await heldNow(run)).stored < run.entered && Date.now() < last) await pause(50);
  await relay.quiet(SENT_MS);
  await relay.shut();
  const both = await look(run, app);
  mustAllBeSent(run.entered, run.before.stored, both);
  return both;
}

const ENGLISH = path.join(import.meta.dirname, '../../src/i18n/en.json');
const TEXTS = JSON.parse(readFileSync(ENGLISH, 'utf8')) as Readonly<Record<string, string>>;
/** The page shows this text of the app, which speaks English in these flows. */
export async function untilItSays(key: string): Promise<void> {
  const words = TEXTS[key];
  if (words === undefined) throw new Error(`the app has no text ${key}`);
  await until(`the page says "${words}"`, () => screenNow().includes(words));
}
