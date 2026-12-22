import { Stack } from 'expo-router';

import { useLanguageChosen } from '@/i18n';
import { useAuth } from '@/services/auth';

export const unstable_settings = { anchor: 'welcome' };

/** Until a language is chosen, Welcome is the only screen that opens (EN1). */
export default function EntryLayout() {
  const isLanguageChosen = useLanguageChosen();
  const { asked } = useAuth();
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="welcome" />
      <Stack.Protected guard={isLanguageChosen} redirectTo="welcome">
        <Stack.Screen name="mobile" />
        <Stack.Screen name="not-invited" />
        <Stack.Protected guard={asked !== null} redirectTo="mobile">
          <Stack.Screen name="otp" />
        </Stack.Protected>
      </Stack.Protected>
    </Stack>
  );
}
