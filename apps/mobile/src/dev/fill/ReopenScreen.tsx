import { useRouter } from 'expo-router';
import { useEffect, useEffectEvent } from 'react';

import { Screen } from '@/design-system/components/structure/Screen';
import { LoadingState } from '@/design-system/states/LoadingState';
import { appForm } from '@/services/collection/app-form';
import { localStore } from '@/services/local-store';

import { tellDriver } from '../to-driver';

import { standingOf } from './standing';

/** Longer than the page takes to come and to bring its question into sight: a driver taps there. */
const SETTLED_MS = 1000;

/**
 * Test builds only: opens the newest unfinished household again, as Resume does, and tells the
 * phone's log where it stands. The kill flows of S13 open this in an app that was ended.
 */
export function ReopenScreen() {
  const router = useRouter();
  const reopen = useEffectEvent(async () => {
    const [newest] = (await localStore.records()?.listDrafts()) ?? [];
    if (newest !== undefined) await appForm.resume(newest.recordId);
    const { stage } = appForm.state();
    const stands = stage === 'form' ? standingOf(appForm.state()) : 'nowhere - - - -';
    router.replace(stage === 'form' ? '/household' : '/');
    setTimeout(() => tellDriver(`stands ${stands}`), SETTLED_MS);
  });
  useEffect(() => void reopen(), []);
  return (
    <Screen testID="reopen">
      <LoadingState />
    </Screen>
  );
}
