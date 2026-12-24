import { createContext, useContext, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { View, type ViewInstance } from 'react-native';

import { MarksContext, type Marks } from '../../base/Question';

/** A piece of a page, with what the page has to know of it to show it. */
export interface Piece {
  readonly whole: ViewInstance;
  /** The line in it that says what is wrong, if there is one. */
  readonly wrong: ViewInstance | null;
  /** The keyboard writes into it now. */
  readonly isTypedInto: boolean;
}

/** What a screen does for a piece of its content. */
export interface Sight {
  bring(piece: Piece): void;
}
export const SightContext = createContext<Sight | null>(null);

export interface InSightProps {
  /** Each new object brings the piece into sight. Null leaves the page where it is. */
  readonly look: object | null;
  readonly children: ReactNode;
}

/** A question that the page moves to: the next one without an answer, or one with a problem. */
export function InSight({ look, children }: InSightProps) {
  const sight = useContext(SightContext);
  const whole = useRef<ViewInstance>(null);
  const wrong = useRef<ViewInstance>(null);
  const isTypedInto = useRef(false);
  const marks = useMemo<Marks>(
    () => ({
      wrong,
      onTyping(isTyping) {
        isTypedInto.current = isTyping;
      },
    }),
    [],
  );
  useEffect(() => {
    if (look === null || whole.current === null) return;
    sight?.bring({
      whole: whole.current,
      wrong: wrong.current,
      isTypedInto: isTypedInto.current,
    });
  }, [look, sight]);
  return (
    <MarksContext value={marks}>
      <View ref={whole}>{children}</View>
    </MarksContext>
  );
}
