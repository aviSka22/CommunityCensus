import type { Fix, LocationPlatform } from './service';

/** A made-up place. No family lives there: it is in the sea. */
export const fixOf = (accuracy: number | null, latitude = 10, longitude = 70): Fix => ({
  latitude,
  longitude,
  accuracy,
});

/** A phone that is where the test says. For the tests of this service and of those above it. */
export class FakeLocation implements LocationPlatform {
  /** What the app wanted of the phone, in its order. */
  readonly wanted: ('ask' | 'isAllowed' | 'watch')[] = [];
  readonly #heard = new Set<(fix: Fix) => void>();
  /** Whether the system's question was put on this phone. A test that is about it says no. */
  isAsked = true;
  /** What the member answers to the system, or has set in the phone since. */
  allows = true;
  /** Set to make the phone slow, or fail. */
  ready: () => Promise<void> = () => Promise.resolve();
  /** The system's question, for as long as it stands there. Nobody sees it who has allowed it. */
  question: () => Promise<void> = () => Promise.resolve();
  /** Set for a phone that knows from the first moment on where it is. */
  here: Fix | null = null;

  /** For an app that is started anew: what listened before is gone, and what was asked stays asked. */
  startAnew(): this {
    this.#heard.clear();
    return this;
  }
  /** How many listen to where the phone is. More than one is never right. */
  get listeners(): number {
    return this.#heard.size;
  }
  /** The phone has found itself, more or less. */
  give(fix: Fix): void {
    this.#heard.forEach((onFix) => onFix(fix));
  }

  wasAsked = () => this.isAsked;
  async ask() {
    this.wanted.push('ask');
    this.isAsked = true;
    await this.ready();
    if (!this.allows) await this.question();
  }
  async isAllowed() {
    this.wanted.push('isAllowed');
    return this.allows;
  }
  async watch(onFix: (fix: Fix) => void) {
    this.wanted.push('watch');
    await this.ready();
    // Each listener is its own, also where it is the same function.
    const own = (fix: Fix) => onFix(fix);
    this.#heard.add(own);
    const { here } = this;
    if (here !== null) {
      void Promise.resolve().then(() => {
        if (this.#heard.has(own)) own(here);
      });
    }
    return () => void this.#heard.delete(own);
  }
}
