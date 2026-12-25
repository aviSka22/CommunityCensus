import { useCallback, useLayoutEffect, useMemo, useState } from 'react';
import type { LayoutChangeEvent } from 'react-native';

import { useAppearance } from '../theme/appearance';

/** However long a list is, the phone holds no more rows of it at a time (S14, S18). */
export const MOST_MOUNTED = 30;
/** The first rows stay mounted wherever a longer list stands, and these fill a phone. */
const FIRST_ROWS = 8;
/** One row reaches over the edge at each end. */
const ROWS_OVER_THE_EDGE = 2;

/** All that a `FlatList` is told so that it keeps to that, whatever phone it stands on. */
export interface Mounting {
  readonly initialNumToRender: number | undefined;
  readonly windowSize: number;
}

/**
 * `height` is what is in sight of the list, and always mounted. The window of a list is told in
 * such heights. `lowest` is the height of its lowest row with the gap: no row may be lower.
 */
export const mountingOf = (rows: number, height: number | null, lowest: number): Mounting => ({
  initialNumToRender: rows > MOST_MOUNTED ? FIRST_ROWS : undefined,
  windowSize:
    height === null
      ? 1
      : Math.max(1, ((MOST_MOUNTED - FIRST_ROWS - ROWS_OVER_THE_EDGE) * lowest) / height),
});

const heightIn = ({ nativeEvent }: LayoutChangeEvent) => nativeEvent.layout.height;

/** What the phone has measured of a list: its rows by their keys, and what stands above the first. */
function createTable() {
  const heights = new Map<string, number>();
  let above = 0;
  /** Where each row stands, worked out at the first question after something was measured. */
  let known: { readonly of: readonly string[]; readonly tops: readonly number[] } | null = null;

  return {
    measured: () => [...heights.values()],
    /** A row that was not measured yet counts as high as `usual`. */
    placeOf(keys: readonly string[], index: number, usual: number) {
      if (known?.of !== keys) {
        const tops = [above];
        for (const key of keys) tops.push((tops.at(-1) ?? above) + (heights.get(key) ?? usual));
        known = { of: keys, tops };
      }
      const top = known.tops[index] ?? 0;
      return { index, offset: top, length: (known.tops[index + 1] ?? top) - top };
    },
    setRow(key: string, height: number): void {
      heights.set(key, height);
      known = null;
    },
    setAbove(height: number): void {
      above = height;
      known = null;
    },
    /** Every row has another height now, or counts for another one. */
    forget(areRowsToo: boolean): void {
      if (areRowsToo) heights.clear();
      known = null;
    },
  };
}

/**
 * Tells a `FlatList` where its rows stand when something of another height stands above them. By
 * itself it leaves that out for every row that it has not measured. After a long throw of the
 * finger there is a gap then between the measured rows and the others, and whenever the page
 * stands in that gap the list mounts what it finds from its very first row on.
 */
export function useRowPlaces(keys: readonly string[], lowest: number) {
  const { textScale } = useAppearance();
  const [table] = useState(createTable);
  /** The rows that were not measured count as high as the first ones are on the whole. */
  const [usual, setUsual] = useState(lowest);
  useLayoutEffect(() => table.forget(true), [table, textScale.page]);
  useLayoutEffect(() => table.forget(false), [table, usual]);

  const getItemLayout = useCallback(
    (_data: unknown, index: number) => table.placeOf(keys, index, usual),
    [table, keys, usual],
  );
  return useMemo(
    () => ({
      getItemLayout,
      onAbove: (event: LayoutChangeEvent) => table.setAbove(heightIn(event)),
      onRow(key: string, event: LayoutChangeEvent) {
        table.setRow(key, heightIn(event));
        const all = table.measured();
        if (all.length !== Math.min(FIRST_ROWS, keys.length)) return;
        setUsual(Math.max(lowest, all.reduce((sum, height) => sum + height, 0) / all.length));
      },
    }),
    [table, getItemLayout, keys, lowest],
  );
}
