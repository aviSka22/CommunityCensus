import { MainButton, SecondaryButton } from '@/design-system/components/actions/buttons';
import { InSight } from '@/design-system/components/structure/InSight';
import { TopBar } from '@/design-system/components/structure/TopBar';
import { ScreenStates } from '@/design-system/states/ScreenStates';
import { SuccessState } from '@/design-system/states/SuccessState';
import { useAppearance } from '@/design-system/theme/appearance';

export interface SavedViewProps {
  /** Given by the store, so it is there only when the household is. */
  readonly reference: string;
  readonly offline: boolean;
  readonly onNext: () => void;
  readonly onDone: () => void;
}

/** One object, so that the page is moved once and not each time it is drawn. */
const ITS_WORDS = {};

export function SavedView({ reference, offline, onNext, onDone }: SavedViewProps) {
  // Above the largest in-app size the strip that says there is no network fills a small phone, and
  // nothing would say that the family is saved. The page then opens below it, on its own words.
  const { stacks } = useAppearance();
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
      <InSight look={stacks ? ITS_WORDS : null}>
        <SuccessState words="saved.title" reference={reference} />
      </InSight>
    </ScreenStates>
  );
}
