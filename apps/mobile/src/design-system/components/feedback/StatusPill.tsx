import { StyleSheet, View } from 'react-native';

import type { TextKey } from '@/i18n';

import { AppText } from '../../base/AppText';
import { Icon } from '../../base/Icon';
import type { IconName } from '../../icons/paths';
import { useAppearance } from '../../theme/appearance';
import { shape, space, type TextTone } from '../../tokens';

interface StatusLook {
  readonly icon: IconName;
  readonly words: TextKey;
  readonly tone: TextTone;
}

/** One fixed icon and one fixed word for each status. There is no way to show a colour alone. */
export const STATUS = {
  draft: { icon: 'draft', words: 'glossary.draft', tone: 'textSecondary' },
  onThisPhone: { icon: 'onThisPhone', words: 'glossary.on_this_phone', tone: 'waiting' },
  sent: { icon: 'sent', words: 'glossary.sent', tone: 'success' },
  needsAttention: { icon: 'needsAttention', words: 'glossary.needs_attention', tone: 'error' },
} as const satisfies Readonly<Record<string, StatusLook>>;

export type Status = keyof typeof STATUS;

export function StatusPill({ status }: { status: Status }) {
  const { color } = useAppearance();
  const { icon, words, tone } = STATUS[status];
  return (
    <View
      testID={`status-${status}`}
      style={[styles.pill, { backgroundColor: color.background, borderColor: color[tone] }]}
    >
      <Icon name={icon} tone={tone} />
      <AppText words={words} role="labelStrong" tone={tone} />
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: space.xs,
    paddingHorizontal: space.sm,
    paddingVertical: space.xs,
    borderWidth: shape.border,
    borderRadius: shape.radius,
  },
});
