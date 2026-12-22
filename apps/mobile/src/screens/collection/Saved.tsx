import { MainButton, SecondaryButton } from '@/design-system/components/actions/buttons';
import { TopBar } from '@/design-system/components/structure/TopBar';
import { ScreenStates } from '@/design-system/states/ScreenStates';
import { SuccessState } from '@/design-system/states/SuccessState';

export interface SavedViewProps {
  /** Given by the store, so it is there only when the household is. */
  readonly reference: string;
  readonly offline: boolean;
  readonly onNext: () => void;
  readonly onDone: () => void;
}

export function SavedView({ reference, offline, onNext, onDone }: SavedViewProps) {
  return (
    <ScreenStates
      state="ready"
      offline={offline}
      top={<TopBar title="home.add" onBack={onDone} />}
      action={
        <>
          <MainButton words="saved.next" icon="add" onPress={onNext} testID="add-next" />
          <SecondaryButton words="saved.done" onPress={onDone} testID="done" />
        </>
      }
      testID="saved"
    >
      <SuccessState words="saved.title" reference={reference} />
    </ScreenStates>
  );
}
