import { FormPage } from './FormPage';
import type { StepProps } from './StepPage';

/** The questions about the family, in one scroll; the optional ones last. */
export const HouseholdView = (props: StepProps) => <FormPage {...props} title="household.title" />;

/** What the data team has added to them. Left out while it has added nothing. */
export const AddedView = (props: StepProps) => (
  <FormPage {...props} title="household.added_title" />
);
