import { AppText } from '@/design-system/base/AppText';
import { TextButton } from '@/design-system/components/actions/buttons';
import { PinPad } from '@/design-system/components/entry/PinPad';
import { Banner } from '@/design-system/components/feedback/Banner';
import type { Words } from '@/i18n';
import { waitWords } from '@/services/problem';

export interface PinEntryProps {
  readonly label: Words;
  readonly length: number;
  readonly typed: string;
  readonly problem: Words | undefined;
  /** So long the next try has to wait. */
  readonly secondsLeft: number;
  readonly onType: (typed: string) => void;
  readonly onForgot: () => void;
}

/** Where the PIN of the app is asked for: its pad, or the wait after wrong tries. */
export function PinEntry(props: PinEntryProps) {
  const { label, length, typed, problem, secondsLeft, onType, onForgot } = props;
  return (
    <>
      {secondsLeft > 0 ? (
        <Banner
          kind="waiting"
          words="pin.wrong_often"
          detail={{ key: 'pin.wait', values: { wait: waitWords(secondsLeft) } }}
          testID="pin-wait"
        />
      ) : (
        <PinPad label={label} length={length} value={typed} onChange={onType} error={problem} />
      )}
      <TextButton words="pin.forgot" onPress={onForgot} testID="forgot-pin" />
    </>
  );
}

/** After the last wrong try. What is kept is said too: whoever is locked out fears for it. */
export function CodeNeeded() {
  return (
    <>
      <Banner kind="error" words="pin.too_many" detail="pin.code_needed" testID="pin-code-needed" />
      <AppText words="pin.nothing_lost" />
    </>
  );
}
