import { act, fireEvent, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import {
  AccessibilityInfo,
  DeviceEventEmitter,
  Keyboard,
  ScrollView,
  StyleSheet,
  View,
  type ViewProps,
} from 'react-native';

import { playList } from '@/dev/played-list';
import { pageMoved, renderIn } from '@/dev/render';

import { AppText } from '../../base/AppText';
import { MainButton } from '../actions/buttons';
import { TextField } from '../entry/TextField';
import { OfflineStrip } from '../../states/OfflineStrip';
import { MOST_MOUNTED } from '../../layout/long-list';
import { space } from '../../tokens';

import { InSight } from './InSight';
import { Screen, type Rows } from './Screen';

/** What scrolls an element, if anything does. */
function scrollerOf(testID: string) {
  let around = screen.getByTestId(testID).parent;
  while (around !== null && around.type !== 'RCTScrollView') around = around.parent;
  return around;
}

/** What the phone says when its keyboard has come or gone. */
const keyboard = (isOpen: boolean) =>
  act(() => {
    DeviceEventEmitter.emit(isOpen ? 'keyboardDidShow' : 'keyboardDidHide', {
      endCoordinates: { screenX: 0, screenY: isOpen ? 300 : 568, width: 320, height: 268 },
    });
  });

/** The gaps under an element, from its own place out to the edge of the page. */
function gapsUnder(testID: string): number[] {
  const gaps: number[] = [];
  for (let around = screen.getByTestId(testID).parent; around !== null; around = around.parent) {
    const { paddingBottom, paddingVertical } = StyleSheet.flatten(around.props['style'] ?? {});
    gaps.push(paddingBottom ?? paddingVertical ?? 0);
  }
  return gaps.filter((gap) => gap > 0);
}

describe('Next', () => {
  // Where the line of the phone for its gestures is: see SMALL_PHONE.
  const EDGE = { paddingBottom: 16 };
  const page = (tabs?: ReactNode) => (
    <Screen
      action={<MainButton words="common.next" onPress={jest.fn()} testID="next" />}
      tabs={tabs}
      testID="screen"
    >
      <AppText words="gallery.short" />
    </Screen>
  );

  it('stands above the line of the phone at its edge', async () => {
    await renderIn({}, page());
    expect(screen.getByTestId('screen').children.at(-1)).toHaveStyle(EDGE);
    await renderIn({}, page(<AppText words="gallery.short" testID="tabs" />));
    expect(screen.getByTestId('tabs').parent).toHaveStyle(EDGE);
    expect(screen.getByTestId('screen').children.at(-1)).toBe(screen.getByTestId('tabs').parent);
  });

  it('stands right above the open keyboard, which covers that line', async () => {
    await renderIn({}, page());
    // Nothing is laid out in a test, so what makes way for the keyboard is told where it stands.
    let around = screen.getByTestId('next').parent;
    while (around?.parent !== screen.getByTestId('screen')) around = around?.parent ?? null;
    const layout = { x: 0, y: 80, width: 320, height: 472 };
    await fireEvent(around!, 'layout', { nativeEvent: { layout }, persist: () => undefined });
    await act(() => {
      DeviceEventEmitter.emit('keyboardWillShow', {
        endCoordinates: { screenX: 0, screenY: 300, width: 320, height: 268 },
      });
    });
    expect(gapsUnder('next')).toEqual([space.md, 80 + 472 - 300]);
  });
});

describe('the strip that says there is no network', () => {
  const page = (offline: boolean, scrolls = true) => (
    <Screen strip={offline ? <OfflineStrip /> : undefined} scrolls={scrolls}>
      <AppText words="gallery.short" testID="content" />
    </Screen>
  );
  const moveTo = (y: number) =>
    fireEvent.scroll(scrollerOf('content')!, { nativeEvent: { contentOffset: { x: 0, y } } });
  /** How far below its place at the top of the page the strip is drawn. */
  const expectAt = (y: number) =>
    expect(screen.getByTestId('state-offline').parent).toHaveStyle({
      transform: [{ translateY: y }],
    });

  it('scrolls away with the page, which it would fill on a small phone', async () => {
    await renderIn({}, page(true));
    expect(scrollerOf('state-offline')).not.toBeNull();
    expectAt(0);
  });

  it('stands above a page that scrolls by itself', async () => {
    await renderIn({}, page(true, false));
    expect(scrollerOf('state-offline')).toBeNull();
  });

  it('comes where the page stands, and goes to its place when the page moves', async () => {
    const said = jest.mocked(AccessibilityInfo.announceForAccessibilityWithOptions);
    said.mockClear();
    const { rerender } = await renderIn({}, page(false));
    await moveTo(700);
    await rerender(page(true));
    expectAt(700);
    // The phone may say again where the page stands.
    await moveTo(700);
    expectAt(700);
    await moveTo(690);
    expectAt(0);
    expect(said).toHaveBeenCalledTimes(1);

    await rerender(page(false));
    await rerender(page(true));
    expectAt(690);
  });

  describe('when the network is back', () => {
    const scrollTo = ScrollView.prototype.scrollTo as jest.Mock;
    beforeEach(() => scrollTo.mockClear());
    const isLaidOut = () =>
      fireEvent(screen.getByTestId('state-offline').parent!, 'layout', {
        nativeEvent: { layout: { height: 64 } },
      });

    it('goes from above what is read, which stays where it is', async () => {
      const { rerender } = await renderIn({}, page(true));
      await isLaidOut();
      await moveTo(700);
      await rerender(page(false));
      expect(scrollTo.mock.calls).toEqual([[{ y: 636, animated: false }]]);
    });

    it('leaves the page as it was before, when it has not moved since', async () => {
      const { rerender } = await renderIn({}, page(false));
      await moveTo(700);
      await rerender(page(true));
      await isLaidOut();
      await rerender(page(false));
      expect(scrollTo).not.toHaveBeenCalled();
    });
  });
});

describe('a question that the page moves to', () => {
  const measureLayout = View.prototype.measureLayout as jest.Mock;
  const scrollTo = ScrollView.prototype.scrollTo as jest.Mock;
  const [FIELD, QUESTION] = [700, 80];
  const page = (look: object | null) => (
    <Screen>
      <InSight look={look}>
        <AppText words="gallery.short" />
      </InSight>
    </Screen>
  );
  let waiting: (() => void)[] = [];
  let told: number[] = [];
  let stands = FIELD;

  /**
   * One frame of an Android phone. It carries out what the app told it since the last one, lets
   * the app go on, and draws. Next has added a line to each question that lacks its answer, so
   * the field that has the keyboard goes down with its page: in the frame that draws this,
   * Android scrolls back to that field (its TextView does when it is measured again).
   */
  function frame(drawsTheLines: boolean) {
    stands = told.splice(0).at(-1) ?? stands;
    waiting.splice(0).forEach((act) => act());
    if (drawsTheLines) stands = FIELD;
  }
  beforeEach(() => {
    [waiting, told, stands] = [[], [], FIELD];
    jest
      .spyOn(global, 'requestAnimationFrame')
      .mockImplementation((act) => waiting.push(() => act(0)));
    measureLayout.mockReset();
    measureLayout.mockImplementation((_page, tell: (x: number, y: number) => void) =>
      tell(0, QUESTION),
    );
    scrollTo.mockReset();
    scrollTo.mockImplementation(({ y }: { y: number }) => told.push(y));
  });
  afterEach(() => {
    jest.mocked(global.requestAnimationFrame).mockRestore();
    measureLayout.mockReset();
    scrollTo.mockReset();
  });

  // What the app draws reaches the phone a moment later, so perhaps not in the first frame.
  it.each([1, 2])('stays in sight when frame %i draws what is missing', async (drawn) => {
    const { rerender } = await renderIn({}, page(null));
    await rerender(page({}));
    for (const now of [1, 2, 3, 4]) frame(now === drawn);
    expect(stands).toBe(QUESTION - space.lg);
    expect(scrollTo).toHaveBeenCalledTimes(1);
  });

  it('is left alone when its page has gone meanwhile', async () => {
    const { unmount } = await renderIn({}, page({}));
    await unmount();
    [1, 2, 3].forEach(() => frame(false));
    expect(measureLayout).not.toHaveBeenCalled();
  });
});

describe('a question with something wrong, while the keyboard is open', () => {
  const measureLayout = View.prototype.measureLayout as jest.Mock;
  const measure = ScrollView.prototype.measure as jest.Mock;
  const scrollTo = ScrollView.prototype.scrollTo as jest.Mock;
  const dismiss = jest.spyOn(Keyboard, 'dismiss');
  // Under the words of the question, 50 high, stands the line with what is wrong, and then the field.
  const [WORDS, LINE] = [500 - space.lg, 558 - space.sm];
  let high = 48;
  /** How much of the page is in sight above the keyboard, and without it. */
  let inSight = 84;
  let now = 0;
  const page = (look: object | null) => (
    <Screen>
      <InSight look={look}>
        <TextField
          label="gallery.short"
          error="check.hard.mandatory_missing"
          value=""
          onChange={jest.fn()}
          testID="field"
        />
      </InSight>
    </Screen>
  );
  const goesTo = () => scrollTo.mock.calls.map(([{ y }]: [{ y: number }]) => y);

  beforeEach(async () => {
    [high, inSight, now] = [48, 84, 0];
    jest.spyOn(performance, 'now').mockImplementation(() => now);
    // Nothing is laid out in a test. Of the two, only the line has a style.
    measureLayout.mockImplementation(function (
      this: { readonly props: ViewProps },
      _page,
      tell: (x: number, y: number, width: number, height: number) => void,
    ) {
      const isLine = this.props.style !== undefined;
      tell(0, isLine ? 558 : 500, 288, isLine ? high : high + 119);
    });
    measure.mockImplementation((tell: (...of: number[]) => void) => tell(0, 80, 320, inSight));
    scrollTo.mockClear();
    dismiss.mockClear();
    await keyboard(true);
  });
  afterEach(async () => {
    await keyboard(false);
    jest.mocked(performance.now).mockRestore();
    measureLayout.mockReset();
    measure.mockReset();
  });

  it('closes a keyboard that writes into another one, which leaves it no room', async () => {
    await renderIn({}, page({}));
    await pageMoved();
    expect(dismiss).toHaveBeenCalledTimes(1);
    expect(goesTo()).toEqual([WORDS]);
    // The page is seen to again when it has all its height.
    inSight = 340;
    await keyboard(false);
    await pageMoved();
    expect(goesTo()).toEqual([WORDS, WORDS]);
    expect(dismiss).toHaveBeenCalledTimes(1);
  });

  it('has the line whole in sight then, also where large words fill the page', async () => {
    high = 300;
    await renderIn({}, page({}));
    await pageMoved();
    inSight = 340;
    await keyboard(false);
    await pageMoved();
    expect(goesTo()).toEqual([WORDS, 558 + 300 + space.sm - 340]);
  });

  it('leaves it open where the member is typing, with the line above the field', async () => {
    const { rerender } = await renderIn({}, page(null));
    await fireEvent(screen.getByTestId('field'), 'focus');
    await rerender(page({}));
    await pageMoved();
    expect(goesTo()).toEqual([LINE]);
    expect(dismiss).not.toHaveBeenCalled();
  });

  it('closes it there too where the line has no room above it', async () => {
    inSight = 60;
    const { rerender } = await renderIn({}, page(null));
    await fireEvent(screen.getByTestId('field'), 'focus');
    await rerender(page({}));
    await pageMoved();
    expect(dismiss).toHaveBeenCalledTimes(1);
    inSight = 340;
    await keyboard(false);
    await pageMoved();
    expect(goesTo()).toEqual([WORDS, WORDS]);
  });

  it('is left alone when the member closes a keyboard later', async () => {
    await renderIn({}, page({}));
    await pageMoved();
    now = 1000;
    await keyboard(false);
    await pageMoved();
    expect(goesTo()).toEqual([WORDS]);
  });

  it('and when the page has moved to another one meanwhile', async () => {
    const { rerender } = await renderIn({}, page({}));
    await pageMoved();
    await rerender(page({}));
    await pageMoved();
    inSight = 340;
    await keyboard(false);
    await pageMoved();
    expect(goesTo()).toEqual([WORDS, WORDS, WORDS]);
  });
});

it('moves to a question with the gap above it that a page has at its top', async () => {
  // Nothing is laid out in a test, so the question is told where it stands on the page.
  const measureLayout = View.prototype.measureLayout as jest.Mock;
  measureLayout.mockClear();
  measureLayout.mockImplementationOnce((_page, tell: (x: number, y: number) => void) =>
    tell(0, 500),
  );
  await renderIn(
    {},
    <Screen strip={<OfflineStrip />}>
      <InSight look={{}}>
        <AppText words="gallery.short" />
      </InSight>
    </Screen>,
  );
  await pageMoved();
  expect(ScrollView.prototype.scrollTo).toHaveBeenLastCalledWith({
    y: 500 - space.lg,
    animated: false,
  });
  // What it was measured against is drawn again alone, to see that the strip is a part of it:
  // without the strip the question would stand too low.
  const [page] = measureLayout.mock.calls[0] as [{ props: { children: ReactNode } }];
  await renderIn({}, <>{page.props.children}</>);
  expect(screen.getByTestId('state-offline')).toBeOnTheScreen();
  await pageMoved();
});

describe('a long list under the pieces of a page', () => {
  const HEIGHT = 600;
  const rowsOf = (count: number, onNearEnd?: () => void): Rows => ({
    keys: Array.from({ length: count }, (_, at) => `key-${at}`),
    lowest: 56,
    draw: (at) => <AppText words={{ text: `row ${at}` }} testID={`row-${at}`} />,
    onNearEnd,
  });
  const page = (rows: Rows, offline = false) => (
    <Screen strip={offline ? <OfflineStrip /> : undefined} rows={rows}>
      <AppText words="gallery.short" testID="content" />
    </Screen>
  );
  const drawn = () => screen.getAllByTestId(/^row-/).map(({ props }) => String(props['testID']));
  /** The phone lays the list out: every row is 100 high. */
  async function layOut(count: number) {
    const scroller = scrollerOf('content')!;
    await fireEvent(scroller, 'layout', {
      nativeEvent: { layout: { height: HEIGHT, width: 320 } },
    });
    await fireEvent(scroller, 'contentSizeChange', 320, count * 100);
  }
  const moveTo = (y: number, count: number) =>
    fireEvent.scroll(scrollerOf('content')!, {
      nativeEvent: {
        contentOffset: { x: 0, y },
        contentSize: { height: count * 100, width: 320 },
        layoutMeasurement: { height: HEIGHT, width: 320 },
      },
    });

  it('scrolls with them, and the strip too', async () => {
    await renderIn({}, page(rowsOf(3), true));
    expect(drawn()).toEqual(['row-0', 'row-1', 'row-2']);
    const scroller = scrollerOf('content');
    expect(scroller).not.toBeNull();
    expect(scrollerOf('state-offline')).toBe(scroller);
    expect(scrollerOf('row-0')).toBe(scroller);
  });

  describe('has never more than thirty rows, and all that are in sight', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    // Of the small phone, of a phone and of a tablet, with rows as low as they are said to be, and
    // with a little and a lot above the first of them.
    it.each([
      [110, 56, 90],
      [340, 56, 90],
      [1100, 56, 300],
      [340, 120, 300],
      [680, 120, 300],
      [1100, 120, 300],
    ])('in %i points, each %i high, under %i of others', async (height, rowHeight, above) => {
      await renderIn({}, page({ ...rowsOf(2000), lowest: rowHeight }));
      const list = playList({
        ...{ testID: 'rows', row: 'row-', count: 2000, height, rowHeight },
        above: { testID: 'above-rows', height: above },
      });
      await list.begin();
      expect(list.mounted()).toEqual(expect.arrayContaining(list.inSight(0)));
      // By a finger, in one long throw, back again, and to the end.
      for (const y of [30, 400, 800, 48_000, 47_600, 100, list.end]) {
        await list.moveTo(y);
        expect(list.mounted()).toEqual(expect.arrayContaining(list.inSight(y)));
      }
      expect(list.most.rows).toBeGreaterThanOrEqual(8);
      expect(list.most.rows).toBeLessThanOrEqual(MOST_MOUNTED);
    });
  });

  it('says when the member comes near its end, and not before', async () => {
    const onNearEnd = jest.fn();
    await renderIn({}, page(rowsOf(10, onNearEnd)));
    await layOut(40);
    await moveTo(0, 40);
    expect(onNearEnd).not.toHaveBeenCalled();
    await moveTo(3000, 40);
    expect(onNearEnd).toHaveBeenCalled();
  });

  it('gives the strip its place as any page does', async () => {
    const scrollTo = ScrollView.prototype.scrollTo as jest.Mock;
    const { rerender } = await renderIn({}, page(rowsOf(50)));
    await layOut(50);
    await moveTo(700, 50);
    await rerender(page(rowsOf(50), true));
    const strip = () => screen.getByTestId('state-offline').parent;
    expect(strip()).toHaveStyle({ transform: [{ translateY: 700 }] });
    await fireEvent(strip()!, 'layout', { nativeEvent: { layout: { height: 64 } } });
    await moveTo(690, 50);
    expect(strip()).toHaveStyle({ transform: [{ translateY: 0 }] });
    scrollTo.mockClear();
    await rerender(page(rowsOf(50)));
    expect(scrollTo).toHaveBeenLastCalledWith(expect.objectContaining({ y: 626 }));
  });
});
