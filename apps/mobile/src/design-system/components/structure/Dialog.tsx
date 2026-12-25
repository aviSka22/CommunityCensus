import type { ReactNode } from 'react';
import { Modal, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Words } from '@/i18n';

import { AppText } from '../../base/AppText';
import { useAppearance } from '../../theme/appearance';
import { layout, shape, space } from '../../tokens';

export interface DialogProps {
  readonly open: boolean;
  readonly title: Words;
  readonly body: Words;
  /** One or two buttons, one above the other. The safe one comes last. */
  readonly actions: ReactNode;
  readonly onClose: () => void;
  readonly testID?: string;
}

export function Dialog({ open, title, body, actions, onClose, testID }: DialogProps) {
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
          {
            backgroundColor: color.dimmed,
            paddingTop: insets.top + space.lg,
            paddingBottom: insets.bottom + space.lg,
          },
        ]}
      >
        <View
          accessibilityViewIsModal
          // Android is not told of the line above: there the words would stand beside this box.
          collapsable={false}
          testID={testID}
          style={[styles.box, { backgroundColor: color.background }]}
        >
          <ScrollView style={styles.scroll} contentContainerStyle={styles.words}>
            {/* At 200 percent a long name in it would be broken in two on the smallest phone. */}
            <AppText words={title} role={stacks ? 'labelStrong' : 'heading'} header />
            <AppText words={body} />
          </ScrollView>
          <View style={styles.actions}>{actions}</View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  dimmed: { flex: 1, justifyContent: 'center', paddingHorizontal: layout.screenEdge },
  box: {
    flexShrink: 1,
    width: '100%',
    maxWidth: layout.columnMax,
    alignSelf: 'center',
    padding: space.lg,
    gap: space.lg,
    borderRadius: shape.radius,
  },
  scroll: { flexGrow: 0, flexShrink: 1 },
  words: { gap: space.sm },
  actions: { gap: space.sm },
});
