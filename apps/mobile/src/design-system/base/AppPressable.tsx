import { useContext, useEffect, useId, useRef, type ReactNode } from 'react';
import {
  Pressable,
  StyleSheet,
  type AccessibilityRole,
  type AccessibilityState,
  type GestureResponderEvent,
  type PressableInstance,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { useSay, type Words } from '@/i18n';

import { useAppearance } from '../theme/appearance';
import { size, type ColorJob } from '../tokens';

import { MeasureContext } from './measure';

export interface AppPressableProps {
  /** What a screen reader says. Never left out, also when the words are on the control. */
  readonly name: Words;
  readonly role?: AccessibilityRole;
  readonly state?: AccessibilityState;
  readonly onPress: (event: GestureResponderEvent) => void;
  readonly disabled?: boolean;
  readonly style?: StyleProp<ViewStyle>;
  /** The ground while a finger is on it. */
  readonly pressedGround?: ColorJob;
  readonly testID?: string;
  readonly children: ReactNode;
}

/** The only way to make something that can be pressed: at least 48 by 48, with a spoken name. */
export function AppPressable({
  name,
  role = 'button',
  state,
  onPress,
  disabled = false,
  style,
  pressedGround = 'surface',
  testID,
  children,
}: AppPressableProps) {
  const { color } = useAppearance();
  const spoken = useSay()(name);
  const element = useRef<PressableInstance>(null);
  const id = useId();
  const measure = useContext(MeasureContext);
  useEffect(() => () => measure?.gone(id), [measure, id]);

  return (
    <Pressable
      ref={element}
      accessibilityRole={role}
      accessibilityLabel={spoken}
      accessibilityState={{ ...state, disabled }}
      disabled={disabled}
      onPress={onPress}
      onLayout={
        measure === null
          ? undefined
          : () => {
              if (element.current !== null) measure.pressable(id, element.current, spoken);
            }
      }
      testID={testID}
      style={({ pressed }) => [
        styles.target,
        style,
        pressed && { backgroundColor: color[pressedGround] },
      ]}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  target: { minHeight: size.touchMin, minWidth: size.touchMin, justifyContent: 'center' },
});
