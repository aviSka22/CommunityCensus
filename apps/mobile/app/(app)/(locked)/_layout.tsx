import { Stack } from 'expo-router';

/**
 * Every page that shows a saved household stands in this folder. S19's app lock takes the place of
 * this file and guards them all (PA-36).
 */
export default function LockedLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
