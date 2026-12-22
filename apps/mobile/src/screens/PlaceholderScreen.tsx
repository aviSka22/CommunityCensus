import { useRouter } from 'expo-router';

import { SecondaryButton } from '@/design-system/components/actions/buttons';
import { Screen } from '@/design-system/components/structure/Screen';
import { TopBar } from '@/design-system/components/structure/TopBar';
import { ToolchainCheck } from '@/dev/toolchain-check/ToolchainCheck';
import { readAppInfo } from '@/services/app-info';

/** Stands in until S05 brings Welcome and language. */
export function PlaceholderScreen() {
  const info = readAppInfo();
  const router = useRouter();
  return (
    <Screen top={<TopBar title="app.name" />}>
      {info.variant === 'production' ? null : (
        <>
          <SecondaryButton
            words="gallery.open"
            onPress={() => router.push('/gallery')}
            testID="open-gallery"
          />
          <ToolchainCheck info={info} />
        </>
      )}
    </Screen>
  );
}
