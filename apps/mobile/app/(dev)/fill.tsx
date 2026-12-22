import { useLocalSearchParams } from 'expo-router';

import { FillScreen } from '@/dev/fill/FillScreen';

export default function FillRoute() {
  const { household } = useLocalSearchParams<{ household?: string }>();
  return <FillScreen number={Number(household ?? 0)} />;
}
