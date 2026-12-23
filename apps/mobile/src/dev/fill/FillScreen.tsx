import { useRouter } from 'expo-router';
import { useEffect, useEffectEvent } from 'react';

import { LoadingState } from '@/design-system/states/LoadingState';
import { Screen } from '@/design-system/components/structure/Screen';
import { appForm } from '@/services/collection/app-form';
import { localStore } from '@/services/local-store';
import { places } from '@/services/places/app-places';

import { tellDriver } from '../to-driver';

import { fillForm, givenFamily, givenHousehold, takeHeadAway, type Until } from './fill-form';

/** Longer than the change to the page takes, so that its button is where it will stay. */
const SETTLED_MS = 300;

export interface FillScreenProps {
  /** The number of one of the twenty households, or the name of a family. */
  readonly household: string;
  readonly until?: Until;
  /** Nobody in the family is its head. */
  readonly isWithoutHead?: boolean;
}

/**
 * Test builds only: leads to Review, or to the cards, with a synthetic household in the form. The
 * flows go on from there with what they are about, a hundred times where they have to. `e2e/form`
 * waits for the line in the phone's log.
 */
export function FillScreen({ household, until, isWithoutHead = false }: FillScreenProps) {
  const router = useRouter();
  const fill = useEffectEvent(async () => {
    const store = localStore.records();
    const given = givenFamily(household) ?? givenHousehold(Number(household));
    const filled = await fillForm(appForm, places, given, until);
    if (isWithoutHead && store !== null) await takeHeadAway(appForm, store);
    router.replace('/household');
    setTimeout(() => tellDriver(`form ${household} ${filled}`), SETTLED_MS);
  });
  useEffect(() => void fill(), [household, until, isWithoutHead]);
  return (
    <Screen testID="fill">
      <LoadingState />
    </Screen>
  );
}
