import { ChoiceRows } from '@/design-system/components/choices/ChoiceRow';
import type { Words } from '@/i18n';
import { AT_HOME, type CollectionState } from '@/services/collection';

import { StepPage, type StepProps } from './StepPage';

const PLACES = [
  { id: 'yes', words: 'meeting.home' },
  { id: 'no', words: 'meeting.elsewhere' },
] as const;

/** Where the family is met, for Review. */
export const metWords = ({ atHome }: Pick<CollectionState, 'atHome'>): Words =>
  PLACES.find(({ id }) => id === atHome)?.words ?? 'glossary.not_answered';

/** The first question of a household. Somewhere else, no location is read (PA-39). */
export function MeetingView(props: StepProps) {
  const { atHome, problems } = props.form;
  return (
    <StepPage {...props} title="meeting.title">
      <ChoiceRows
        label="meeting.where"
        required
        options={PLACES}
        value={atHome}
        onChange={props.flow.meetAt}
        error={problems.find(({ question }) => question === AT_HOME)?.words}
      />
    </StepPage>
  );
}
