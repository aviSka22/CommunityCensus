import type { Phone } from '@/dev/phone';
import { TestClock } from '@/services/sync/testing';
import type { Front } from '@/services/sync/triggers';
import { nodeRandom, nodeSha256 } from '@/storage/node';
import type { KeyStore } from '@/storage/ports';

import {
  createAppLock,
  type LockClock,
  type PhoneAnswer,
  type PhoneLock,
  type PhoneQuestion,
} from './app-lock';

/** A phone that answers its own question as the test says. */
export class FakePhoneLock implements PhoneLock {
  /** Whether it has a screen lock. */
  hasLock = true;
  /** The words of each question, in their order. */
  readonly asked: string[] = [];
  /** Set to let the question stand, or to make the phone fail. */
  answer: () => Promise<PhoneAnswer> = () => Promise.resolve('right');

  isSet = () => Promise.resolve(this.hasLock);
  ask({ words }: PhoneQuestion) {
    this.asked.push(words);
    return this.answer();
  }
}

/** Also knows when the phone was started. It moves only when the test says so. */
export class LockTestClock extends TestClock implements LockClock {
  #bootedAt = -60 * 60 * 1000;

  /** Set to have the phone say nothing. */
  sinceBoot = () => Promise.resolve(this.elapsed() - this.#bootedAt);
  /** The phone was started anew, so many milliseconds ago. */
  restart(ago = 20_000): void {
    this.#bootedAt = this.elapsed() - ago;
  }
}

/** The app before somebody, or behind another one. */
export class FakeFront implements Front {
  readonly #heard = new Set<(isInFront: boolean) => void>();
  #is = true;

  isInFront = () => this.#is;
  onChange(listener: (isInFront: boolean) => void) {
    this.#heard.add(listener);
    return () => void this.#heard.delete(listener);
  }
  become(isInFront: boolean): void {
    this.#is = isInFront;
    this.#heard.forEach((listener) => listener(isInFront));
  }
}

/** What outlives an app that is ended and started again. */
export interface LockWorld {
  readonly phone: Phone;
  readonly clock: LockTestClock;
  readonly lockOfPhone: FakePhoneLock;
  readonly front: FakeFront;
  /** Of who is signed in. */
  roles: readonly string[];
}

export const lockWorld = (phone: Phone): LockWorld => ({
  phone,
  clock: new LockTestClock(),
  lockOfPhone: new FakePhoneLock(),
  front: new FakeFront(),
  roles: [],
});

/** Starts the app's sign-in and its lock on this phone, as a new start of the app does. */
export async function startLock(
  world: LockWorld,
  keys: KeyStore = world.phone.disk.keyStore(),
  random = nodeRandom,
) {
  const { phone, clock, lockOfPhone, front } = world;
  // What rang for the app before rings no more.
  clock.forget();
  const auth = await phone.open();
  const lock = createAppLock({
    ...{ keys, auth, clock, front, random },
    phone: lockOfPhone,
    sha256: nodeSha256,
    roles: () => world.roles,
  });
  const stop = lock.start();
  return { auth, lock, stop };
}
