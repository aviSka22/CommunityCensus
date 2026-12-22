import { addNetworkStateListener, getNetworkStateAsync } from 'expo-network';
import { useEffect, useState } from 'react';

import { ListRow } from '@/design-system/components/structure/ListRow';
import { Screen } from '@/design-system/components/structure/Screen';
import { TopBar } from '@/design-system/components/structure/TopBar';
import { LayoutProbe } from '@/design-system/probe/LayoutProbe';
import { ErrorState } from '@/design-system/states/ErrorState';
import { OfflineStrip } from '@/design-system/states/OfflineStrip';

import { AppearanceBar } from './AppearanceBar';
import { GALLERY, type GalleryPageId } from './pages';

function useOffline(): boolean {
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    let mounted = true;
    const hear = (connected: boolean | undefined) => mounted && setOffline(connected === false);
    const subscription = addNetworkStateListener((state) => hear(state.isConnected));
    getNetworkStateAsync().then(
      (state) => hear(state.isConnected),
      () => undefined,
    );
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);
  return offline;
}

const strip = (offline: boolean) =>
  offline ? <OfflineStrip words="gallery.offline" /> : undefined;

/** The list of pages. Test builds only. */
export function GalleryIndex({
  onOpen,
  onBack,
}: {
  onOpen: (page: GalleryPageId) => void;
  onBack: () => void;
}) {
  const offline = useOffline();
  return (
    <Screen
      top={<TopBar title="gallery.title" onBack={onBack} trailing={<AppearanceBar />} />}
      strip={strip(offline)}
      testID="gallery"
    >
      {(Object.keys(GALLERY) as GalleryPageId[]).map((id) => (
        <ListRow
          key={id}
          title={GALLERY[id].title}
          onPress={() => onOpen(id)}
          testID={`open-${id}`}
        />
      ))}
    </Screen>
  );
}

/** One page, with the switches above it. */
export function GalleryPageScreen({ page, onBack }: { page: GalleryPageId; onBack: () => void }) {
  const offline = useOffline();
  const { title, Content } = GALLERY[page];
  return (
    <Screen
      top={<TopBar title={title} onBack={onBack} trailing={<AppearanceBar />} />}
      strip={strip(offline)}
      testID={`gallery-${page}`}
    >
      <Content />
    </Screen>
  );
}

export function ProbedGalleryPage({ page, onBack }: { page: GalleryPageId; onBack: () => void }) {
  return (
    <LayoutProbe page={page}>
      <GalleryPageScreen page={page} onBack={onBack} />
    </LayoutProbe>
  );
}

/** What stands in place of a page that could not be drawn. */
export function GalleryFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <Screen>
      <ErrorState what="gallery.failed" onRetry={onRetry} />
    </Screen>
  );
}
