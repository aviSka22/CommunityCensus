import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { useSay, type TextKey, type Words } from '@/i18n';
import { appLock, type Standing } from '@/services/app-lock';

const SECOND = 1000;

export interface Looked {
  /** Null while the phone is looked at, and where it does not answer. */
  readonly standing: Standing | null;
  /** The phone's key store or its lock did not answer. It says nothing of a PIN. */
  readonly isSilent: boolean;
}

/**
 * How the three places open on this phone, looked at again each time that the page comes into
 * sight, that the app comes back and that something was unlocked. The phone can have got a screen
 * lock meanwhile, or lost it.
 */
export function useStanding() {
  const [looked, setLooked] = useState<Looked>({ standing: null, isSilent: false });
  /** The phone did not answer, or could not write a try down. It is looked at when they press. */
  const fail = useCallback(() => setLooked({ standing: null, isSilent: true }), []);
  const look = useCallback(async () => {
    try {
      const standing = await appLock.look();
      setLooked({ standing, isSilent: false });
    } catch {
      fail();
    }
  }, [fail]);
  useFocusEffect(useCallback(() => void look(), [look]));
  useEffect(() => appLock.subscribe(() => void look()), [look]);
  return { looked, look, fail };
}

/** What is left of the wait, in seconds. At its end the phone is asked, whose time decides. */
function useSecondsLeft(standing: Standing | null, look: () => Promise<void>): number {
  const wait = standing?.by === 'pin' ? standing.waitSeconds : 0;
  const [gone, setGone] = useState<{ of: Standing | null; seconds: number } | null>(null);
  useEffect(() => {
    if (wait === 0) return;
    const from = performance.now();
    const timer = setInterval(() => {
      const seconds = Math.floor((performance.now() - from) / SECOND);
      setGone({ of: standing, seconds });
      if (seconds < wait) return;
      clearInterval(timer);
      void look();
    }, SECOND);
    return () => clearInterval(timer);
  }, [standing, wait, look]);
  return Math.max(0, wait - (gone?.of === standing ? gone.seconds : 0));
}

export interface Unlocking extends Looked {
  readonly typed: string;
  readonly problem: Words | undefined;
  /** So long the next PIN has to wait. */
  readonly secondsLeft: number;
  readonly onType: (typed: string) => void;
  /** Puts the phone's own question. */
  readonly onAsk: () => void;
  readonly onLookAgain: () => void;
}

export interface UnlockParts {
  /** What the phone's own question says. */
  readonly prompt: TextKey;
  /** The member has unlocked. The three places are open. */
  readonly onRight?: () => void;
}

/** One unlock, by whichever way this phone has. The digits are held no longer than it takes. */
export function useUnlock({ prompt, onRight }: UnlockParts): Unlocking {
  const say = useSay();
  const { looked, look, fail } = useStanding();
  const { standing } = looked;
  const [typed, setTyped] = useState('');
  const [problem, setProblem] = useState<Words>();
  const isChecking = useRef(false);

  async function ask() {
    setProblem(undefined);
    const question = { words: say(prompt), cancel: say('common.cancel') };
    const answer = await appLock.askPhone(question).catch(() => 'failed' as const);
    if (answer === 'right') return onRight?.();
    if (answer === 'failed') setProblem('lock.not_unlocked');
    // The screen lock itself may be gone. Then the PIN of the app comes in its place.
    await look();
  }

  async function check(pin: string) {
    isChecking.current = true;
    const answer = await appLock.checkPin(pin).catch(() => null);
    isChecking.current = false;
    setTyped('');
    if (answer === null) return fail();
    if (answer === 'right') return onRight?.();
    if (answer === 'wrong') setProblem('pin.wrong');
    // A wait has begun, or only a code helps now.
    else await look();
  }

  return {
    ...looked,
    typed,
    problem,
    secondsLeft: useSecondsLeft(standing, look),
    onType(next) {
      if (isChecking.current) return;
      setProblem(undefined);
      setTyped(next);
      // The last digit is the end of it. No button has to be pressed.
      if (standing?.by === 'pin' && next.length === standing.length) void check(next);
    },
    onAsk: () => void ask(),
    onLookAgain: () => void look(),
  };
}
