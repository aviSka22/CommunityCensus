import { useRouter } from 'expo-router';
import { useEffect } from 'react';

import { LoadingState } from '@/design-system/states/LoadingState';
import { Screen } from '@/design-system/components/structure/Screen';
import { appForm } from '@/services/collection/app-form';

import { fillForm, givenHousehold } from './fill-form';

/** Longer than the change to Review takes, so that Save is where it will stay. */
const SETTLED_MS = 300;

/**
 * Test builds only: leads to Review with a synthetic household in the form, for the flows that
 * press Save a hundred times. `e2e/form/run.ts` waits for the line in the phone's log.
 */
export function FillScreen({ number }: { number: number }) {
  const router = useRouter();
  useEffect(() => {
    void fillForm(appForm, givenHousehold(number)).then((filled) => {
      router.replace('/household');
      // eslint-disable-next-line no-console
      setTimeout(() => console.info(`form ${number} ${filled}`), SETTLED_MS);
    });
  }, [number, router]);
  return (
    <Screen testID="fill">
      <LoadingState />
    </Screen>
  );
}
