/**
 * Plays the flows of Maestro on something that stands in for a phone, step by step from the same
 * files. It knows the commands that the flows of this app use and refuses every other, so that no
 * flow passes here by a step that nobody looked at. It is stricter than Maestro in two things: a
 * name that nobody gives, and a tap that fits two things, are faults of the flow.
 */
import path from 'node:path';

import { callOf, stepsIn, type Step } from './flow-file';

export type Env = Readonly<Record<string, string>>;

/** One thing on the screen, as Maestro sees it. */
export interface Thing {
  /** The `testID`, or nothing. */
  readonly id: string;
  /** What stands there, and what a screen reader says of it. */
  readonly words: readonly string[];
  readonly selected: boolean;
  readonly enabled: boolean;
  /** How far inside the others it is. What it holds follows it in the list, further inside. */
  readonly depth: number;
  /** Where it lies, on a phone that has a layout. */
  readonly frame?: { readonly top: number; readonly height: number } | undefined;
}

/** What stands in for a phone, with the app on it. */
export interface Played<Its extends Thing = Thing> {
  readonly platform: 'Android' | 'iOS';
  /** Of the screen. Null where there is no layout, and all that is there is in sight. */
  readonly height: number | null;
  /** How often it is looked again for something that has not come yet. */
  readonly patience: number;
  /** Everything in sight, in the order of the page. */
  look(): Promise<readonly Its[]>;
  tap(thing: Its): Promise<void>;
  /** Into the field that was tapped last. */
  write(text: string): Promise<void>;
  erase(letters: number): Promise<void>;
  /** The key that ends the typing. */
  enter(): Promise<void>;
  scroll(direction: Direction): Promise<void>;
  /** A finger that goes from one height of the screen to another, in parts of it, in so long. */
  drag(from: number, to: number, ms: number): Promise<void>;
  open(link: string): Promise<void>;
  /** Starts the app anew. What it has stored stays. */
  launch(mayReadLocation: boolean): Promise<void>;
  /** The phone is here from now on, and knows it. */
  move(latitude: number, longitude: number): Promise<void>;
  stop(): Promise<void>;
  picture(name: string): Promise<void>;
  /** Lets some time go by: so many milliseconds, or as long as a page takes to open. */
  rest(ms?: number): Promise<void>;
}
export type Direction = 'UP' | 'DOWN';
const SECOND = 1000;

/** How a step names a thing. */
interface Wanted {
  readonly id?: string;
  readonly text?: string;
  readonly enabled?: boolean;
  readonly selected?: boolean;
  readonly childOf?: Wanted;
  /**
   * Here it stands directly before that thing, and not somewhere above it as on a phone. Only on a
   * phone that has a layout the two are compared as Maestro does it, by their upper edges.
   */
  readonly above?: Wanted;
  /** Its upper edge lies lower. Only on a phone that has a layout. */
  readonly below?: Wanted;
  /** The last of all that fit, on a phone the lowest: somewhere above, but nearest to it. */
  readonly index?: '-1';
}
const KNOWN = new Set(['id', 'text', 'enabled', 'selected', 'childOf', 'above', 'below', 'index']);

/** A whole word or line, in any writing of its letters. */
const fits = (pattern: string, value: string) =>
  new RegExp(`^(?:${pattern})$`, 'is').test(value.replaceAll('\n', ' '));

/** The things within this one: those that follow it and are further inside. */
function inside<Its extends Thing>(things: readonly Its[], outer: Its): readonly Its[] {
  const after = things.slice(things.indexOf(outer) + 1);
  const end = after.findIndex(({ depth }) => depth <= outer.depth);
  return end === -1 ? after : after.slice(0, end);
}

function fitting<Its extends Thing>(
  things: readonly Its[],
  { id, text, enabled, selected, childOf }: Omit<Wanted, 'above' | 'below' | 'index'>,
): readonly Its[] {
  const among =
    childOf === undefined
      ? things
      : matching(things, childOf).flatMap((outer) => inside(things, outer));
  const all = among.filter(
    (one) =>
      (id === undefined || (one.id !== '' && fits(id, one.id))) &&
      (text === undefined || one.words.some((words) => fits(text, words))) &&
      (enabled === undefined || one.enabled === enabled) &&
      (selected === undefined || one.selected === selected),
  );
  // Of two that fit, one in the other, the inner one is meant.
  return all.filter((one) => !inside(things, one).some((other) => all.includes(other)));
}

