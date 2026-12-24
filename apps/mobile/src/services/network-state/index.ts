import { addNetworkStateListener, getNetworkStateAsync } from 'expo-network';
import { useEffect, useState } from 'react';

/** Whether the phone says it is connected; null until it has said so. It is followed, not asked. */
export function useConnected(): boolean | null {
  const [connected, setConnected] = useState<boolean | null>(null);
  useEffect(() => {
    let mounted = true;
    // The listener is attached first, so a change during the first read is not missed.
    let heard = false;
    const subscription = addNetworkStateListener((state) => {
      heard = true;
      setConnected(state.isConnected ?? false);
    });
    getNetworkStateAsync().then(
      (state) => {
        if (mounted && !heard) setConnected(state.isConnected ?? false);
      },
      () => undefined,
    );
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);
  return connected;
}

/** True only when the phone knows that it has no network. */
export function useOffline(): boolean {
  return useConnected() === false;
}

/** The same, asked once: for whoever would only try in vain. */
export const isOffline = (): Promise<boolean> =>
  getNetworkStateAsync().then(
    ({ isConnected }) => isConnected === false,
    () => false,
  );
