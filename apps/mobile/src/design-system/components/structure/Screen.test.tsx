import { fireEvent, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { AccessibilityInfo, ScrollView, View } from 'react-native';

import { renderIn } from '@/dev/render';

import { AppText } from '../../base/AppText';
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
