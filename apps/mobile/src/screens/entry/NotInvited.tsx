import { useRouter } from 'expo-router';

import { AppText } from '@/design-system/base/AppText';
import { MainButton } from '@/design-system/components/actions/buttons';
import { TopBar } from '@/design-system/components/structure/TopBar';
import { ScreenStates } from '@/design-system/states/ScreenStates';

/** The same words for every number that may not sign in: they tell nothing about the number. */
export function NotInvitedScreen() {
  const router = useRouter();
  return <NotInvitedView onAnother={() => router.dismissTo('/mobile')} />;
}

export function NotInvitedView({ onAnother }: { onAnother: () => void }) {
  return (
    <ScreenStates
      state="ready"
      offline={false}
      top={<TopBar title="entry.notInvited.title" onBack={onAnother} />}
      action={
        <MainButton words="entry.notInvited.another" onPress={onAnother} testID="another-number" />
      }
      testID="not-invited"
    >
      <AppText words="entry.notInvited.what_to_do" />
    </ScreenStates>
  );
}
