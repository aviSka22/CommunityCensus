import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { withAndroidManifest, withDangerousMod, type ConfigPlugin } from 'expo/config-plugins';

/** Every place an app can keep files in, as Android's own reader of these rules knows them. */
const PLACES = [
  'root',
  'file',
  'database',
  'sharedpref',
  'external',
  'device_root',
  'device_file',
  'device_database',
  'device_sharedpref',
];
const NOTHING = PLACES.map((place) => `<exclude domain="${place}" path="." />`).join('\n    ');

// Android's lint knows an older list of places than Android does, and would refuse the build.
// What is built is checked more strictly by tools/checks/backup-exclusion.
const HEAD = `<?xml version="1.0" encoding="utf-8"?>`;
const LINT = `xmlns:tools="http://schemas.android.com/tools" tools:ignore="FullBackupContent"`;

const FILES = {
  // Android 11 and before.
  no_backup: `${HEAD}
<full-backup-content ${LINT}>
    ${NOTHING}
</full-backup-content>
`,
  // Android 12 and later. A kind of backup with no section here would take everything.
  no_extraction: `${HEAD}
<data-extraction-rules ${LINT}>
  <cloud-backup>
    ${NOTHING}
  </cloud-backup>
  <device-transfer>
    ${NOTHING}
  </device-transfer>
</data-extraction-rules>
`,
};

/**
 * Nothing of this app goes into a backup or to another phone. `allowBackup` alone is not enough:
 * on phones of some makers it does not stop a transfer from one phone to the next.
 */
const withNoBackup: ConfigPlugin = (config) => {
  const withRules = withAndroidManifest(config, (mod) => {
    for (const application of mod.modResults.manifest.application ?? []) {
      application.$['android:allowBackup'] = 'false';
      application.$['android:fullBackupContent'] = '@xml/no_backup';
      application.$['android:dataExtractionRules'] = '@xml/no_extraction';
    }
    return mod;
  });
  return withDangerousMod(withRules, [
    'android',
    (mod) => {
      const folder = path.join(mod.modRequest.platformProjectRoot, 'app/src/main/res/xml');
      mkdirSync(folder, { recursive: true });
      for (const [name, rules] of Object.entries(FILES)) {
        writeFileSync(path.join(folder, `${name}.xml`), rules);
      }
      return mod;
    },
  ]);
};

export default withNoBackup;
