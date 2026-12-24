import { Stack } from 'expo-router';

import { Locked } from '@/navigation/locked';

/**
 * Every page that shows a saved household goes into this folder, and no other does: the member
 * unlocks before one opens (PA-36). The address of a page does not show the folder.
 */
export default function LockedLayout() {
  return (
    <Stack
      screenOptions={{ headerShown: false }}
      // Around each page, not around them all: they stay open under the lock, with their addresses.
      screenLayout={({ children }) => <Locked>{children}</Locked>}
    />
  );
}
