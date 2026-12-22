import { useMemo, useRef, type ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  View,
  type ScrollViewInstance,
  type ViewInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AdaptiveColumn } from '../../layout/AdaptiveColumn';
import { useAppearance } from '../../theme/appearance';
import { shape, space } from '../../tokens';

import { SightContext, type Sight } from './InSight';

export interface ScreenProps {
  /** The practice banner, above everything else. */
  readonly banner?: ReactNode;
  readonly top?: ReactNode;
  /** The offline strip, under the top bar. */
  readonly strip?: ReactNode;
  /** The one main action. It stays above the keyboard and above the tab bar. */
  readonly action?: ReactNode;
  readonly tabs?: ReactNode;
  /** False when the content scrolls by itself, as a long list does. */
  readonly scrolls?: boolean;
  readonly children: ReactNode;
  readonly testID?: string;
}

/** The frame of every screen: safe areas, keyboard, the slots, and the centred column. */
export function Screen({
  banner,
  top,
  strip,
  action,
  tabs,
  scrolls = true,
  children,
  testID,
}: ScreenProps) {
  const { color } = useAppearance();
  const insets = useSafeAreaInsets();
  const below = { paddingBottom: insets.bottom };
  const line = { borderColor: color.border };
  const scroll = useRef<ScrollViewInstance>(null);
  const content = useRef<ViewInstance>(null);
  const sight = useMemo<Sight>(
    () => ({
      bring(piece) {
        if (content.current === null) return;
        piece.measureLayout(content.current, (_x, y) => {
          // The gap above it is the one at the top of the page.
          scroll.current?.scrollTo({ y, animated: false });
        });
      },
    }),
    [],
  );

  return (
    <View
      testID={testID}
      style={[
        styles.fill,
        {
          backgroundColor: color.background,
          paddingTop: insets.top,
          paddingLeft: insets.left,
          paddingRight: insets.right,
        },
      ]}
    >
      {banner}
      {top}
      {strip}
      <KeyboardAvoidingView behavior="padding" style={styles.fill}>
        {scrolls ? (
          <ScrollView
            ref={scroll}
            style={styles.fill}
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
          >
            <AdaptiveColumn>
              <View ref={content} style={styles.pieces}>
                <SightContext value={sight}>{children}</SightContext>
              </View>
            </AdaptiveColumn>
          </ScrollView>
        ) : (
          <View style={styles.fill}>{children}</View>
        )}
        {action === undefined ? null : (
          <View style={[styles.action, line, tabs === undefined && below]}>
            <AdaptiveColumn>
              <View style={styles.actionInside}>{action}</View>
            </AdaptiveColumn>
          </View>
        )}
      </KeyboardAvoidingView>
      {tabs === undefined ? null : (
        <View style={[styles.tabs, line, below, { backgroundColor: color.surface }]}>{tabs}</View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { flexGrow: 1, paddingVertical: space.lg },
  pieces: { gap: space.md },
  action: { borderTopWidth: shape.border },
  actionInside: { paddingVertical: space.md, gap: space.sm },
  tabs: { borderTopWidth: shape.border },
});
