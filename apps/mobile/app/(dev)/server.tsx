import { ServerScreen } from '@/dev/ServerScreen';
import { useOpened } from '@/dev/to-driver';

/** `server` asks the census server until it answers. */
export default function ServerRoute() {
  useOpened();
  return <ServerScreen />;
}
