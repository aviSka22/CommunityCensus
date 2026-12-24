import { act, fireEvent, screen } from '@testing-library/react-native';

export interface PlayedList {
  /** Of the list itself. */
  readonly testID: string;
  /** The test ID of a row before its number, which counts from `first`. */
  readonly row: string;
  readonly first?: number;
  readonly count: number;
  /** What is in sight of the list, and how high each of its rows is. */
  readonly height: number;
  readonly rowHeight: number;
  /** What stands above the first row and scrolls with it, by its test ID, and how high that is. */
  readonly above?: { readonly testID: string; readonly height: number };
}

/**
 * A phone that lays out a long list, and moves it. For tests with fake timers: the list mounts more
 * of its rows after a while, which a busy machine would stretch or skip.
 */
export function playList(played: PlayedList) {
  const { testID, row, first = 0, count, height, rowHeight } = played;
  const above = played.above?.height ?? 0;
  const most = { rows: 0 };
  /** The numbers of the rows that are mounted now, from 0. */
  const mounted = (): number[] =>
    screen
      .queryAllByTestId(new RegExp(`^${row}\\d+$`))
      .map(({ props }) => Number(String(props['testID']).slice(row.length)) - first);
  /** What the list has put around a row, to be told how high it is. */
  function cellOf(at: number) {
    let cell = screen.getByTestId(`${row}${at + first}`);
    while (cell.props['onLayout'] === undefined && cell.parent !== null) cell = cell.parent;
    return cell;
  }
  /** The phone lays out what is mounted, and the list then mounts more, until it has enough. */
  async function settle() {
    for (let before: number[] = []; before.join() !== mounted().join();) {
      before = mounted();
      for (const at of before) {
        // What the list has let go while the others were laid out needs no place any more.
        if (screen.queryByTestId(`${row}${at + first}`) === null) continue;
        const layout = { x: 0, y: above + at * rowHeight, width: 320, height: rowHeight };
        await fireEvent(cellOf(at), 'layout', { nativeEvent: { layout } });
      }
      await act(() => jest.advanceTimersByTimeAsync(60));
      most.rows = Math.max(most.rows, mounted().length);
    }
  }
  const whole = above + count * rowHeight;
  return {
    mounted,
    /** The most rows that were ever mounted together. */
    most,
    /** As far as the list goes. */
    end: whole - height,
    async begin() {
      const layout = { x: 0, y: 0, width: 320, height };
      const list = screen.getByTestId(testID);
      if (played.above !== undefined) {
        await fireEvent(screen.getByTestId(played.above.testID), 'layout', {
          nativeEvent: { layout: { ...layout, height: above } },
        });
      }
      await fireEvent(list, 'layout', { nativeEvent: { layout } });
      await fireEvent(list, 'contentSizeChange', 320, whole);
      await settle();
    },
    async moveTo(y: number) {
      const contentSize = { width: 320, height: whole };
      const layoutMeasurement = { width: 320, height };
      await fireEvent.scroll(screen.getByTestId(testID), {
        nativeEvent: { contentOffset: { x: 0, y }, contentSize, layoutMeasurement },
      });
      await settle();
    },
    /** The numbers of the rows of which a part is to be seen there. */
    inSight(y: number): number[] {
      const from = Math.max(0, Math.floor((y - above) / rowHeight));
      const to = Math.min(count, Math.ceil((y - above + height) / rowHeight));
      return Array.from({ length: Math.max(0, to - from) }, (_, at) => from + at);
    },
  };
}
