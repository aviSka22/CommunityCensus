import { useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import {
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type ScrollViewInstance,
  type ScrollViewProps,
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
  /** The offline strip, under the top bar. It scrolls away with the page. */
  readonly strip?: ReactNode;
  /** The one main action. It stays above the keyboard and above the tab bar. */
  readonly action?: ReactNode;
  readonly tabs?: ReactNode;
  /** False when the content scrolls by itself, as a long list does. */
  readonly scrolls?: boolean;
  readonly children: ReactNode;
  readonly testID?: string;
}

/**
 * Where the strip stands. At 200 percent it is as high as the page of a small phone, so it is a
 * part of what scrolls. When the network goes, it comes where the page stands, to be seen, and
 * goes to its place at the top when the page moves.
 */
function useStrip(isThere: boolean, scroll: RefObject<ScrollViewInstance | null>) {
  const stands = useRef(0);
  const came = useRef(0);
  const height = useRef(0);
  const [stripAt, setStripAt] = useState(0);
  useLayoutEffect(() => {
    if (isThere) {
      came.current = stands.current;
      setStripAt(stands.current);
    } else if (stands.current !== came.current) {
      // It goes from above what the member reads, which stays where it is.
      scroll.current?.scrollTo({ y: stands.current - height.current, animated: false });
    }
  }, [isThere, scroll]);
  const onScroll: ScrollViewProps['onScroll'] = ({ nativeEvent }) => {
    const { y } = nativeEvent.contentOffset;
    if (y !== stands.current) setStripAt(0);
    stands.current = y;
  };
  const onLayout = ({ nativeEvent }: LayoutChangeEvent) => {
    height.current = nativeEvent.layout.height;
  };
  return { stripAt, onScroll, onLayout };
}

/**
 * Once the phone has drawn what is drawn here now. That may be a frame later than here, so it is
 * certain only in the second.
 */
function onceDrawn(act: () => void) {
  requestAnimationFrame(() => requestAnimationFrame(act));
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
  // Under everything, and under what makes way for the keyboard: that covers the phone's own line at
  // the edge as well, and Next then stands right above it.
  const edge = { paddingBottom: insets.bottom };
  const line = { borderColor: color.border };
  const scroll = useRef<ScrollViewInstance>(null);
  const page = useRef<ViewInstance>(null);
  const sight = useMemo<Sight>(
    () => ({
      bring(piece) {
        // Android scrolls back to the field that has the keyboard when it draws a line that came
        // above that field, such as what is wrong with an earlier question. The page moves after
        // that, or the member would not see where Next leads.
        onceDrawn(() => {
          if (page.current === null) return;
          piece.measureLayout(page.current, (_x, y) => {
            // The gap above it is the one at the top of the page.
            scroll.current?.scrollTo({ y: y - space.lg, animated: false });
          });
        });
      },
    }),
    [],
  );
  const hasStrip = strip !== undefined;
  const { stripAt, onScroll, onLayout } = useStrip(hasStrip, scroll);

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
      {scrolls ? null : strip}
      <KeyboardAvoidingView behavior="padding" style={styles.fill}>
        {scrolls ? (
          <ScrollView
            ref={scroll}
            style={styles.fill}
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            onScroll={onScroll}
          >
            <View ref={page}>
              {hasStrip ? (
                <View
                  onLayout={onLayout}
                  style={[styles.strip, { transform: [{ translateY: stripAt }] }]}
                >
                  {strip}
                </View>
              ) : null}
              <AdaptiveColumn>
                <View style={styles.pieces}>
                  <SightContext value={sight}>{children}</SightContext>
                </View>
              </AdaptiveColumn>
            </View>
          </ScrollView>
        ) : (
          <View style={styles.fill}>{children}</View>
        )}
        {action === undefined ? null : (
          <View style={[styles.action, line]}>
            <AdaptiveColumn>
              <View style={styles.actionInside}>{action}</View>
            </AdaptiveColumn>
          </View>
        )}
      </KeyboardAvoidingView>
      {tabs === undefined ? null : (
        <View style={[styles.tabs, line, edge, { backgroundColor: color.surface }]}>{tabs}</View>
      )}
      {tabs !== undefined || action === undefined ? null : <View style={edge} />}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { flexGrow: 1 },
  // Drawn over the page while it is not in its place.
  strip: { zIndex: 1 },
  pieces: { gap: space.md, paddingVertical: space.lg },
  action: { borderTopWidth: shape.border },
  actionInside: { paddingVertical: space.md, gap: space.sm },
  tabs: { borderTopWidth: shape.border },
});
