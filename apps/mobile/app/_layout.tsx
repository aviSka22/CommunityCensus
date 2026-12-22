import { Stack } from 'expo-router';

import { AppearanceProvider } from '@/design-system/theme/appearance';
import { markMissingText } from '@/i18n';
import { readAppInfo } from '@/services/app-info';

if (readAppInfo().variant !== 'production') markMissingText();

/** The root navigator with its start-up gates arrives in S05. */
export default function RootLayout() {
  return (
    <AppearanceProvider>
      <Stack screenOptions={{ headerShown: false }} />
    </AppearanceProvider>
  );
}
