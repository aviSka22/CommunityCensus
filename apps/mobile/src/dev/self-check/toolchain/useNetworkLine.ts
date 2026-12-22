import { useConnected } from '@/services/network-state';

import { describeNetwork, type CheckResult } from './checks';

/** It stays "unknown: failed" when the phone does not say, which fails the smoke flow. */
export function useNetworkLine(): CheckResult {
  return describeNetwork(useConnected());
}
