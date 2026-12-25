import { StyleSheet, View } from 'react-native';

import type { Words } from '@/i18n';

import { AppPressable } from '../../base/AppPressable';
import { AppText } from '../../base/AppText';
import { Icon } from '../../base/Icon';
import { onceForTwo } from '../../base/second-tap';
import type { IconName } from '../../icons/paths';
import { useAppearance } from '../../theme/appearance';
import { space } from '../../tokens';

export interface Tab<Id extends string> {
  readonly id: Id;
  readonly icon: IconName;
  readonly words: Words;
}

export interface TabBarProps<Id extends string> {
  /** Never more than four. */
  readonly tabs: readonly Tab<Id>[];
  readonly selected: Id;
  readonly onSelect: (id: Id) => void;
}

/** The chosen tab has a line above it and heavier words, not only another colour. */
export function TabBar<Id extends string>({ tabs, selected, onSelect }: TabBarProps<Id>) {
  const { color } = useAppearance();
  return (
    <View accessibilityRole="tablist" style={styles.bar}>
      {tabs.map(({ id, icon, words }) => {
        const chosen = id === selected;
        const tone = chosen ? 'brand' : 'textSecondary';
        return (
          <AppPressable
            key={id}
            name={words}
            role="tab"
            state={{ selected: chosen }}
            onPress={onceForTwo(() => onSelect(id))}
            pressedGround="background"
            testID={`tab-${id}`}
            style={[styles.tab, { borderTopColor: chosen ? color.brand : color.surface }]}
          >
            <Icon name={icon} tone={tone} />
            <AppText
              words={words}
              role={chosen ? 'labelStrong' : 'label'}
              tone={tone}
              align="center"
              inBar
            />
          </AppPressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row' },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingHorizontal: space.xs,
    paddingVertical: space.xs,
    borderTopWidth: space.xs,
  },
});
