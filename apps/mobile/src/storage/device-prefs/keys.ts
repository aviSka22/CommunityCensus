/**
 * Every setting and flag of the phone itself, with the values it may take; the first is the
 * default. No personal data, ever: the file is not encrypted, and it is read before sign-in.
 * A stage that adds one adds its line here and its module to the lint rule's list
 * (eslint/boundaries.mjs).
 */
export const PREFERENCES = {
  language: ['kn', 'en'],
  /** Whether the language is the member's choice yet: until it is, only Welcome opens (S05). */
  languageChosen: ['no', 'yes'],
  /** Whether the server has yet to hear of a language that was chosen in Settings (S18). */
  languageUnsent: ['no', 'yes'],
  theme: ['light', 'dark', 'phone'],
  textSize: ['normal', 'large', 'extraLarge'],
  /** Whether the system was told to ask for the location. It is told once on a phone (S15). */
  locationAsked: ['no', 'yes'],
} as const satisfies Readonly<Record<string, readonly [string, ...string[]]>>;

export type PreferenceKey = keyof typeof PREFERENCES;
/** How the app looks and speaks. */
export type Appearance = Pick<Preferences, 'language' | 'theme' | 'textSize'>;
export type Preferences = { readonly [K in PreferenceKey]: (typeof PREFERENCES)[K][number] };

export const DEFAULTS = Object.fromEntries(
  Object.entries(PREFERENCES).map(([key, values]) => [key, values[0]]),
) as unknown as Preferences;

/** Takes what the file says where it makes sense, and the default everywhere else. */
export function readPreferences(content: string | null): Preferences | null {
  let said: unknown;
  try {
    said = JSON.parse(content ?? '');
  } catch {
    return null;
  }
  if (typeof said !== 'object' || said === null || Array.isArray(said)) return null;
  const known = Object.entries(said).filter(([key, value]) =>
    (PREFERENCES as Readonly<Record<string, readonly unknown[]>>)[key]?.includes(value),
  );
  return { ...DEFAULTS, ...(Object.fromEntries(known) as Partial<Preferences>) };
}
