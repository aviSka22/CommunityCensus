/**
 * The whole app in a test, as the phone that `player.ts` plays the flows on. The pages, the form,
 * the store and its files are the app's own (`src/dev/whole-app.ts`), so a flow that asks for
 * something that is not there, or in another order than the app does, fails here. There is no
 * layout: that a small phone shows a thing after some scrolling, a phone has to say.
 */
import { act, fireEvent, isHiddenFromAccessibility, screen } from '@testing-library/react-native';
import type { TestInstance } from 'test-renderer';

import type { Phone } from '@/dev/phone';
import { connect, openApp, take, tap, user } from '@/dev/whole-app';
import type { TrustedKeys } from '@/services/sync/keys';

import type { Played, Thing } from './player';

interface Shown extends Thing {
  readonly piece: TestInstance;
}
/** A button of the phone itself, which stands over the app. */
interface OfThePhone extends Thing {
  readonly press: () => void;
}
type Seen = Shown | OfThePhone;

/** As Android names it, also after the name of its own program. */
const DENY = 'com.android.permissioncontroller:id/permission_deny_button';
/** So near is a place that a phone is told. */
const NEAR_METRES = 1;

type Open = (link: { readonly url: string }) => void;
interface Linking {
  addEventListener: (what: 'url', open: Open) => { remove: () => void };
}
/** What the router of the app that runs does with a link. */
let follow: Open | null = null;
function hearLinks() {
  jest
    .spyOn(jest.requireMock<Linking>('expo-linking'), 'addEventListener')
    .mockImplementation((_what, listener) => {
      follow = listener;
      return { remove: () => void (follow = follow === listener ? null : follow) };
    });
}

const isPiece = (child: TestInstance | string): child is TestInstance => typeof child !== 'string';
const textIn = (piece: TestInstance): string =>
  piece.children.map((child) => (isPiece(child) ? textIn(child) : child)).join('');

function thingOf(piece: TestInstance, depth: number): Shown {
  const {
    testID,
    accessibilityLabel,
    accessibilityState: state = {},
    value,
    editable,
  } = piece.props;
  const own =
    piece.type === 'Text' ? textIn(piece) : piece.type === 'TextInput' ? value : undefined;
  return {
    id: typeof testID === 'string' ? testID : '',
    words: [own, accessibilityLabel].filter((words) => typeof words === 'string'),
    selected: (state as { selected?: boolean }).selected === true,
    enabled: (state as { disabled?: boolean }).disabled !== true && editable !== false,
    depth,
    piece,
  };
}

/**
 * What a view holds stands beside it on a phone, and not in it, unless something keeps it there
 * (React Native's `ViewShadowNode`). These are the things that the pages of this app use for it.
 */
const isGroup = ({ type, props }: TestInstance): boolean =>
  type !== 'View' ||
  props['collapsable'] === false ||
  props['accessible'] === true ||
  props['accessibilityViewIsModal'] === true;

/** What a screen reader can reach. A sheet or a list over the page leaves nothing of it in reach. */
function inSight(): Shown[] {
  const cache = new WeakMap<TestInstance, boolean>();
  const found: Shown[] = [];
  const read = (piece: TestInstance, depth: number) => {
    if (isHiddenFromAccessibility(piece, { cache })) return;
    found.push(thingOf(piece, depth));
    const inside = isGroup(piece) ? depth + 1 : depth;
    piece.children.filter(isPiece).forEach((child) => read(child, inside));
  };
  const above = screen.container.queryAll(({ type }) => type === 'Modal').at(-1);
  read(above ?? screen.container, 0);
  return found;
}

const ROUND_MS = 20;
const rest = (ms = ROUND_MS) =>
  take(async () => {
    await act(() => jest.advanceTimersByTimeAsync(ms));
  });

export interface PlayedPhone extends Played<Seen> {
  /** In aeroplane mode it also starts the app without a network. */
  airplane(isOn: boolean): void;
}

/** The one button of a page with one field: the flows of S05 press it above the open keyboard. */
const LIFTED: readonly string[] = ['send-code', 'check-code'];
/** So many rows of a list that is searched stand above the keyboard, on the smallest phone. */
const ABOVE_THE_KEYBOARD = 2;
function isFoundFirst(piece: TestInstance): boolean {
  const [list] = screen.container.queryAll(({ props }) => props['testID'] === 'picker-list');
  const rows = list?.queryAll(({ props }) => /^choice-/.test(String(props['testID']))) ?? [];
  return rows.slice(0, ABOVE_THE_KEYBOARD).includes(piece);
}
/** A tap on it, or on what stands in it, does something. */
const isButton = (piece: TestInstance | null): boolean =>
  piece !== null && (typeof piece.props['onClick'] === 'function' || isButton(piece.parent));

