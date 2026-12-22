import { StyleSheet, View } from 'react-native';

import type { Words } from '@/i18n';

import { AppText } from '../../base/AppText';
import { Icon } from '../../base/Icon';
import type { IconName } from '../../icons/paths';
import { useAppearance } from '../../theme/appearance';
import { shape, space, type Fill } from '../../tokens';
import { TextButton } from '../actions/buttons';

export type MessageKind = 'information' | 'success' | 'waiting' | 'error';

export const MESSAGE: Readonly<Record<MessageKind, { icon: IconName; tone: Fill }>> = {
  information: { icon: 'information', tone: 'brand' },
  success: { icon: 'success', tone: 'success' },
  waiting: { icon: 'waiting', tone: 'waiting' },
  error: { icon: 'error', tone: 'error' },
};

export interface BannerProps {
  readonly kind: MessageKind;
  readonly words: Words;
  readonly detail?: Words;
  readonly action?: { readonly words: Words; readonly onPress: () => void };
  readonly testID?: string;
}

/** Stays until what it says is no longer so. */
export function Banner({ kind, words, detail, action, testID }: BannerProps) {
  const { color } = useAppearance();
  const { icon, tone } = MESSAGE[kind];
  return (
    <View
      testID={testID}
      style={[styles.banner, { backgroundColor: color.surface, borderColor: color[tone] }]}
    >
      <Icon name={icon} tone={tone} />
      <View style={styles.words}>
        <AppText words={words} role="labelStrong" live="polite" />
        {detail === undefined ? null : <AppText words={detail} />}
        {action === undefined ? null : (
          <View style={styles.action}>
            <TextButton {...action} />
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    gap: space.md,
    padding: space.md,
    borderWidth: shape.border,
    borderRadius: shape.radius,
  },
  words: { flex: 1, gap: space.xs },
  // The words of the button stand in line with the words above it.
  action: { alignItems: 'flex-start', marginLeft: -space.sm },
});
