import type { ReactNode } from 'react';
import { Modal, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Words } from '@/i18n';

import { AppText } from '../../base/AppText';
import { AdaptiveColumn } from '../../layout/AdaptiveColumn';
import { useAppearance } from '../../theme/appearance';
import { shape, space } from '../../tokens';
import { TextButton } from '../actions/buttons';

export interface BottomSheetProps {
  readonly open: boolean;
  readonly title: Words;
  /** Also the phone's own back button and gesture. */
  readonly onClose: () => void;
  readonly children: ReactNode;
  /** Stays in sight while the content scrolls. */
  readonly action?: ReactNode;
  /** Its action is the one way on, so no Close stands beside the title. */
  readonly hasOneButton?: boolean;
  readonly testID?: string;
}

/** Closed by a button in words, never only by a tap outside or a swipe. */
export function BottomSheet({
  open,
  title,
  onClose,
  children,
  action,
  hasOneButton = false,
  testID,
}: BottomSheetProps) {
  const { color, stacks } = useAppearance();
  const insets = useSafeAreaInsets();
  return (
    <Modal
      visible={open}
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <View
        style={[
          styles.dimmed,
          { backgroundColor: color.dimmed, paddingTop: insets.top + space.xl },
        ]}
      >
        <View
          accessibilityViewIsModal
          testID={testID}
          style={[
            styles.sheet,
            { backgroundColor: color.background, paddingBottom: insets.bottom + space.sm },
          ]}
        >
          <AdaptiveColumn>
            <View style={stacks ? styles.stacked : styles.sideBySide}>
              <View style={!stacks && styles.beside}>
                <AppText words={title} role="heading" header />
              </View>
              {hasOneButton ? null : (
                <TextButton words="common.close" icon="close" onPress={onClose} testID="close" />
              )}
            </View>
          </AdaptiveColumn>
          <ScrollView style={styles.scroll} keyboardShouldPersistTaps="handled">
            <AdaptiveColumn>
              <View style={styles.content}>{children}</View>
            </AdaptiveColumn>
          </ScrollView>
          {action === undefined ? null : (
            <AdaptiveColumn>
              <View style={styles.action}>{action}</View>
            </AdaptiveColumn>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  dimmed: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    flexShrink: 1,
    borderTopLeftRadius: shape.radius,
    borderTopRightRadius: shape.radius,
    paddingTop: space.sm,
  },
  sideBySide: { flexDirection: 'row', alignItems: 'center', columnGap: space.sm },
  // The words of a title need the whole width at 200 percent.
  stacked: { alignItems: 'flex-start' },
  beside: { flex: 1 },
  scroll: { flexGrow: 0, flexShrink: 1 },
  content: { gap: space.md, paddingVertical: space.sm },
  action: { gap: space.sm, paddingTop: space.sm },
});
