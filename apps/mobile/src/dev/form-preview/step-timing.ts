import { createTiming, median } from '@/services/collection/timing';

/** How long a step of the Form preview takes to change. In memory only, like the form itself. */
export const stepTiming = createTiming(() => performance.now());

/** For the self-check screen. The reference phone decides, with a family of 12 in the form (S11). */
export function stepLine(): readonly [string, string] {
  const { step } = stepTiming.taken();
  return [
    'timing-preview-step',
    `Form preview, step: ${median(step) ?? '-'} ms, median of ${step.length}`,
  ];
}
