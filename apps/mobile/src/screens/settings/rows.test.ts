/** The rows that a build shows, which says this of itself. */
function rowsIn(extra: object) {
  let shown: readonly { readonly id: string; readonly href: unknown }[] = [];
  jest.isolateModules(() => {
    jest.doMock('expo-constants', () => ({ expoConfig: { extra } }));
    const { SETTINGS_ROWS } = jest.requireActual<typeof import('./rows')>('./rows');
    shown = SETTINGS_ROWS.filter((row) => row.isShown());
  });
  return shown.map(({ id, href }) => ({ id, href }));
}

const OF_EVERY_BUILD = [
  { id: 'language', href: '/settings/language' },
  { id: 'theme-text-size', href: '/settings/theme-text-size' },
  { id: 'app-lock', href: '/settings/app-lock' },
];

it('Settings has a row for each page that there is, in the order of the screen map', () => {
  const apiBaseUrl = 'https://census.example';
  expect(rowsIn({ variant: 'preview', apiBaseUrl, testPage: '/self-check' })).toEqual([
    ...OF_EVERY_BUILD,
    { id: 'test-page', href: '/self-check' },
  ]);
  expect(rowsIn({ variant: 'production' })).toEqual(OF_EVERY_BUILD);
});
