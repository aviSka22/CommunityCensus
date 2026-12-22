import { createTiming } from '@/services/collection/timing';

/**
 * How long a step of the Form preview takes to change. In memory only, like the form itself. The
 * self-check screen shows it; the reference phone decides, with a family of 12 in the form (S11).
 */
export const stepTiming = createTiming(() => performance.now());
