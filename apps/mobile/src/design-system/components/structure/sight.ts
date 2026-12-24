import { useEffect, useMemo, useRef } from 'react';
import {
  Keyboard,
  type EventSubscription,
  type ScrollViewInstance,
  type ViewInstance,
} from 'react-native';

import { space } from '../../tokens';

import type { Sight } from './InSight';

/** From where to where a thing stands on the page, counted from the top of the page. */
export interface Span {
  readonly top: number;
  readonly bottom: number;
}

/** The words of a question come first, with the gap above them that is at the top of the page. */
const wordsOf = ({ top }: Span) => top - space.lg;

/**
 * Where the page goes to show a question with what is wrong with it, when so much of its height is
 * in sight. The line that says what is wrong always stands whole there, and above it as many of
 * the words as there is room for.
 *
 * Above an open keyboard a small phone has room for two or three lines. So where the member is
 * typing, that line comes before the words, and the field under it. Null says that not even the
 * line has room, as with the largest text. `tools/phone/keyboard-flow` works that out once more
 * from what a phone shows.
 */
export function placeFor(question: Span, wrong: Span, height: number, isTypedInto: boolean) {
  const words = wordsOf(question);
  const { bottom } = isTypedInto ? question : wrong;
  if (bottom + space.sm <= words + height) return words;
  const line = wrong.top - space.sm;
  const isWhole = wrong.bottom + space.sm <= line + height;
  if (isTypedInto) return isWhole ? line : null;
  return isWhole ? wrong.bottom + space.sm - height : line;
}

/**
 * Once the phone has drawn what is drawn here now. That may be a frame later than here, so it is
 * certain only in the second.
 */
function onceDrawn(act: () => void) {
  requestAnimationFrame(() => requestAnimationFrame(act));
}

/** A keyboard that goes later than this was not closed here. */
const CLOSES_WITHIN_MS = 1000;

/** Brings the pieces of a page into sight: `scroll` shows a part of it, and `page` is all of it. */
export function useSight() {
  const scroll = useRef<ScrollViewInstance>(null);
  const page = useRef<ViewInstance>(null);
  const closing = useRef<EventSubscription>(null);
  useEffect(() => () => closing.current?.remove(), []);

  const sight = useMemo<Sight>(
    () => ({
      bring({ whole, wrong, isTypedInto }) {
        const goTo = (y: number) => scroll.current?.scrollTo({ y, animated: false });
        const measure = (piece: ViewInstance, tell: (span: Span) => void) => {
          if (page.current === null) return;
          piece.measureLayout(page.current, (_x, top, _width, height) =>
            tell({ top, bottom: top + height }),
          );
        };

        const show = () =>
          measure(whole, (question) => {
            const isOpen = Keyboard.isVisible();
            // The keyboard writes into another question, and this one needs the room.
            if (isOpen && !isTypedInto) closeFor(question);
            else if (wrong === null) goTo(wordsOf(question));
            else
              measure(wrong, (line) => {
                scroll.current?.measure((_x, _y, _width, height) => {
                  const place = placeFor(question, line, height, isOpen);
                  if (place === null) closeFor(question);
                  else goTo(place);
                });
              });
          });

        function closeFor(question: Span) {
          const asked = performance.now();
          // The page has all its height again only once the keyboard has gone.
          if (wrong !== null) {
            closing.current = Keyboard.addListener('keyboardDidHide', () => {
              closing.current?.remove();
              if (performance.now() - asked < CLOSES_WITHIN_MS) onceDrawn(show);
            });
          }
          Keyboard.dismiss();
          goTo(wordsOf(question));
        }

        closing.current?.remove();
        // Android scrolls back to the field that has the keyboard when it draws a line that came
        // above that field, such as what is wrong with an earlier question. The page moves after
        // that, or the member would not see where Next leads.
        onceDrawn(show);
      },
    }),
    [],
  );
  return { scroll, page, sight };
}
