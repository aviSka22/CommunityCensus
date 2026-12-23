import { useContext, useMemo } from 'react';

import { Screen } from '@/design-system/components/structure/Screen';
import { TopBar } from '@/design-system/components/structure/TopBar';
import { ForcedStateContext } from '@/design-system/states/forced-state';
import { PlacePicker } from '@/screens/collection/place/PlacePicker';
import type { PlaceLists } from '@/services/places/types';

import { nothing } from '../gallery/Example';

import { listsOf, LONG_VILLAGE, TALUKS, VILLAGES } from './places';
import type { CapturedScreenProps } from './screens';

/** The list that opens from the row of the `village`, or of the `taluk`: there more were found. */
export function PlacePickerPage({ fixture }: CapturedScreenProps) {
  const state = useContext(ForcedStateContext);
  const isTaluk = fixture === 'taluk';
  const lists: PlaceLists = useMemo(() => {
    if (state === 'loading') return { ...listsOf([]), search: () => new Promise(() => undefined) };
    if (state === 'error') {
      return { ...listsOf([]), search: () => Promise.reject(new Error('A picture has no list.')) };
    }
    if (state === 'empty') return listsOf([]);
    return isTaluk ? listsOf(TALUKS, [], true) : listsOf(VILLAGES, VILLAGES.slice(6));
  }, [state, isTaluk]);
  return (
    <Screen top={<TopBar title="home.add" onBack={nothing} />} testID="place-picker">
      <PlacePicker
        level={isTaluk ? 'taluk' : 'village'}
        chosen={LONG_VILLAGE}
        onChoose={nothing}
        lists={lists}
        startOpen
      />
    </Screen>
  );
}
