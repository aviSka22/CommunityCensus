import { ChoiceRows } from '@/design-system/components/choices/ChoiceRow';
import { MEETING } from '@/services/collection';

import { problemWords, StepPage, type StepProps } from './StepPage';

/** The first question of a household. Somewhere else, no location is read (PA-39). */
export function MeetingView(props: StepProps) {
  const { form, flow } = props;
  return (
    <StepPage {...props} page="meeting" title="meeting.title">
      <ChoiceRows
        label="meeting.where"
        required
        options={MEETING}
        value={form.atHome}
        onChange={flow.meetAt}
        error={problemWords(form.problems['at_home'], false)}
      />
    </StepPage>
  );
}
