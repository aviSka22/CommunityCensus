import { useRouter, type Href } from 'expo-router';

import { TabBar, type Tab } from '@/design-system/components/structure/TabBar';
import { pageTiming } from '@/services/entries/page-timing';

export type TabId = 'home' | 'entries' | 'news';

interface AppTab extends Tab<TabId> {
  /** Its file in `app/(app)/(tabs)/`. */
  readonly route: string;
  readonly href: Href;
}

/** From left to right, and never more than four. Back leads from each of them to the first. */
export const TABS: readonly AppTab[] = [
  { id: 'home', icon: 'home', words: 'glossary.tab_home', route: 'index', href: '/' },
  {
    ...{ id: 'entries', icon: 'entries', words: 'glossary.tab_entries' },
    ...{ route: 'entries', href: '/entries' },
  },
  {
    ...{ id: 'news', icon: 'news', words: 'glossary.tab_news' },
    ...{ route: 'announcements', href: '/announcements' },
  },
];

/**
 * The bar of a tab's landing page, which draws it itself: so its main action stands above the bar,
 * and the bar above the phone's own line at the bottom.
 */
export function AppTabs({ selected }: { readonly selected: TabId }) {
  const router = useRouter();
  return (
    <TabBar
      tabs={TABS}
      selected={selected}
      onSelect={(chosen) => {
        const tab = TABS.find(({ id }) => id === chosen);
        if (tab === undefined) return;
        if (tab.id === 'entries') pageTiming.begin('entries');
        router.navigate(tab.href);
      }}
    />
  );
}
