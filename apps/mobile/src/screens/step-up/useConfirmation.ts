import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';

import { useSay, type Words } from '@/i18n';
import { appLock } from '@/services/app-lock';
import { useOffline } from '@/services/network-state';
import { problemOf } from '@/services/problem';
import { SignInFirst, type RiskyAction } from '@/services/step-up';

/** Where the member is led to first, before they can confirm anything on this phone. */
export type LeadsTo = 'sign_in' | 'set_pin';

/** How far the last step of a risky action is. */
export type ConfirmStep =
  /** Nothing was pressed yet, or the member closed the question of the phone. */
  | { readonly kind: 'none' }
  /** The phone puts its question, or the server is asked. */
  | { readonly kind: 'busy' }
  /** The PIN of the app is asked for. */
  | { readonly kind: 'pin' }
  /** It was not done, or nobody knows. Without a `leadsTo` the same can be tried again. */
  | { readonly kind: 'said'; readonly words: Words; readonly leadsTo?: LeadsTo };

function saidOf(error: unknown): ConfirmStep {
  if (error instanceof SignInFirst) {
    return { kind: 'said', words: 'step_up.sign_in_first', leadsTo: 'sign_in' };
  }
  const { code, words } = problemOf(error);
  if (code === 'no_answer') return { kind: 'said', words: 'step_up.no_answer' };
  const isSignedOut = code === 'sign_in_required' || code === 'session_expired';
  return { kind: 'said', words, ...(isSignedOut && { leadsTo: 'sign_in' }) };
}

export interface Confirming {
  readonly step: ConfirmStep;
  /** The button of the action was pressed: `stepUp.action(...)`, and what takes its answer. */
  confirm<Given>(action: RiskyAction<Given>, onDone: (given: Given) => void): void;
  /** The very same action once more, after a trouble. */
  again(): void;
  /** The PIN was right. */
  onRight(): void;
  /** The sheet is closed. What the server was asked goes on, and nobody hears of it. */
  leave(): void;
  /** Leads there. The page closes its sheet first, which would stand above the other page. */
  lead(to: LeadsTo): void;
}

/**
 * The last step of a risky action: the member unlocks the phone, or enters the PIN of the app, and
 * only then the request goes (security.md, section 3). `proofPart` draws it in the sheet.
 */
export function useConfirmation(): Confirming {
  const router = useRouter();
  const say = useSay();
  const isOffline = useOffline();
  const [step, setStep] = useState<ConfirmStep>({ kind: 'none' });
  /** Counts what was begun. Whatever is not the newest any more shows nothing, and sends nothing. */
  const newest = useRef(0);
  const goOn = useRef<() => void>(undefined);
  /** Hands what was confirmed last to the newest `confirm`, which knows whether there is a network. */
  const last = useRef<(once: Confirming['confirm']) => void>(undefined);
  useEffect(() => () => void (newest.current += 1), []);

  function confirm<Given>(action: RiskyAction<Given>, onDone: (given: Given) => void): void {
    const mine = (newest.current += 1);
    const isNewest = () => newest.current === mine;
    const show = (work: Promise<ConfirmStep>) => {
      setStep({ kind: 'busy' });
      void work.catch(saidOf).then((next) => {
        if (isNewest()) setStep(next);
      });
    };

    async function send(): Promise<ConfirmStep> {
      if (isNewest()) {
        const given = await action.send();
        if (isNewest()) onDone(given);
      }
      return { kind: 'none' };
    }
    async function start(): Promise<ConfirmStep> {
      if (!(await action.needsUnlock())) return send();
      const { by } = await appLock.look();
      if (by === 'new_pin') {
        return { kind: 'said', words: 'step_up.set_pin_first', leadsTo: 'set_pin' };
      }
      if (by !== 'phone') {
        // Also after the last wrong try: the place of the pad says what helps then.
        goOn.current = () => show(send());
        return { kind: 'pin' };
      }
      const question = { words: say('step_up.title'), cancel: say('common.cancel') };
      const answer = await appLock.askPhone(question);
      if (answer === 'left') return { kind: 'none' };
      if (answer === 'failed') return { kind: 'said', words: 'lock.not_unlocked' };
      return send();
    }
    last.current = (once) => once(action, onDone);
    if (isOffline) setStep({ kind: 'said', words: 'step_up.no_network' });
    else show(start());
  }

  function leave(): void {
    newest.current += 1;
    setStep({ kind: 'none' });
  }
  return {
    step,
    confirm,
    again: () => last.current?.(confirm),
    onRight: () => goOn.current?.(),
    leave,
    lead(to) {
      leave();
      router.navigate(to === 'sign_in' ? '/mobile' : '/settings/pin');
    },
  };
}
