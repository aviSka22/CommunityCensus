import { useLocalSearchParams } from 'expo-router';

import { FillScreen } from '@/dev/fill/FillScreen';

/**
 * `fill?household=3` of the twenty, or `fill?household=family-of-five`. `&until=members` stops at
 * the cards, and `&without=head` leaves a form that Save must refuse.
 */
export default function FillRoute() {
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
      until={until === 'members' ? until : undefined}
      isWithoutHead={without === 'head'}
    />
  );
}
