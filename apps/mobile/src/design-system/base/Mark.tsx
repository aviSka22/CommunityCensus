import { StyleSheet, View } from 'react-native';

import type { Words } from '@/i18n';

import type { IconName } from '../icons/paths';
import { space, type TextTone } from '../tokens';

import { AppText } from './AppText';
import { Icon } from './Icon';

export interface MarkProps {
  readonly icon: IconName;
  readonly words: Words;
  readonly tone: TextTone;
}

/** A line with its icon: something to be seen at once among other lines, and never by a colour alone. */
export const Mark = ({ icon, words, tone }: MarkProps) => (
  <View style={styles.mark}>
    <Icon name={icon} tone={tone} />
    <AppText words={words} tone={tone} />
  </View>
);

const styles = StyleSheet.create({ mark: { flexDirection: 'row', gap: space.sm } });
