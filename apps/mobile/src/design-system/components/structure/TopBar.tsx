import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Words } from '@/i18n';

import { AppPressable } from '../../base/AppPressable';
import { AppText, BarContext } from '../../base/AppText';
import { Icon } from '../../base/Icon';
import { onceForTwo } from '../../base/second-tap';
import { AdaptiveColumn } from '../../layout/AdaptiveColumn';
import { space } from '../../tokens';

export interface TopBarProps {
  readonly title: Words;
  /** Left out only on the landing screen of a tab. */
  readonly onBack?: () => void;
  readonly trailing?: ReactNode;
}

/** Back stands above the title, not beside it, so that a long Kannada title has the full width. */
export function TopBar({ title, onBack, trailing }: TopBarProps) {
  return (
    <AdaptiveColumn>
      {onBack === undefined && trailing === undefined ? null : (
        <View style={styles.row}>
          {onBack === undefined ? (
            <View />
          ) : (
            <AppPressable name="common.back" onPress={onceForTwo(onBack)} testID="back">
              <View style={styles.back}>
                <Icon name="back" tone="brand" />
                <AppText words="common.back" role="labelStrong" tone="brand" inBar />
              </View>
            </AppPressable>
          )}
          <BarContext value={true}>
            <View style={styles.trailing}>{trailing}</View>
          </BarContext>
        </View>
      )}
      <View style={styles.title}>
        <AppText words={title} role="title" header inBar />
      </View>
    </AdaptiveColumn>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: space.sm },
  back: { flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingRight: space.sm },
  trailing: { flexShrink: 1 },
  title: { paddingVertical: space.sm },
});
