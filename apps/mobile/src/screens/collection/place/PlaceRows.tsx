import { InSight } from '@/design-system/components/structure/InSight';
import { Questions } from '@/design-system/components/structure/Questions';
import { namedIn } from '@/services/places/place';
import { LEVELS } from '@/services/places/types';

import { PlacePicker } from './PlacePicker';
import type { PlaceRowsProps } from './types';

/** A village fills its hobli, so nobody has to choose that one. */
const NEEDED = LEVELS.filter((level) => level !== 'hobli');

/** Where a family lives, in four rows. A tap on one opens the list that it is chosen from. */
export function PlaceRows({ chosen, onChoose, reason, look, lists }: PlaceRowsProps) {
  const firstEmpty = NEEDED.find((level) => namedIn(chosen, level) === null);
  return (
    <Questions>
      {LEVELS.map((level) => (
        <InSight key={level} look={level === (firstEmpty ?? 'district') ? look : null}>
          <PlacePicker
            level={level}
            chosen={chosen}
            onChoose={onChoose}
            lists={lists}
            error={level === firstEmpty ? (reason ?? undefined) : undefined}
          />
        </InSight>
      ))}
    </Questions>
  );
}
