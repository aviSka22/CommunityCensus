import { createContext, useContext, useEffect, useId, useRef } from 'react';
import {
  AccessibilityInfo,
  Platform,
  StyleSheet,
  Text,
  type TextInstance,
  type TextLayoutEvent,
} from 'react-native';

import { translate, useLanguage, type Language, type Words } from '@/i18n';

import { useAppearance } from '../theme/appearance';
import { fontFamily, lineHeight, type, type TextRole, type TextTone } from '../tokens';

import { withLineEnds } from './line-ends';
import { MeasureContext } from './measure';

export interface AppTextProps {
  readonly words: Words;
  /**
   * Shown and read in this language, whatever the member chose. The consent notice needs it, and the
   * sample in Settings.
   */
  readonly language?: Language;
  readonly role?: TextRole;
  /** `background` is for the words on a filled control. */
  readonly tone?: TextTone | 'background';
  readonly align?: 'start' | 'center';
  /** In the tab bar and the top bar the text grows less. */
  readonly inBar?: boolean;
  /** Read as a heading by a screen reader. */
  readonly header?: boolean;
  /** Read aloud by itself when it appears or changes. */
  readonly live?: 'polite' | 'assertive';
  readonly testID?: string;
}

/** Every text inside it stands in a bar, also one of a component that does not know of it. */
export const BarContext = createContext(false);

/**
 * The only way to draw text. It wraps and is never cut. Its size is worked out here and not by
 * the phone, so that the cap holds for the phone's scale and the member's choice together.
 */
export function AppText({
  words,
  language: fixed,
  role = 'body',
  tone = 'text',
  align = 'start',
  inBar = false,
  header = false,
  live,
  testID,
}: AppTextProps) {
  const { color, textScale } = useAppearance();
  const chosen = useLanguage();
  const language = fixed ?? chosen;
  const shown = translate(language, words);
  const drawn = withLineEnds(shown);
  const element = useRef<TextInstance>(null);
  const id = useId();
  const measure = useContext(MeasureContext);
  useEffect(() => () => measure?.gone(id), [measure, id]);
  useEffect(() => {
    // React Native has live regions on Android only, so an iPhone is told what to read. One after
    // the other: of several problems on a page, none cuts off the one before it.
    if (live === undefined || Platform.OS !== 'ios') return;
    AccessibilityInfo.announceForAccessibilityWithOptions(shown, { queue: true });
  }, [live, shown]);

  const isInBar = useContext(BarContext) || inBar;
  const { size, weight } = type[role];
  const drawnSize = size * (isInBar ? textScale.bar : textScale.page);
  return (
    <Text
      ref={element}
      allowFontScaling={false}
      accessibilityRole={header ? 'header' : undefined}
      // What is drawn can hold a space more, which nobody should hear as a pause.
      accessibilityLabel={drawn === shown ? undefined : shown}
      // Of a text that is not the app's own the language is known only where it is given.
      accessibilityLanguage={typeof words === 'object' && 'text' in words ? fixed : language}
      accessibilityLiveRegion={live}
      testID={testID}
      onTextLayout={
        measure === null
          ? undefined
          : (event: TextLayoutEvent) => {
              if (element.current !== null)
                measure.text(id, element.current, drawn, drawnSize, event);
            }
      }
      style={[
        styles.text,
        align === 'center' && styles.center,
        {
          color: color[tone],
          fontFamily: fontFamily[weight],
          fontSize: drawnSize,
          lineHeight: drawnSize * lineHeight,
        },
      ]}
    >
      {drawn}
    </Text>
  );
}

const styles = StyleSheet.create({
  text: { flexShrink: 1 },
  center: { textAlign: 'center' },
});
