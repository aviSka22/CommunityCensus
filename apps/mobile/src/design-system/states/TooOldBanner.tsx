import { Banner } from '../components/feedback/Banner';

export interface TooOldBannerProps {
  readonly onUpdate: () => void;
}

/** An old app stops new entries only, and never the sending (PA-34). */
export function TooOldBanner({ onUpdate }: TooOldBannerProps) {
  return (
    <Banner
      kind="waiting"
      words="state.too_old"
      detail="state.too_old_safe"
      action={{ words: 'state.update', onPress: onUpdate }}
      testID="state-too-old"
    />
  );
}
