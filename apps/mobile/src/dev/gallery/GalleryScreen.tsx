import { ListRow } from '@/design-system/components/structure/ListRow';
import { Screen } from '@/design-system/components/structure/Screen';
import { TopBar } from '@/design-system/components/structure/TopBar';
import { LayoutProbe } from '@/design-system/probe/LayoutProbe';
import { ErrorState } from '@/design-system/states/ErrorState';
import { OfflineStrip } from '@/design-system/states/OfflineStrip';
import { useOffline } from '@/services/network-state';

import { tellDriver } from '../to-driver';

import { AppearanceBar } from './AppearanceBar';
import { GALLERY, type GalleryPage, type GalleryPageId } from './pages';

const strip = (offline: boolean) =>
  offline ? <OfflineStrip words="gallery.offline" /> : undefined;

/** The list of pages. Test builds only. */
export function GalleryIndex({
  onOpen,
  onForms,
  onBack,
}: {
  onOpen: (page: GalleryPageId) => void;
  onForms: () => void;
  onBack: () => void;
}) {
  const offline = useOffline();
  return (
    <Screen
      top={<TopBar title="gallery.title" onBack={onBack} trailing={<AppearanceBar />} />}
      strip={strip(offline)}
      testID="gallery"
    >
      <ListRow title="gallery.form_preview" onPress={onForms} testID="open-form-preview" />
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
  const { title, Content, Tabs }: GalleryPage = GALLERY[page];
  return (
    <Screen
      top={<TopBar title={title} onBack={onBack} trailing={<AppearanceBar />} />}
      strip={strip(offline)}
      tabs={Tabs === undefined ? undefined : <Tabs />}
      testID={`gallery-${page}`}
    >
      <Content />
    </Screen>
  );
}

export function ProbedGalleryPage({ page, onBack }: { page: GalleryPageId; onBack: () => void }) {
  return (
    <LayoutProbe page={page} tell={tellDriver}>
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
