import { requireOptionalNativeModule } from 'expo';

interface ProcessStart {
  sinceStart(): number | null;
}

/**
 * Milliseconds since the phone started the app's process. Null where an iPhone had started it ahead
 * of the person, and in a build that lacks this module.
 */
export const sinceProcessStart = (): number | null =>
  requireOptionalNativeModule<ProcessStart>('ProcessStart')?.sinceStart() ?? null;
