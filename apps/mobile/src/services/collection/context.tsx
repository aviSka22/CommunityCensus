import { createContext, use, useSyncExternalStore, type ReactNode } from 'react';

import type { Collection, CollectionState } from './types';

const Flow = createContext<Collection | null>(null);

/**
 * Gives the screens the form that they work on. They never take the app's one form themselves, so
 * that practice can hand them another (S20).
 */
export const CollectionProvider = ({
  flow,
  children,
}: {
  readonly flow: Collection;
  readonly children: ReactNode;
}) => <Flow value={flow}>{children}</Flow>;

/** What the member can do. */
export function useFlow(): Collection {
  const flow = use(Flow);
  if (flow === null) throw new Error('No form is given: CollectionProvider is missing.');
  return flow;
}

/** What stands, followed. */
export function useCollection(): CollectionState {
  const flow = useFlow();
  return useSyncExternalStore(flow.subscribe, flow.state, flow.state);
}

/**
 * Whether the last family did not agree to be counted. Home follows this alone: it lies under the
 * form, and would else be drawn again at every letter that is typed there.
 */
export function useIsDeclined(): boolean {
  const flow = useFlow();
  const isDeclined = () => flow.state().isDeclined;
  return useSyncExternalStore(flow.subscribe, isDeclined, isDeclined);
}
