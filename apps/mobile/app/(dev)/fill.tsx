import { useLocalSearchParams } from 'expo-router';

import { FillScreen } from '@/dev/fill/FillScreen';
import { useOpened } from '@/dev/to-driver';
import { PAGES } from '@/services/collection';

/**
 * `fill?household=3` of the twenty, and from 20 on others like them. `fill?household=family-of-five`,
 * or `family-of-five-7` for another one like it. `&until=members` stops at the cards, or at any other
 * page; `&at=mobile` answers that question last; `&beside=yes` begins a further form; and
 * `&without=head` leaves a form that Save must refuse.
 */
export default function FillRoute() {
  useOpened();
  const { household = '0', until, at, beside, without } = useLocalSearchParams<Asked>();
  return (
    <FillScreen
      household={household}
      until={PAGES.find((page) => page === until)}
      at={at}
      isNew={beside === 'yes'}
      isWithoutHead={without === 'head'}
    />
  );
}
type Asked = Partial<Record<'household' | 'until' | 'at' | 'beside' | 'without', string>>;
