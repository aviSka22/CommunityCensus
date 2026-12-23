import { useLocalSearchParams } from 'expo-router';

import { FillScreen } from '@/dev/fill/FillScreen';
import { useOpened } from '@/dev/to-driver';

export default function FillRoute() {
  useOpened();
  const { household } = useLocalSearchParams<{ household?: string }>();
  return <FillScreen number={Number(household ?? 0)} />;
}
