import { useContext, useEffect, useId, useRef } from 'react';
import { StyleSheet, Text, type TextInstance, type TextLayoutEvent } from 'react-native';

import { useLanguage, useSay, type Words } from '@/i18n';

import { useAppearance } from '../theme/appearance';
import { fontFamily, lineHeight, type, type TextRole, type TextTone } from '../tokens';

import { MeasureContext } from './measure';

export interface AppTextProps {
  readonly words: Words;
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

/**
 * The only way to draw text. It wraps and is never cut. Its size is worked out here and not by
 * the phone, so that the cap holds for the phone's scale and the member's choice together.
 */
export function AppText({
  words,
  role = 'body',
  tone = 'text',
  align = 'start',
  inBar = false,
  header = false,
  live,
  testID,
}: AppTextProps) {
  const { color, textScale } = useAppearance();
  const language = useLanguage();
  const shown = useSay()(words);
  const element = useRef<TextInstance>(null);
  const id = useId();
  const measure = useContext(MeasureContext);
  useEffect(() => () => measure?.gone(id), [measure, id]);

  const { size, weight } = type[role];
  const drawnSize = size * (inBar ? textScale.bar : textScale.page);
  return (
    <Text
      ref={element}
      allowFontScaling={false}
      accessibilityRole={header ? 'header' : undefined}
      accessibilityLanguage={typeof words === 'object' && 'text' in words ? undefined : language}
      accessibilityLiveRegion={live}
      testID={testID}
      onTextLayout={
        measure === null
          ? undefined
          : (event: TextLayoutEvent) => {
              if (element.current !== null) measure.text(id, element.current, shown, event);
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
      {shown}
    </Text>
  );
}

const styles = StyleSheet.create({
  text: { flexShrink: 1 },
  center: { textAlign: 'center' },
});
