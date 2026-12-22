/**
 * The plural rule of each language, for whole numbers (Unicode CLDR 48: en "i = 1", kn "i = 0 or
 * n = 1"). Bundled, because the engine's own support is not documented (ADR-0032).
 */
export const pluralForm = {
  en: (count: number) => (count === 1 ? 'one' : 'other'),
  kn: (count: number) => (count === 0 || count === 1 ? 'one' : 'other'),
} as const;
