/**
 * The road (relay.ts) in a thread of its own: the driver stands still while it waits for `adb` or
 * for Maestro, and just then the phone sends.
 */
import { once } from 'node:events';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';

import { startRelay, type Relay } from './relay.ts';

type Asked = readonly [name: keyof Relay, ...given: readonly unknown[]];
type Ports = readonly [from: number, to: number];

export async function startRelayThread(...ports: Ports): Promise<Relay> {
  const thread = new Worker(new URL(import.meta.url), { workerData: ports });
  await once(thread, 'message');
  /** One question at a time. What goes wrong there comes out here. */
  async function ask<Answer>(...asked: Asked): Promise<Answer> {
    thread.postMessage(asked);
    const [answer] = (await once(thread, 'message')) as [Answer];
    return answer;
  }
  return {
    open: (slow) => ask('open', slow),
    shut: () => ask('shut'),
    cut: () => ask('cut'),
    passed: () => ask('passed'),
    quiet: (ms) => ask('quiet', ms),
    async stop() {
      await ask('stop');
      await thread.terminate();
    },
  };
}

if (!isMainThread) {
  const relay = await startRelay(...(workerData as Ports));
  parentPort?.on('message', ([name, ...given]: Asked) => {
    const act = relay[name] as (...given: readonly unknown[]) => Promise<unknown>;
    void act.apply(relay, [...given]).then((answer) => parentPort?.postMessage(answer));
  });
  parentPort?.postMessage('ready');
}
