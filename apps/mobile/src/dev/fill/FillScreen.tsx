import { useRouter } from 'expo-router';
import { useEffect, useEffectEvent } from 'react';

import { LoadingState } from '@/design-system/states/LoadingState';
import { Screen } from '@/design-system/components/structure/Screen';
import { appForm } from '@/services/collection/app-form';
import { localStore } from '@/services/local-store';
import { places } from '@/services/places/app-places';

import { tellDriver } from '../to-driver';

import { fillForm, givenFamily, givenHousehold, takeHeadAway, type Left } from './fill-form';
import { everythingIn } from './standing';

/** Longer than the change to the page takes, so that its button is where it will stay. */
const SETTLED_MS = 300;

export interface FillScreenProps extends Left {
  /** The number of one of the twenty households, or the name of a family. */
  readonly household: string;
  /** Nobody in the family is its head. */
  readonly isWithoutHead?: boolean;
}

/**
 * Test builds only: leads to Review, or to a page before it, with a synthetic household in the form.
 * The flows go on from there with what they are about, a hundred times where they have to. `e2e/form`
 * waits for the lines in the phone's log: a hash of all that was given, and how the form was found.
 */
export function FillScreen(props: FillScreenProps) {
  const { household, until, at, isNew, isWithoutHead = false } = props;
  const router = useRouter();
  const fill = useEffectEvent(async () => {
    const store = localStore.records();
    const given = givenFamily(household) ?? givenHousehold(Number(household));
    const filled = await fillForm(appForm, places, given, { until, at, isNew });
    if (isWithoutHead && store !== null) await takeHeadAway(appForm, store);
    router.replace('/household');
    setTimeout(() => {
      tellDriver(`given ${everythingIn(appForm.state())}`);
      tellDriver(`form ${household} ${filled}`);
    }, SETTLED_MS);
  });
  useEffect(() => void fill(), [household, until, at, isNew, isWithoutHead]);
  return (
    <Screen testID="fill">
      <LoadingState />
    </Screen>
  );
}
