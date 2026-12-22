import { useRouter } from 'expo-router';

import { SecondaryButton } from '@/design-system/components/actions/buttons';
import { Screen } from '@/design-system/components/structure/Screen';
import { TopBar } from '@/design-system/components/structure/TopBar';
import { readAppInfo } from '@/services/app-info';

import { ToolchainCheck } from './ToolchainCheck';

/** What the native parts of this build answer, for the phone jobs. Test builds only. */
export function ToolchainScreen() {
  const router = useRouter();
  return (
    <Screen top={<TopBar title="app.name" />} testID="toolchain">
      <SecondaryButton
        words="gallery.open"
        onPress={() => router.push('/gallery')}
        testID="open-gallery"
      />
      <ToolchainCheck info={readAppInfo()} />
    </Screen>
  );
}