/** The app on this phone, closed until a flow opens it. `pictures` hears which were taken. */
export function phoneWithTheApp(
  phone: Phone,
  pictures: string[] = [],
  platform: Played['platform'] = 'Android',
  keys?: TrustedKeys,
): PlayedPhone {
  hearLinks();
  /** The phone's question whether the app may read the location, until somebody says no. */
  let question: OfThePhone | null = null;
  phone.location.question = () =>
    new Promise((goOn) => {
      const press = () => {
        question = null;
        goOn();
      };
      const words = ['Don’t allow'];
      question = { id: DENY, words, selected: false, enabled: true, depth: 0, press };
    });
  let isRunning = false;
  let isInAirplane = false;
  /** The page that the app was last asked for, while it runs. */
  let address: string | null = null;
  let down = 0;
  /** The field that the keyboard writes into. */
  let field: string | null = null;

  const writing = () => {
    const piece = inSight().find(({ id }) => id !== '' && id === field)?.piece;
    if (piece === undefined) throw new Error('no field was tapped');
    return piece;
  };
  async function leave() {
    const piece = inSight().find(({ id }) => id === field)?.piece;
    field = null;
    if (piece !== undefined) await fireEvent(piece, 'blur');
  }
  async function start(page: string) {
    await openApp(phone, `/${page.replace(/^\//, '')}`, keys);
    if (isInAirplane) await connect(false);
    isRunning = true;
    address = page;
  }

  return {
    airplane: (isOn) => void (isInAirplane = isOn),
    platform,
    patience: 300,
    look: () => Promise.resolve(question !== null ? [question] : isRunning ? inSight() : []),
    async tap(thing) {
      if ('press' in thing) {
        const { press } = thing;
        return take(async () => {
          await act(press);
        });
      }
      const { id, piece } = thing;
      const isField = piece.type === 'TextInput';
      if (field !== null && field !== id) {
        // It may lie over any button. A tap beside all of them closes it, and so does another field.
        const isAbove = LIFTED.includes(id) || isFoundFirst(piece);
        if (!isField && isButton(piece) && !isAbove) {
          throw new Error('is tapped with the keyboard open');
        }
        await leave();
      }
      await tap(piece);
      if (!isField) return;
      if (id === '') throw new Error('a field without an ID cannot be written into');
      field = id;
      await fireEvent(piece, 'focus');
    },
    write: (text) => take(() => user.type(writing(), text, { skipPress: true, skipBlur: true })),
    erase: (letters) =>
      take(() =>
        user.type(writing(), '{Backspace}'.repeat(letters), { skipPress: true, skipBlur: true }),
      ),
    async enter() {
      if (platform === 'iOS') throw new Error('an iPhone has no such key beside its digits');
      await fireEvent(writing(), 'submitEditing');
      await leave();
    },
    async scroll() {
      // A long list draws its first rows, and the others only when it moves.
      const list = inSight().find(({ id }) => id === 'picker-list')?.piece;
      if (list === undefined) return;
      const [width, height] = [320, 10_000];
      const seen = { contentSize: { width, height }, layoutMeasurement: { width, height } };
      await take(() => user.scrollTo(list, { y: (down += height), ...seen }));
    },
    async open(link) {
      const page = link.replace(/^[^:]+:\/+/, '');
      if (!isRunning) return start(page);
      // A phone does nothing where the page is open that is asked for.
      if (page === address || follow === null) return;
      address = page;
      const to = follow;
      await take(async () => {
        await act(() => to({ url: link }));
      });
    },
    async launch(mayReadLocation) {
      if (isRunning) await screen.unmount();
      phone.location.allows = mayReadLocation;
      await start('');
    },
    move(latitude, longitude) {
      phone.location.here = { latitude, longitude, accuracy: NEAR_METRES };
      return Promise.resolve();
    },
    async stop() {
      if (isRunning) await screen.unmount();
      isRunning = false;
      field = null;
    },
    picture: (name) => {
      pictures.push(name);
      return Promise.resolve();
    },
    rest,
  };
}
