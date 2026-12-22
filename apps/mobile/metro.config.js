const path = require('node:path');

const { getDefaultConfig } = require('expo/metro-config');

/**
 * What only a test build holds: the gallery, the Form preview, the capture route, the self-check
 * screen, the page that fills a form, and the layout probe. For a production build these folders do
 * not exist, so no route leads to them, and code of the app that imports one of them by mistake
 * does not build at all.
 */
const TEST_BUILDS_ONLY = [
  'app/(dev)',
  'src/dev/capture',
  'src/dev/fill',
  'src/dev/form-preview',
  'src/dev/gallery',
  'src/dev/self-check',
  'src/design-system/probe',
];

const folderPattern = (folder) => {
  const whole = path.join(__dirname, ...folder.split('/')) + path.sep;
  return new RegExp(`^${whole.replaceAll(/[\\^$.*+?()[\]{}|]/g, String.raw`\$&`)}`);
};

const config = getDefaultConfig(__dirname);
// What the app and the server share.
config.watchFolders = [...config.watchFolders, path.join(__dirname, '../../data/reference')];

if (process.env.APP_VARIANT === 'production') {
  const blocked = [config.resolver.blockList ?? []].flat();
  config.resolver.blockList = [...blocked, ...TEST_BUILDS_ONLY.map(folderPattern)];
} else {
  // The synthetic households that `src/dev/fill` puts into the form.
  config.watchFolders.push(path.join(__dirname, '../../tools/synthetic'));
}

module.exports = config;
