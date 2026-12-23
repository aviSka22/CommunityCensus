import { useLocalSearchParams } from 'expo-router';

import { FillScreen } from '@/dev/fill/FillScreen';
import { useOpened } from '@/dev/to-driver';

/**
 * `fill?household=3` of the twenty, or `fill?household=family-of-five`. `&until=household` stops
 * there, `&until=members` at the cards, and `&without=head` leaves a form that Save must refuse.
 */
export default function FillRoute() {
  useOpened();
  const {
    household = '0',
    until,
    without,
  } = useLocalSearchParams<{
    household?: string;
    until?: string;
    without?: string;
  }>();
  return (
    <FillScreen
      household={household}
      until={until === 'household' || until === 'members' ? until : undefined}
      isWithoutHead={without === 'head'}
    />
  );
}
