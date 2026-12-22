import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';

import { AppearanceProvider } from '@/design-system/theme/appearance';
import { markMissingText } from '@/i18n';
import { firstStop } from '@/navigation/gates';
import { StartFailedScreen } from '@/screens/entry/StartFailed';
import { readAppInfo } from '@/services/app-info';
import { auth, useAuth } from '@/services/auth';

if (readAppInfo().variant !== 'production') markMissingText();

// The picture of the start, the app's mark, stays until the phone knows who is signed in.
SplashScreen.preventAutoHideAsync().catch(() => undefined);

/** The gates run at every start and at every change of who is signed in, a link into the app included. */
function Start() {
  const { stage, memberId } = useAuth();
  useEffect(() => {
    if (stage !== 'opening') SplashScreen.hideAsync().catch(() => undefined);
  }, [stage]);

  if (stage === 'opening') return null;
  if (stage === 'failed') return <StartFailedScreen onRetry={() => void auth.open()} />;
  const stop = firstStop({ memberId });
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
    void auth.open();
  }, []);
  return (
    <AppearanceProvider>
      <Start />
    </AppearanceProvider>
  );
}
