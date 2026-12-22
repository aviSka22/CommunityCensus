/**
 * The road between the phone and the server, on the job's own machine. `adb reverse` goes on in
 * aeroplane mode, and the iPhone simulator has no such mode, so only here can the network go away
 * for certain, and in the middle of a request. It carries bytes that it cannot read.
 */
import { once } from 'node:events';
import { connect, createServer, type Socket } from 'node:net';
import { setTimeout as pause } from 'node:timers/promises';

/** How many milliseconds the bytes take, to the server and back. */
export interface Slowness {
  readonly up: number;
  readonly down: number;
}
export const AT_ONCE: Slowness = { up: 0, down: 0 };

export interface Relay {
  /** Lets new connections through. */
  open(slow: Slowness): Promise<void>;
  /** Lets no new one through. What is on its way arrives. */
  shut(): Promise<void>;
  /** The network is gone, with all that was on its way. */
  cut(): Promise<void>;
  /** How many connections went through so far. */
  passed(): Promise<number>;
  /** Waits until so long nothing came from either side, and nobody tried to get through. */
  quiet(ms: number): Promise<void>;
  stop(): Promise<void>;
}

const LONGEST_NOISE_MS = 60_000;

/**
 * Listens on `from`. The server is on `to`. It stands still while its thread waits for a command, so
 * the driver has it in another one (relay-thread.ts).
 */
export async function startRelay(from: number, to: number): Promise<Relay> {
  let slow: Slowness | null = null;
  let passed = 0;
  let moved = 0;
  const ends = new Set<Socket>();

  function carry(source: Socket, target: Socket, ms: number): void {
    ends.add(source.setNoDelay());
    source.on('data', (bytes) => {
      moved = performance.now();
      setTimeout(() => target.writable && target.write(bytes), ms);
    });
    // Its "close" follows, and says all that matters here.
    source.on('error', () => undefined);
    source.on('close', () => {
      ends.delete(source);
      setTimeout(() => target.end(), ms);
    });
  }

  const road = createServer((phone) => {
    moved = performance.now();
    if (slow === null) {
      phone.on('error', () => undefined).destroy();
      return;
    }
    passed += 1;
    const server = connect(to, '127.0.0.1');
    carry(phone, server, slow.up);
    carry(server, phone, slow.down);
  });
  road.listen(from, '127.0.0.1');
  await once(road, 'listening');

  const relay: Relay = {
    async open(as) {
      slow = as;
    },
    async shut() {
      slow = null;
    },
    async cut() {
      slow = null;
      ends.forEach((end) => end.destroy());
    },
    passed: async () => passed,

    async quiet(ms) {
      const began = performance.now();
      moved = began;
      for (let left = ms; left > 0; left = moved + ms - performance.now()) {
        if (performance.now() - began > LONGEST_NOISE_MS) {
          throw new Error(`the app did not stop sending within ${LONGEST_NOISE_MS / 1000} s`);
        }
        await pause(left);
      }
    },

    async stop() {
      await relay.cut();
      road.close();
      await once(road, 'close');
    },
  };
  return relay;
}
