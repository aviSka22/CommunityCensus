import { useContext, useMemo } from 'react';

import { Screen } from '@/design-system/components/structure/Screen';
import { TopBar } from '@/design-system/components/structure/TopBar';
import { ForcedStateContext } from '@/design-system/states/forced-state';
import { PlacePicker } from '@/screens/collection/place/PlacePicker';
import type { PlaceLists } from '@/services/places/types';

import { nothing } from '../gallery/Example';

import { TALUKS, VILLAGES } from './places';
import type { CapturedScreenProps } from './screens';

/** The list that opens from the row of the `village`, or of the `taluk`: there more were found. */
export function PlacePickerPage({ fixture }: CapturedScreenProps) {
  const state = useContext(ForcedStateContext);
  const isTaluk = fixture === 'taluk';
  const lists: PlaceLists = useMemo(
    () => ({
      search() {
        if (state === 'loading') return new Promise(() => undefined);
        if (state === 'error') return Promise.reject(new Error('A picture has no list.'));
        const places = state === 'empty' ? [] : isTaluk ? TALUKS : VILLAGES;
        return Promise.resolve({ places, isCut: isTaluk });
      },
      recent: () => Promise.resolve(state === 'empty' ? [] : VILLAGES.slice(6)),
    }),
    [state, isTaluk],
  );
  return (
    <Screen top={<TopBar title="home.add" onBack={nothing} />} testID="place-picker">
      <PlacePicker
        level={isTaluk ? 'taluk' : 'village'}
        chosen={VILLAGES[6] ?? null}
        onChoose={nothing}
        lists={lists}
        startOpen
      />
    </Screen>
  );
}