const topsOf = (things: readonly Thing[]) =>
  things.flatMap(({ frame }) => (frame === undefined ? [] : [frame.top]));

/** Those that lie higher than one of these things, or lower. */
function lying<Its extends Thing>(
  things: readonly Its[],
  { above, below, childOf, ...wanted }: Wanted,
): readonly Its[] {
  // Maestro looks for all of them within that one, where a bar of the page never stands.
  if (childOf !== undefined) throw new Error('compares with nothing outside of what holds it');
  const over = above && topsOf(matching(things, above));
  const under = below && topsOf(matching(things, below));
  return fitting(things, wanted).filter(({ frame: { top } = { top: NaN } }) => {
    const isAbove = over === undefined || over.some((other) => top < other);
    return isAbove && (under === undefined || under.some((other) => top > other));
  });
}

function matching<Its extends Thing>(things: readonly Its[], all: Wanted): readonly Its[] {
  const { above, below, index, ...wanted } = all;
  const hasLayout = things.some(({ frame }) => frame !== undefined);
  if (below !== undefined && !hasLayout) throw new Error('no layout says what lies lower');
  if (hasLayout && index === undefined && (above ?? below) !== undefined) return lying(things, all);
  if (above === undefined) return fitting(things, wanted).slice(Number(index ?? 0));
  const [lower] = matching(things, above);
  const before = lower === undefined ? [] : things.slice(0, things.indexOf(lower));
  if (index !== undefined) return fitting(before, wanted).slice(Number(index));
  const { text: _text, ...named } = wanted;
  const [nearest] = fitting(before, named).slice(-1);
  return fitting(things, wanted).filter((one) => one === nearest);
}

/** Maestro allows the app everything when it starts it, but for what the flow says of one thing. */
function mayReadLocation(permissions: Readonly<Record<string, unknown>> = { location: 'allow' }) {
  const { location, ...others } = permissions;
  if (Object.keys(others).length > 0 || (location !== 'allow' && location !== 'deny')) {
    throw new Error('only the location is allowed or denied here');
  }
  return location === 'allow';
}

/** Gives every `${NAME}` its value. */
function told(value: unknown, env: Env): unknown {
  if (typeof value === 'string') {
    return value.replaceAll(/\$\{(\w+)\}/g, (_all, name: string) => {
      const given = env[name];
      if (given === undefined) throw new Error(`nobody gives ${name}`);
      return given;
    });
  }
  if (Array.isArray(value)) return value.map((one) => told(one, env));
  if (typeof value !== 'object' || value === null) return value;
  return Object.fromEntries(Object.entries(value).map(([key, one]) => [key, told(one, env)]));
}

function asWanted(given: unknown): Wanted {
  if (typeof given === 'string') return { text: given };
  const wanted = given as Wanted;
  for (const key of Object.keys(wanted)) {
    if (!KNOWN.has(key)) throw new Error(`nothing here looks for "${key}"`);
  }
  if ((wanted.index ?? '-1') !== '-1') throw new Error('only the last can be asked for');
  return wanted;
}

type Frame = NonNullable<Thing['frame']>;
/** Maestro asks for the edges of the screen alone, and not for what lies over a thing. */
export function partInSight({ top, height }: Frame, screen: number): number {
  return Math.max(0, Math.min(top + height, screen) - Math.max(top, 0)) / height;
}
/** So often it moves on for `centerElement`. After that a thing may stand anywhere. */
const TRIES = 4;
/**
 * Whether Maestro 2.14.0 has scrolled far enough: the thing lies within the screen, or for
 * `centerElement` in the first seven tenths of it, on the way. It takes every `visibilityPercentage`
 * below 100 for 0: then it is enough that the thing is there.
 */
function isReached(frame: Frame, screen: number, scrolling: Scrolling) {
  const { direction, isCentred, percentage, swipes } = scrolling;
  const part = partInSight(frame, screen);
  if (!isCentred || part <= 0.1 || swipes > TRIES) return part >= Math.floor(percentage / 100);
  const middle = (frame.top + frame.height / 2) / screen;
  return direction === 'DOWN' ? middle < 0.7 : middle > 0.3;
}
interface Scrolling {
  readonly direction: Direction;
  readonly isCentred: boolean;
  readonly percentage: number;
  readonly swipes: number;
}

