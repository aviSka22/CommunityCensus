import { ReopenScreen } from '@/dev/fill/ReopenScreen';
import { useOpened } from '@/dev/to-driver';

/** `reopen` opens the newest unfinished household again, and says where it stands. */
export default function ReopenRoute() {
  useOpened();
  return <ReopenScreen />;
}
