import { useRouter } from 'expo-router';

import { MainButton } from '@/design-system/components/actions/buttons';
import { EmptyState } from '@/design-system/components/feedback/EmptyState';
import { TopBar } from '@/design-system/components/structure/TopBar';
import { ScreenStates } from '@/design-system/states/ScreenStates';
import { AppTabs } from '@/navigation/tabs';
import { useAddHousehold } from '@/screens/collection/LowSpace';
import { useFlow } from '@/services/collection';
import { useOffline } from '@/services/network-state';

export function EntriesScreen() {
  const router = useRouter();
  const flow = useFlow();
  const { add, sheet } = useAddHousehold(() => {
    void flow.start();
    router.push('/household');
  });
  return (
    <>
      <EntriesView offline={useOffline()} onAdd={add} />
      {sheet}
    </>
  );
}

export interface EntriesViewProps {
  readonly offline: boolean;
  readonly onAdd: () => void;
}

/** In place of the member's list, which S18's package 18-E builds here. */
export function EntriesView({ offline, onAdd }: EntriesViewProps) {
  return (
    <ScreenStates
      state="ready"
      offline={offline}
      top={<TopBar title="glossary.tab_entries" />}
      action={<MainButton words="home.add" icon="add" onPress={onAdd} testID="add-household" />}
      tabs={<AppTabs selected="entries" />}
      testID="entries"
    >
      <EmptyState words="tabs.entries_empty" />
    </ScreenStates>
  );
}
