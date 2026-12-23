import { Questions } from '@/design-system/components/structure/Questions';
import { namedIn } from '@/services/places/place';
import { LEVELS } from '@/services/places/types';

import { PlacePicker } from './PlacePicker';
import type { PlaceRowsProps } from './types';

/** A village fills its hobli, so nobody has to choose that one. */
const NEEDED = LEVELS.filter((level) => level !== 'hobli');

/** Where the family lives, in four rows. A tap on one opens the list that it is chosen from. */
export function PlaceRows({ chosen, onChoose, isMissing, lists }: PlaceRowsProps) {
  const firstEmpty = NEEDED.find((level) => namedIn(chosen, level) === null);
  return (
    <Questions>
      {LEVELS.map((level) => (
        <PlacePicker
          key={level}
          level={level}
          chosen={chosen}
          onChoose={onChoose}
          lists={lists}
          error={isMissing && level === firstEmpty ? 'place.missing' : undefined}
        />
      ))}
    </Questions>
  );
}
