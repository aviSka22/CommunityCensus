import { Stack } from 'expo-router';

import { CollectionProvider } from '@/services/collection';
import { appForm } from '@/services/collection/app-form';

/** Everything behind the gates. S18 turns it into the tabs. */
export default function AppLayout() {
  return (
    <CollectionProvider flow={appForm}>
      <Stack screenOptions={{ headerShown: false }}>
        {/* Two quick taps on Add household open one form. */}
        <Stack.Screen name="household" dangerouslySingular />
      </Stack>
    </CollectionProvider>
  );
}