interface Condition {
  readonly platform?: string;
  readonly visible?: unknown;
  readonly notVisible?: unknown;
  readonly true?: unknown;
}
interface Told {
  readonly commands?: readonly Step[];
  readonly when?: Condition;
  readonly while?: Condition;
  readonly times?: number;
  readonly timeout?: number;
  readonly element?: unknown;
  readonly direction?: Direction;
  readonly centerElement?: boolean;
  readonly visibilityPercentage?: number;
  readonly visible?: unknown;
  readonly notVisible?: unknown;
  readonly clearState?: boolean;
  readonly permissions?: Readonly<Record<string, unknown>>;
  readonly start?: string;
  readonly end?: string;
  readonly duration?: number;
}
/** What a flow notes for itself, and what it asks of its notes: the only scripts that are used. */
const NOTES = /^\$\{output\.(\w+) = '([^']*)'\}$/;
const ASKS = /^\$\{output\.(\w+) ([=!]==) '([^']*)'\}$/;
/** `50%,35%` lies in the middle of the page, and so high. */
function heightOf(point = ''): number {
  const [, percent] = /^50%,(\d+)%$/.exec(point) ?? [];
  if (percent === undefined) throw new Error(`no finger goes to "${point}" here`);
  return Number(percent) / 100;
}

