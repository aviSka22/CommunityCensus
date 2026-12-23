import type { Sender } from '@/services/sync/sender';

export interface OnOpenParts {
  /** The households of who is signed in, another object at every opening of their file. */
  readonly records: () => { readonly memberId: string } | null;
  readonly sender: Pick<Sender, 'state' | 'subscribe'>;
  /** One after the other, in this order. None of them ever fails. */
  readonly fetches: readonly (() => Promise<unknown>)[];
}

/**
 * Asks the server once for what has changed in the form and the lists, each time that a member's
 * file is opened: when the app starts and at a sign-in. The first run of the sender comes before
 * it, however it ends, so that households are sent before anything is asked for (PA-33).
 */
export function startOnOpen({ records, sender, fetches }: OnOpenParts): () => void {
  /** The opening for which it was asked last. */
  let asked: ReturnType<OnOpenParts['records']> = null;

  async function askAll(): Promise<void> {
    for (const ask of fetches) await ask();
  }

  return sender.subscribe(() => {
    const { sendingFor, last } = sender.state();
    const open = records();
    const isOver = sendingFor === null && last?.memberId === open?.memberId;
    if (open === asked || !isOver) return;
    asked = open;
    void askAll();
  });
}
