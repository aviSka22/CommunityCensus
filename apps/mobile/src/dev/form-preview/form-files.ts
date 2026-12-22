/// <reference types="expo/types/metro-require" />

/**
 * Every version of the form that stands in the repository, by the name of its file. They are found
 * when the app is built, so that a new version is drawn with no other change (PA-52).
 */
const files = require.context(
  '../../../../../data/reference/forms',
  false,
  /^\.\/form-v\d+\.json$/,
);

export const formFiles: Readonly<Record<string, unknown>> = Object.fromEntries(
  files.keys().map((file) => [file.slice('./'.length, -'.json'.length), files<unknown>(file)]),
);
