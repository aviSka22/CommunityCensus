import { DarkTheme, DefaultTheme, Stack, ThemeProvider, usePathname } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useMemo, type ReactNode } from 'react';

import { AppearanceProvider, useAppearance } from '@/design-system/theme/appearance';
import { markMissingText } from '@/i18n';
import { firstStop } from '@/navigation/gates';
import { UpdateGate, useUpdateGate } from '@/navigation/update-gate';
import { EncryptionGateScreen } from '@/screens/entry/EncryptionGate';
import { NewerRecordsScreen } from '@/screens/update/Update';
import { readAppInfo } from '@/services/app-info';
import { appLock } from '@/services/app-lock';
import { appOpen } from '@/services/app-open';
import { useAuth } from '@/services/auth';
import { localStore, useLocalStore } from '@/services/local-store';
import { ownEntries } from '@/services/own-entries';
import { sending } from '@/services/sending';
import { settings } from '@/services/settings';
import { stepUp } from '@/services/step-up';
import { startUpdates } from '@/services/update-status';

if (readAppInfo().variant !== 'production') markMissingText();

// The picture of the start, the app's mark, stays until the gates have looked.
SplashScreen.preventAutoHideAsync().catch(() => undefined);

/** The gates run at every start and at every change of who is signed in, a link into the app included. */
function Start() {
  const { protection } = useLocalStore();
  const { memberId } = useAuth();
  const { updateNotice, pass } = useUpdateGate(protection === 'open', memberId);
  const stop = firstStop({ protection, memberId, updateNotice });
  const hasLooked = protection !== 'checking' && stop !== 'looking';
  useEffect(() => {
    if (hasLooked) SplashScreen.hideAsync().catch(() => undefined);
  }, [hasLooked]);
  // The member reads or signs in first, and then the time until Home says nothing.
  const isStopped = hasLooked && stop !== null;
  useEffect(() => {
    if (isStopped) appOpen.passOver();
  }, [isStopped]);

  if (stop === 'encryption') {
    return protection === 'newer' ? <NewerRecordsScreen /> : <EncryptionGateScreen />;
  }
  if (stop === 'looking') return null;
  if (stop === 'update') return <UpdateGate onContinue={pass} />;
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

/** Nor does it when a link leads elsewhere first. */
function LinkWatch() {
  const isElsewhere = usePathname() !== '/';
  useEffect(() => {
    if (isElsewhere) appOpen.passOver();
  }, [isElsewhere]);
  return null;
}

/** The router draws a ground under each page that comes. Left to itself it is light in every theme. */
function Ground({ children }: { children: ReactNode }) {
  const { theme, color } = useAppearance();
  const look = useMemo(() => {
    const own = theme === 'dark' ? DarkTheme : DefaultTheme;
    return { ...own, colors: { ...own.colors, background: color.background } };
  }, [theme, color]);
  return <ThemeProvider value={look}>{children}</ThemeProvider>;
}

export default function RootLayout() {
  useEffect(() => {
    // Before the gate looks, so that a file which opens finds all of them ready.
    const stops = [
      ...[settings.start(), ownEntries.start(), sending.start(), startUpdates()],
      ...[appLock.start(), stepUp.start()],
    ];
    void localStore.check();
    return () => stops.forEach((stop) => stop());
  }, []);
  return (
    <AppearanceProvider>
      <Ground>
        <Start />
      </Ground>
      <LinkWatch />
    </AppearanceProvider>
  );
}
