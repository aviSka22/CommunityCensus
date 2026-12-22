import { addNetworkStateListener, getNetworkStateAsync } from 'expo-network';
import { useEffect, useState } from 'react';

import { describeNetwork, type CheckResult } from './checks';

/** Follows the phone's own report of being connected. No polling. */
export function useNetworkLine(): CheckResult {
  const [connected, setConnected] = useState<boolean | null>(null);

  useEffect(() => {
    let mounted = true;
    // The listener is attached first, so a change during the first read is not missed.
    let heard = false;
    const subscription = addNetworkStateListener((state) => {
      heard = true;
      setConnected(state.isConnected ?? false);
    });
    getNetworkStateAsync()
      .then((state) => {
        if (mounted && !heard) setConnected(state.isConnected ?? false);
      })
      .catch(() => {
        // The line stays "unknown: failed", which fails the smoke flow.
      });
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);

  return describeNetwork(connected);
}
