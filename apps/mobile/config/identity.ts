/**
 * The app's identity, in one place (S01).
 *
 * Placeholders until the owner decides: the permanent application ID (OQ-22, before the first
 * store upload) and the name (D17). `example.org` is reserved for examples, so no one owns it.
 */
export const APP_NAME = 'Community Census';
export const APP_SLUG = 'communitycensus';
const BASE_ID = 'org.example.communitycensus';

export const VARIANTS = ['development', 'preview', 'production'] as const;
export type Variant = (typeof VARIANTS)[number];

export interface VariantIdentity {
  /** Shown under the icon. Test variants are named so nobody mistakes them for the real app. */
  readonly name: string;
  /** Android application ID and iPhone bundle ID. Different per variant, so all three install together. */
  readonly applicationId: string;
  /** The address the phone client talks to. Always https. */
  readonly apiBaseUrl: string;
}

export const IDENTITY: Readonly<Record<Variant, VariantIdentity>> = {
  development: {
    name: `${APP_NAME} (Dev)`,
    applicationId: `${BASE_ID}.dev`,
    apiBaseUrl: 'https://api.dev.example.org',
  },
  preview: {
    name: `${APP_NAME} (Test)`,
    applicationId: `${BASE_ID}.preview`,
    apiBaseUrl: 'https://api.test.example.org',
  },
  production: {
    name: APP_NAME,
    applicationId: BASE_ID,
    apiBaseUrl: 'https://api.example.org',
  },
};

/** Reads APP_VARIANT. Unset means development; anything unknown stops the build. */
export function readVariant(value: string | undefined): Variant {
  if (value === undefined || value === '') return 'development';
  const known = VARIANTS.find((variant) => variant === value);
  if (known === undefined) {
    throw new Error(`APP_VARIANT must be one of ${VARIANTS.join(', ')}.`);
  }
  return known;
}

/** Reads BUILD_NUMBER, a whole number that only ever rises. CI sets it; 1 on a developer's machine. */
export function readBuildNumber(value: string | undefined): number {
  if (value === undefined || value === '') return 1;
  if (!/^[1-9][0-9]{0,8}$/.test(value)) {
    throw new Error('BUILD_NUMBER must be a whole number of 1 or more.');
  }
  return Number(value);
}
