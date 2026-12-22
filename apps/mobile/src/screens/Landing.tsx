import { useRouter } from 'expo-router';

import { AppText } from '@/design-system/base/AppText';
import { SecondaryButton } from '@/design-system/components/actions/buttons';
import { TopBar } from '@/design-system/components/structure/TopBar';
import { ScreenStates } from '@/design-system/states/ScreenStates';
import { useOffline } from '@/services/network-state';

/** Stands in for Home, which S07 brings. */
export function LandingScreen() {
  const router = useRouter();
  return (
    <ScreenStates
      state="ready"
      offline={useOffline()}
      top={<TopBar title="app.name" />}
      testID="landing"
    >
      <AppText words="entry.signed_in" />
      <SecondaryButton
        words="entry.sign_in_again"
        onPress={() => router.push('/mobile')}
        testID="sign-in-again"
      />
    </ScreenStates>
  );
}
