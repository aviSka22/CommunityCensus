import { AppText } from '@/design-system/base/AppText';
import { Icon } from '@/design-system/base/Icon';
import { MainButton } from '@/design-system/components/actions/buttons';
import { TopBar } from '@/design-system/components/structure/TopBar';
import { ScreenStates } from '@/design-system/states/ScreenStates';

const LINES = ['location.why_counted', 'location.why_when', 'location.why_optional'] as const;

/**
 * Before the first form, once: what the location is for. Continue opens the system's own question,
 * and no other button stands here that would lead around it (UX-05).
 */
export function WhyLocationView({ onContinue }: { readonly onContinue: () => void }) {
  return (
    <ScreenStates
      state="ready"
      offline={false}
      top={<TopBar title="home.add" />}
      action={
        <MainButton words="common.continue" onPress={onContinue} testID="why-location-continue" />
      }
      testID="why-location"
    >
      <Icon name="place" tone="brand" />
      <AppText words="location.why_title" role="title" header />
      {LINES.map((words) => (
        <AppText key={words} words={words} />
      ))}
    </ScreenStates>
  );
}
