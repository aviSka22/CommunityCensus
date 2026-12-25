import { StyleSheet, View } from 'react-native';

import type { Words } from '@/i18n';

import { AppPressable } from '../../base/AppPressable';
import { AppText } from '../../base/AppText';
import { Icon } from '../../base/Icon';
import { useAppearance } from '../../theme/appearance';
import { shape, size, space } from '../../tokens';

const ROWS = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
] as const;

export interface PinPadProps {
  readonly label: Words;
  readonly length: number;
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly error?: Words;
}

/** The app's own keys, so that no keyboard learns the PIN. It shows how many, never which. */
export function PinPad({ label, length, value, onChange, error }: PinPadProps) {
  const { color } = useAppearance();
  const entered: Words = {
    key: 'pin.entered',
    values: { entered: String(value.length), length: String(length) },
  };

  function key(digit: string) {
    return (
      <AppPressable
        key={digit}
        name={{ text: digit }}
        role="keyboardkey"
        onPress={() => {
          if (value.length < length) onChange(value + digit);
        }}
        testID={`pin-${digit}`}
        style={[styles.key, { borderColor: color.border }]}
      >
        <AppText words={{ text: digit }} role="title" align="center" />
      </AppPressable>
    );
  }

  return (
    <View style={styles.pad}>
      {/* It changes while the pad stays: whoever hears the page learns that something else is asked. */}
      <AppText words={label} role="heading" align="center" live="polite" />
      <View style={styles.dots}>
        {Array.from({ length }, (_, at) => (
          <Icon key={at} name={at < value.length ? 'radioOn' : 'radioOff'} tone="brand" />
        ))}
      </View>
      <AppText words={entered} tone="textSecondary" align="center" live="polite" />
      {error === undefined ? null : (
        <View style={styles.error}>
          <Icon name="error" tone="error" />
          <AppText words={error} tone="error" live="assertive" />
        </View>
      )}
      {ROWS.map((row) => (
        <View key={row[0]} style={styles.row}>
          {row.map(key)}
        </View>
      ))}
      <View style={styles.row}>
        <View style={styles.gap} />
        {key('0')}
        <AppPressable
          name="pin.erase"
          role="keyboardkey"
          onPress={() => onChange(value.slice(0, -1))}
          testID="pin-erase"
          style={[styles.key, { borderColor: color.border }]}
        >
          <View style={styles.erase}>
            <Icon name="erase" />
            <AppText words="pin.erase_short" align="center" inBar />
          </View>
        </AppPressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  pad: { gap: space.sm },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: space.sm },
  error: { flexDirection: 'row', justifyContent: 'center', gap: space.sm },
  row: { flexDirection: 'row', gap: size.touchGap },
  key: {
    flex: 1,
    minHeight: size.choiceRow,
    borderWidth: shape.border,
    borderRadius: shape.radius,
  },
  /** It has the least width of a key, or it would be narrower than the keys beside it. */
  gap: { flex: 1, minWidth: size.touchMin },
  erase: { alignItems: 'center' },
});
