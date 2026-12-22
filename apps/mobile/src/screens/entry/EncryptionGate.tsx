import { MainButton } from '@/design-system/components/actions/buttons';
import { Banner } from '@/design-system/components/feedback/Banner';
import { AppMark } from '@/design-system/components/structure/AppMark';
import { TopBar } from '@/design-system/components/structure/TopBar';
import { ErrorState, type ErrorStateProps } from '@/design-system/states/ErrorState';
import { LoadingState } from '@/design-system/states/LoadingState';
import { ScreenStates } from '@/design-system/states/ScreenStates';
import { localStore, useLocalStore, type LocalStoreState } from '@/services/local-store';

type Trouble = Exclude<LocalStoreState['protection'], 'checking' | 'set_aside' | 'open'>;

/** What is wrong, and what was kept safe. */
const TROUBLES: Readonly<Record<Trouble, Pick<ErrorStateProps, 'what' | 'keptSafe'>>> = {
  no_cipher: { what: 'gate.encryption.what', keptSafe: 'gate.encryption.kept_safe' },
  no_answer: { what: 'gate.keyStore.what', keptSafe: 'gate.keyStore.what_to_do' },
  // S18 moves this one to its Update screen.
  newer: { what: 'gate.newerData.what', keptSafe: 'gate.newerData.what_to_do' },
};

/**
 * The first gate: nothing is collected where it cannot be protected. It stands in place of every
 * other screen, so that no link leads past it, and it works with no network.
 */
export function EncryptionGateScreen() {
  const { protection, isBusy } = useLocalStore();
  return (
    <EncryptionGateView
      protection={protection}
      isBusy={isBusy}
      onRetry={() => void localStore.check()}
      onCarryOn={() => void localStore.carryOn()}
    />
  );
}

export interface EncryptionGateViewProps extends LocalStoreState {
  readonly onRetry: () => void;
  readonly onCarryOn: () => void;
}

export function EncryptionGateView({
  protection,
  isBusy,
  onRetry,
  onCarryOn,
}: EncryptionGateViewProps) {
  function content() {
    if (protection === 'checking') {
      return (
        <>
          <AppMark />
          <LoadingState rows={0} />
        </>
      );
    }
    if (protection === 'open') return null;
    if (protection === 'set_aside') {
      return (
        <Banner
          kind="information"
          words="gate.setAside.what"
          detail="gate.setAside.kept_safe"
          testID="gate-set-aside"
        />
      );
    }
    return <ErrorState {...TROUBLES[protection]} busy={isBusy} onRetry={onRetry} />;
  }
  return (
    <ScreenStates
      state="ready"
      offline={false}
      // The mark would push the words off a small screen with large text.
      top={protection === 'checking' ? undefined : <TopBar title="app.name" />}
      action={
        protection === 'set_aside' ? (
          <MainButton words="common.continue" onPress={onCarryOn} testID="carry-on" />
        ) : undefined
      }
      testID="encryption-gate"
    >
      {content()}
    </ScreenStates>
  );
}
