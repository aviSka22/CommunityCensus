import { createContext } from 'react';
import type { PressableInstance, TextInstance, TextLayoutEvent, ViewInstance } from 'react-native';

/**
 * What the layout probe of a test build listens to. In a release it is always null: the probe
 * itself is reached only from the test routes, which a production build does not hold.
 */
export interface Measure {
  text(
    id: string,
    element: TextInstance,
    shown: string,
    fontSize: number,
    event: TextLayoutEvent,
  ): void;
  pressable(id: string, element: PressableInstance, name: string): void;
  column(id: string, element: ViewInstance): void;
  gone(id: string): void;
}

export const MeasureContext = createContext<Measure | null>(null);
