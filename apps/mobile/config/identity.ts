/**
 * The app's identity, in one place (S01).
 *
 * Placeholders until the owner decides: the permanent application ID (OQ-22, before the first
 * store upload) and the name (D17). `example.org` is reserved for examples, so no one owns it.
 */
export const APP_NAME = 'Community Census';
export const APP_SLUG = 'communitycensus';
const BASE_ID = 'org.example.communitycensus';

/**
 * Where a newer app is found, until the server has said it (S29). A placeholder like the ID above:
 * the stores name an app by its permanent ID.
 */
export const STORE_URL = 'https://example.org/communitycensus';

export const VARIANTS = ['development', 'preview', 'production'] as const;
export type Variant = (typeof VARIANTS)[number];

export interface VariantIdentity {
  /** Shown under the icon. Test variants are named so nobody mistakes them for the real app. */
  readonly name: string;
  /** Android application ID and iPhone bundle ID. Different per variant, so all three install together. */
  readonly applicationId: string;
  /** The address the phone client talks to, unless a test build is given another. */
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

/** How an emulator (10.0.2.2) and a simulator name the machine that they run on. */
export const DEVELOPERS_MACHINE = ['10.0.2.2', 'localhost'] as const;

const SECURE_ADDRESS = /^https:\/\/[a-z0-9.-]+(:[0-9]+)?$/;
const PLAIN_ADDRESS = new RegExp(
  `^http://(${DEVELOPERS_MACHINE.map((host) => host.replaceAll('.', String.raw`\.`)).join('|')})(:[0-9]+)?$`,
);

/**
 * The address of the census server for a build (S05). Always https; only a development build may
 * talk in clear text, and only to the developer's own machine. A test build can be made for
 * another address, by API_BASE_URL; the real app cannot.
 */
export function readApiBaseUrl(variant: Variant, asked: string | undefined): string {
  const { apiBaseUrl } = IDENTITY[variant];
  if (asked === undefined || asked === '' || asked === apiBaseUrl) return apiBaseUrl;
  if (variant === 'production') throw new Error('API_BASE_URL is for test builds only.');
  const plain = variant === 'development' && PLAIN_ADDRESS.test(asked);
  if (!plain && !SECURE_ADDRESS.test(asked)) {
    throw new Error('API_BASE_URL must be https, with nothing after the host and port.');
  }
  return asked;
}

/**
 * Whether the build carries the database's cipher. Only a test build can be made without one, by
 * WITHOUT_CIPHER, and only to prove that such a build collects nothing (S06).
 */
export function readHasCipher(variant: Variant, without: string | undefined): boolean {
  if (without === undefined || without === '') return true;
  if (without !== 'yes' || variant !== 'preview') {
    throw new Error('WITHOUT_CIPHER=yes is for the preview variant only.');
  }
  return false;
}

/** Reads BUILD_NUMBER, a whole number that only ever rises. CI sets it; 1 on a developer's machine. */
export function readBuildNumber(value: string | undefined): number {
  if (value === undefined || value === '') return 1;
  if (!/^[1-9][0-9]{0,8}$/.test(value)) {
    throw new Error('BUILD_NUMBER must be a whole number of 1 or more.');
  }
  return Number(value);
}
