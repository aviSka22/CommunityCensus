import type { SoftProblem } from '@/services/form-engine';

import { MainButton } from '../components/actions/buttons';
import { Banner } from '../components/feedback/Banner';
import { BottomSheet } from '../components/structure/BottomSheet';

export interface SoftCheckSheetProps {
  /** The sheet is open while there are any. */
  readonly problems: readonly SoftProblem[];
  /** All of them at once, with one tap. */
  readonly onPass: () => void;
  /** Back to the page, to look at the answers. */
  readonly onClose: () => void;
}

/** What may be right but is worth a second look. It never keeps anyone from going on. */
export function SoftCheckSheet({ problems, onPass, onClose }: SoftCheckSheetProps) {
  return (
    <BottomSheet
      open={problems.length > 0}
      title="form.please_check"
      onClose={onClose}
      action={<MainButton words="form.continue_anyway" onPress={onPass} testID="continue-anyway" />}
      testID="soft-checks"
    >
      {problems.map(({ code, about, words }) => (
        <Banner key={`${code} ${about}`} kind="waiting" words={words} testID={`soft-${code}`} />
      ))}
    </BottomSheet>
  );
}
