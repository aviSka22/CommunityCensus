import { createContext, useContext, useEffect, useRef, type ReactNode } from 'react';
import { View, type ViewInstance } from 'react-native';

/** What a screen does for a piece of its content. */
export interface Sight {
  bring(piece: ViewInstance): void;
}
export const SightContext = createContext<Sight | null>(null);

export interface InSightProps {
  /** Each new object brings the piece to the top of the page. Null leaves the page where it is. */
  readonly look: object | null;
  readonly children: ReactNode;
}

/** A question that the page moves to: the next one without an answer, or one with a problem. */
export function InSight({ look, children }: InSightProps) {
  const sight = useContext(SightContext);
  const piece = useRef<ViewInstance>(null);
  useEffect(() => {
    if (look !== null && piece.current !== null) sight?.bring(piece.current);
  }, [look, sight]);
  return <View ref={piece}>{children}</View>;
}
