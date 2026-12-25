import { Stack } from 'expo-router';

import { CollectionProvider } from '@/services/collection';
import { appForm } from '@/services/collection/app-form';

/** A page that a link opens has the tabs under it, so its Back leads into the app. */
export const unstable_settings = { anchor: '(tabs)' };

/** Everything behind the gates: the tabs, and above them each page that covers them. */
export default function AppLayout() {
  return (
    <CollectionProvider flow={appForm}>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(tabs)" />
        {/* Two quick taps on Add household open one form. */}
        <Stack.Screen name="household" dangerouslySingular />
      </Stack>
    </CollectionProvider>
  );
}
