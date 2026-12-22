import { MainButton, SecondaryButton } from '@/design-system/components/actions/buttons';
import { InSight } from '@/design-system/components/structure/InSight';
import { TopBar } from '@/design-system/components/structure/TopBar';
import { ScreenStates } from '@/design-system/states/ScreenStates';
import { SuccessState } from '@/design-system/states/SuccessState';
import { useAppearance } from '@/design-system/theme/appearance';
import type { CollectionState } from '@/services/collection';

export interface SavedViewProps {
  /** Given by the store, so it is there only when the household is. */
  readonly saved: NonNullable<CollectionState['saved']>;
  readonly offline: boolean;
  readonly onNext: () => void;
  readonly onDone: () => void;
}

/** One object, so that the page is moved once and not each time it is drawn. */
const ITS_WORDS = {};

/** The household is on the phone. Nothing here changes it or takes it away again. */
export function SavedView({ saved, offline, onNext, onDone }: SavedViewProps) {
  const { reference, ownCount } = saved;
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
        <SuccessState
          words="saved.title"
          lines={[
            'saved.thanks',
            // The household is safe, whether or not the others could be counted.
            ...(ownCount === null ? [] : [{ key: 'saved.own_count' as const, count: ownCount }]),
          ]}
          reference={reference}
          detail={offline ? 'saved.will_send' : undefined}
        />
      </InSight>
    </ScreenStates>
  );
}
