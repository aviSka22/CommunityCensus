import { Stack } from 'expo-router';

/** The root navigator with its start-up gates arrives in S05. */
export default function RootLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
