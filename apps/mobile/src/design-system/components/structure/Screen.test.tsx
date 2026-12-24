import { act, fireEvent, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { AccessibilityInfo, DeviceEventEmitter, ScrollView, StyleSheet, View } from 'react-native';

import { pageMoved, renderIn } from '@/dev/render';

import { AppText } from '../../base/AppText';
import { MainButton } from '../actions/buttons';
import { OfflineStrip } from '../../states/OfflineStrip';
import { space } from '../../tokens';

import { InSight } from './InSight';
import { Screen } from './Screen';

/** What scrolls an element, if anything does. */
function scrollerOf(testID: string) {
  let around = screen.getByTestId(testID).parent;
  while (around !== null && around.type !== 'RCTScrollView') around = around.parent;
  return around;
}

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
});
