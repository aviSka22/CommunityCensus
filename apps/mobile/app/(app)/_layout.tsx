import { Stack } from 'expo-router';

/** Everything behind the gates. S18 turns it into the tabs. */
export default function AppLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
