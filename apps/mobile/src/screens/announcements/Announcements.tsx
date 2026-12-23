import { EmptyState } from '@/design-system/components/feedback/EmptyState';
import { TopBar } from '@/design-system/components/structure/TopBar';
import { ScreenStates } from '@/design-system/states/ScreenStates';
import { AppTabs } from '@/navigation/tabs';
import { useOffline } from '@/services/network-state';

export function AnnouncementsScreen() {
  return <AnnouncementsView offline={useOffline()} />;
}

/** In place of the inbox, which S26 builds here. Until then nobody can send an announcement. */
export function AnnouncementsView({ offline }: { readonly offline: boolean }) {
  return (
    <ScreenStates
      state="ready"
      offline={offline}
      top={<TopBar title="tabs.announcements" />}
      tabs={<AppTabs selected="news" />}
      testID="announcements"
    >
      <EmptyState icon="news" words="tabs.announcements_empty" />
    </ScreenStates>
  );
}
