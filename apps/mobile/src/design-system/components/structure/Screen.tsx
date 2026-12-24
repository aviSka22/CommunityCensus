import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  View,
  type FlatListInstance,
  type LayoutChangeEvent,
  type ScrollViewProps,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AdaptiveColumn } from '../../layout/AdaptiveColumn';
import { mountingOf, useRowPlaces } from '../../layout/long-list';
import { useAppearance } from '../../theme/appearance';
import { shape, space } from '../../tokens';

import { SightContext } from './InSight';
import { useSight } from './sight';

/** A long list under the pieces of a page, which scrolls with them. */
export interface Rows {
  /** One for each row, in their order. */
  readonly keys: readonly string[];
  /** Only the rows about the screen are drawn. */
  readonly draw: (at: number) => ReactNode;
  /** No row is lower than this, whatever it says: there are never more than thirty at a time. */
  readonly lowest: number;
  /** The member comes near the last one. */
  readonly onNearEnd?: () => void;
}

export interface ScreenProps {
  /** The practice banner, above everything else. */
  readonly banner?: ReactNode;
  readonly top?: ReactNode;
  /** The offline strip, under the top bar. It scrolls away with the page. */
  readonly strip?: ReactNode;
  /** The one main action. It stays above the keyboard and above the tab bar. */
  readonly action?: ReactNode;
  readonly tabs?: ReactNode;
  /** False when the content scrolls by itself. */
  readonly scrolls?: boolean;
  readonly rows?: Rows;
  readonly children: ReactNode;
  readonly testID?: string;
}

/**
 * Where the strip stands. At 200 percent it is as high as the page of a small phone, so it is a
 * part of what scrolls. When the network goes, it comes where the page stands, to be seen, and
 * goes to its place at the top when the page moves.
 */
function useStrip(isThere: boolean, scrollTo: (y: number) => void) {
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
      scrollTo(stands.current - height.current);
    }
  }, [isThere, scrollTo]);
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

interface RowListProps extends Pick<ScrollViewProps, 'onScroll'> {
  readonly rows: Rows;
  readonly list: RefObject<FlatListInstance | null>;
  /** What stands above the first row, and scrolls with it. */
  readonly pieces: ReactNode;
}

function RowList({ rows, list, pieces, onScroll }: RowListProps) {
  const { keys, draw, lowest, onNearEnd } = rows;
  const [height, setHeight] = useState<number | null>(null);
  const places = useRowPlaces(keys, lowest);
  return (
    <FlatList
      ref={list}
      style={styles.fill}
      data={keys}
      keyExtractor={(key) => key}
      renderItem={({ item, index }) => (
        <View onLayout={(event) => places.onRow(item, event)}>
          <AdaptiveColumn>{draw(index)}</AdaptiveColumn>
        </View>
      )}
      ListHeaderComponent={
        <View onLayout={places.onAbove} testID="above-rows">
          {pieces}
        </View>
      }
      ListHeaderComponentStyle={styles.above}
      contentContainerStyle={styles.end}
      keyboardShouldPersistTaps="handled"
      onScroll={onScroll}
      // Left to itself it draws ten pages above the screen and ten below it.
      {...mountingOf(keys.length, height, lowest)}
      getItemLayout={places.getItemLayout}
      onLayout={({ nativeEvent }) => setHeight(nativeEvent.layout.height)}
      // The strip can stand outside the piece that it belongs to, which Android would leave out.
      removeClippedSubviews={false}
      onEndReached={onNearEnd}
      onEndReachedThreshold={1}
      testID="rows"
    />
  );
}

/** The frame of every screen: safe areas, keyboard, the slots, and the centred column. */
export function Screen({
  banner,
  top,
  strip,
  action,
  tabs,
  scrolls = true,
  rows,
  children,
  testID,
}: ScreenProps) {
  const { color } = useAppearance();
  const insets = useSafeAreaInsets();
  // Under everything, and under what makes way for the keyboard: that covers the phone's own line at
  // the edge as well, and Next then stands right above it.
  const edge = { paddingBottom: insets.bottom };
  const line = { borderColor: color.border };
  const { scroll, page, sight } = useSight();
  const list = useRef<FlatListInstance>(null);
  const scrollTo = useCallback(
    (y: number) => {
      scroll.current?.scrollTo({ y, animated: false });
      list.current?.scrollToOffset({ offset: y, animated: false });
    },
    [scroll],
  );
  const hasStrip = strip !== undefined;
  const { stripAt, onScroll, onLayout } = useStrip(hasStrip, scrollTo);

  const pieces = (
    <>
      {hasStrip ? (
        <View onLayout={onLayout} style={[styles.above, { transform: [{ translateY: stripAt }] }]}>
          {strip}
        </View>
      ) : null}
      <AdaptiveColumn>
        <View style={styles.pieces}>
          <SightContext value={sight}>{children}</SightContext>
        </View>
      </AdaptiveColumn>
    </>
  );
  function content() {
    if (!scrolls) return <View style={styles.fill}>{children}</View>;
    if (rows !== undefined) return <RowList {...{ rows, list, pieces, onScroll }} />;
    return (
      <ScrollView
        ref={scroll}
        style={styles.fill}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        onScroll={onScroll}
      >
        <View ref={page}>{pieces}</View>
      </ScrollView>
    );
  }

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
        {content()}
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
  end: { flexGrow: 1, paddingBottom: space.lg },
  // The strip is drawn over the page while it is not in its place.
  above: { zIndex: 1 },
  pieces: { gap: space.md, paddingVertical: space.lg },
  action: { borderTopWidth: shape.border },
  actionInside: { paddingVertical: space.md, gap: space.sm },
  tabs: { borderTopWidth: shape.border },
});
