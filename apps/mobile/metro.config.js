const path = require('node:path');

const { getDefaultConfig } = require('expo/metro-config');

/**
 * What only a test build holds: the gallery, the Form preview, the capture route, the self-check
 * screen, the pages that fill a form and that try a confirmation, and the layout probe. For a
 * production build these folders do not exist, so no route leads to them, and code of the app that
 * imports one of them by mistake does not build at all.
 */
const TEST_BUILDS_ONLY = [
  'app/(dev)',
  'src/dev/capture',
  'src/dev/fill',
  'src/dev/form-preview',
  'src/dev/gallery',
  'src/dev/self-check',
  'src/dev/step-up',
  'src/design-system/probe',
];
/** `x.test-build.ts` stands in the place of `x.ts` in a test build, and nowhere else. */
const IN_ITS_PLACE = 'test-build.ts';

const quoted = (text) => text.replaceAll(/[\\^$.*+?()[\]{}|]/g, String.raw`\$&`);
const folderPattern = (folder) =>
  new RegExp(`^${quoted(path.join(__dirname, ...folder.split('/')) + path.sep)}`);

const config = getDefaultConfig(__dirname);
// What the app and the server share.
config.watchFolders = [...config.watchFolders, path.join(__dirname, '../../data/reference')];

if (process.env.APP_VARIANT === 'production') {
  const blocked = [config.resolver.blockList ?? []].flat();
  config.resolver.blockList = [
    ...blocked,
    ...TEST_BUILDS_ONLY.map(folderPattern),
    new RegExp(`\\.${quoted(IN_ITS_PLACE)}$`),
  ];
} else {
  config.resolver.sourceExts = [IN_ITS_PLACE, ...config.resolver.sourceExts];
  // The synthetic households that `src/dev/fill` puts into the form.
  config.watchFolders.push(path.join(__dirname, '../../tools/synthetic'));
}

module.exports = config;
