import { addNetworkStateListener, getNetworkStateAsync, type NetworkState } from 'expo-network';

const isSame = (one: NetworkState, other: NetworkState): boolean =>
  one.type === other.type &&
  one.isConnected === other.isConnected &&
  one.isInternetReachable === other.isInternetReachable;

/**
 * Calls back when the phone is on a network again, on another kind of network, or when the one it
 * is on begins to reach the internet. A phone says the same several times over, and that is nothing.
 */
export function onNetwork(listener: () => void): () => void {
  let known: NetworkState | null = null;
  getNetworkStateAsync().then(
    (state) => (known ??= state),
    () => undefined,
  );
  const heard = addNetworkStateListener((state) => {
    const isNew = known === null || !isSame(known, state);
    known = state;
    if (isNew && state.isConnected === true) listener();
  });
  return () => heard.remove();
}
