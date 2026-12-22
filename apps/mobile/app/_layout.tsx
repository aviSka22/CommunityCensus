import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';

import { AppearanceProvider } from '@/design-system/theme/appearance';
import { markMissingText } from '@/i18n';
import { firstStop } from '@/navigation/gates';
import { EncryptionGateScreen } from '@/screens/entry/EncryptionGate';
import { readAppInfo } from '@/services/app-info';
import { useAuth } from '@/services/auth';
import { localStore, useLocalStore } from '@/services/local-store';
import { sending } from '@/services/sending';

if (readAppInfo().variant !== 'production') markMissingText();

// The picture of the start, the app's mark, stays until the first gate has looked.
SplashScreen.preventAutoHideAsync().catch(() => undefined);

/** The gates run at every start and at every change of who is signed in, a link into the app included. */
function Start() {
  const { protection } = useLocalStore();
  const { memberId } = useAuth();
  const hasLooked = protection !== 'checking';
  useEffect(() => {
    if (hasLooked) SplashScreen.hideAsync().catch(() => undefined);
  }, [hasLooked]);

  const stop = firstStop({ protection, memberId });
  if (stop === 'encryption') return <EncryptionGateScreen />;
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected
        guard={stop === null}
        redirectTo={{ name: '(entry)', params: { screen: stop } }}
      >
        <Stack.Screen name="(app)" />
      </Stack.Protected>
      <Stack.Screen name="(entry)" />
    </Stack>
  );
}

export default function RootLayout() {
  useEffect(() => {
    // Before the gate looks, so that a file which opens finds the sender ready.
    const stop = sending.start();
    void localStore.check();
    return stop;
  }, []);
  return (
    <AppearanceProvider>
      <Start />
    </AppearanceProvider>
  );
}
