import { Screen } from '@/design-system/components/structure/Screen';
import { TopBar } from '@/design-system/components/structure/TopBar';
import { ErrorState } from '@/design-system/states/ErrorState';

/** The key store did not answer. Nothing is known, so nothing is asked for and nothing is made anew. */
export function StartFailedScreen({ onRetry }: { onRetry: () => void }) {
  return (
    <Screen top={<TopBar title="app.name" />} testID="start-failed">
      <ErrorState what="start.failed" onRetry={onRetry} />
    </Screen>
  );
}
