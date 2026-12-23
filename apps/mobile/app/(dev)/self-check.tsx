import { useLocalSearchParams, useRoute } from 'expo-router';

import { SelfCheckScreen } from '@/dev/self-check/SelfCheckScreen';
import { useOpened } from '@/dev/to-driver';

/**
 * `self-check?do=<action>` also presses that button, for the drivers that cannot look for it. Where
 * the screen stands already, the router sees a new link only if it differs: `&n=2` is enough.
 */
export default function SelfCheckRoute() {
  useOpened();
  const { do: asked } = useLocalSearchParams<{ do?: string }>();
  // The route is another object for each link that is followed.
  return <SelfCheckScreen opening={useRoute()} asked={asked} />;
}
