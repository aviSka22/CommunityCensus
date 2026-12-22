import { useEffect, useState } from 'react';
import { Animated, StyleSheet } from 'react-native';

import type { Words } from '@/i18n';

import { AppText } from '../../base/AppText';
import { Icon } from '../../base/Icon';
import { useAppearance } from '../../theme/appearance';
import { shape, space } from '../../tokens';
import { MESSAGE, type MessageKind } from './Banner';

export interface ShortNoticeProps {
  readonly kind: MessageKind;
  readonly words: Words;
  readonly testID?: string;
}

/**
 * One line that says something was saved, sent or missed. It fades in, and is read aloud. The
 * screen decides when it goes; it holds no timer, so nothing vanishes while it is being read.
 */
export function ShortNotice({ kind, words, testID }: ShortNoticeProps) {
  const { color, motionMs } = useAppearance();
  const { icon, tone } = MESSAGE[kind];
  const [seen] = useState(() => new Animated.Value(motionMs === 0 ? 1 : 0));
  useEffect(() => {
    const movement = Animated.timing(seen, {
      toValue: 1,
      duration: motionMs,
      useNativeDriver: true,
    });
    movement.start();
    return () => movement.stop();
  }, [seen, motionMs]);
  return (
    <Animated.View
      testID={testID}
      style={[
        styles.notice,
        { opacity: seen, backgroundColor: color.surface, borderColor: color.border },
      ]}
    >
      <Icon name={icon} tone={tone} />
      <AppText words={words} live="polite" />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    padding: space.md,
    borderWidth: shape.border,
    borderRadius: shape.radius,
  },
});