/** One flow after another on one phone. */
export function playerOn<Its extends Thing>(phone: Played<Its>) {
  const find = async (wanted: Wanted) => matching(await phone.look(), wanted);
  const notes = new Map<string, string>();

  /**
   * Waits until this is so, and says whether it came to be. What the app does by the clock, after a
   * minute for example, is looked for once a second, for as long as the flow would wait.
   */
  async function comes(isSo: () => Promise<boolean>, meanwhile = () => phone.rest(), timeout = 0) {
    for (let look = 0; look < phone.patience; look += 1) {
      if (await isSo()) return true;
      await meanwhile();
    }
    for (let waited = 0; waited < timeout; waited += SECOND) {
      if (await isSo()) return true;
      await phone.rest(SECOND);
    }
    return isSo();
  }
  const isThere = (wanted: Wanted) => async () => (await find(wanted)).length > 0;
  const isGone = (wanted: Wanted) => async () => (await find(wanted)).length === 0;

  async function mustCome(given: unknown, timeout?: number) {
    const hasCome = await comes(isThere(asWanted(given)), undefined, timeout);
    if (!hasCome) throw new Error('was not in sight');
  }
  async function mustGo(given: unknown, timeout?: number) {
    const hasGone = await comes(isGone(asWanted(given)), undefined, timeout);
    if (!hasGone) throw new Error('was still in sight');
  }

  /** Whether the flow has noted this. */
  function isNoted(question: unknown): boolean {
    const [, name, how, value] = ASKS.exec(String(question)) ?? [];
    if (name === undefined) throw new Error(`no such script here: ${String(question)}`);
    return (notes.get(name) === value) === (how === '===');
  }
  async function holds(condition: Condition): Promise<boolean> {
    const { platform, visible, notVisible, true: question } = condition;
    if (platform !== undefined && platform !== phone.platform) return false;
    if (question !== undefined && !isNoted(question)) return false;
    if (visible !== undefined && !(await isThere(asWanted(visible))())) return false;
    return notVisible === undefined || (await isGone(asWanted(notVisible))());
  }

  async function tapOn(given: unknown) {
    const wanted = asWanted(given);
    if (wanted.above !== undefined && wanted.index === undefined) {
      throw new Error('a phone would tap the first of all that stands above, not the nearest');
    }
    await mustCome(given);
    const [thing, another] = await find(wanted);
    if (thing === undefined) throw new Error('went away before it was tapped');
    if (another !== undefined) throw new Error('fits more than one thing');
    await phone.tap(thing);
  }

  const COMMANDS: Readonly<Record<string, (given: unknown) => Promise<void>>> = {
    tapOn,
    assertVisible: (given) => mustCome(given),
    assertNotVisible: (given) => mustGo(given),
    async extendedWaitUntil(given) {
      const { visible, notVisible, timeout } = given as Told;
      if (visible !== undefined) await mustCome(visible, timeout);
      if (notVisible !== undefined) await mustGo(notVisible, timeout);
    },
    async scrollUntilVisible(given) {
      const { element, direction = 'DOWN' } = given as Told;
      const { centerElement: isCentred = false, visibilityPercentage: percentage = 100 } =
        given as Told;
      const wanted = asWanted(element);
      let swipes = 0;
      const isInSight = async () => {
        const [thing] = await find(wanted);
        if (thing?.frame === undefined || phone.height === null) return thing !== undefined;
        return isReached(thing.frame, phone.height, { direction, isCentred, percentage, swipes });
      };
      const further = async () => {
        swipes += 1;
        await phone.scroll(direction);
        await phone.rest();
      };
      if (!(await comes(isInSight, further))) throw new Error('was not reached');
    },
    async swipe(given) {
      const { start, end, duration = 0 } = given as Told;
      if (duration === 0) throw new Error('nobody says how fast');
      await phone.drag(heightOf(start), heightOf(end), duration);
      await phone.rest();
    },
    evalScript(given) {
      const [, name, value] = NOTES.exec(String(given)) ?? [];
      if (name === undefined || value === undefined) throw new Error('no such script here');
      notes.set(name, value);
      return Promise.resolve();
    },
    inputText: (given) => phone.write(String(given)),
    eraseText: (given) => phone.erase(Number(given)),
    async pressKey(given) {
      if (given !== 'Enter') throw new Error('no such key here');
      await phone.enter();
    },
    openLink: (given) => phone.open(String(given)),
    async launchApp(given) {
      const { clearState, permissions } = (given ?? {}) as Told;
      if (clearState === true) throw new Error('nothing is forgotten here');
      await phone.launch(mayReadLocation(permissions));
    },
    async setLocation(given) {
      const { latitude, longitude } = given as Readonly<Record<'latitude' | 'longitude', unknown>>;
      await phone.move(Number(latitude), Number(longitude));
    },
    stopApp: () => phone.stop(),
    takeScreenshot: (given) => phone.picture(String(given)),
  };

  async function run(steps: readonly Step[], file: string, env: Env, trail: string) {
    for (const step of steps) {
      const [name = '', given = null] =
        typeof step === 'string' ? [step] : (Object.entries(step)[0] ?? []);
      const here = `${trail}${path.basename(file, '.yaml')}`;
      try {
        if (name === 'runFlow') await runFlow(step, given, file, env, `${here} > `);
        else if (name === 'repeat') await repeat(given as Told, file, env, trail);
        else {
          const command = COMMANDS[name];
          if (command === undefined) throw new Error('is not a command that can be played');
          await command(told(given, env));
        }
      } catch (error) {
        // What failed inside has said where.
        if (error instanceof FlowFailed) throw error;
        const seen = (await phone.look()).map(({ id }) => id).filter((id) => id !== '');
        const why = error instanceof Error ? error.message : String(error);
        throw new FlowFailed(
          `${here}: ${name} ${JSON.stringify(shown(given, env))}: ${why}\nIn sight: ${seen.join(' ')}`,
        );
      }
    }
  }

  async function runFlow(step: Step, given: unknown, file: string, env: Env, trail: string) {
    const { when, commands } = given as Told;
    if (when !== undefined && !(await holds(told(when, env) as Condition))) return;
    if (commands !== undefined) return run(commands, file, env, trail);
    const call = callOf(step, file);
    if (call === null) throw new Error('has neither a file nor commands');
    await play(call.file, { ...env, ...(told(call.env, env) as Env) }, trail);
  }

  async function repeat(
    { times = 1, commands = [], ...given }: Told,
    file: string,
    env: Env,
    trail: string,
  ) {
    for (let time = 0; time < times; time += 1) {
      const condition = told(given.while ?? {}, env) as Condition;
      if (!(await holds(condition))) return;
      await run(commands, file, env, trail);
    }
  }

  /** One file, with the names that it is given. */
  async function play(file: string, env: Env = {}, trail = ''): Promise<void> {
    await run(await stepsIn(file), file, env, trail);
  }
  return play;
}

class FlowFailed extends Error {}

/** For what is told of a step that failed: also where a name of it has no value. */
function shown(given: unknown, env: Env): unknown {
  try {
    return told(given, env);
  } catch {
    return given;
  }
}
