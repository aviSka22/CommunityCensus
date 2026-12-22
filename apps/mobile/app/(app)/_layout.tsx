import { Stack } from 'expo-router';

/** Everything behind the gates. S18 turns it into the tabs. */
export default function AppLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      {/* Two quick taps on Add household open one form. */}
      <Stack.Screen name="household" dangerouslySingular />
    </Stack>
  );
}
