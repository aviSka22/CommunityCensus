import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { withAndroidManifest, withDangerousMod, type ConfigPlugin } from 'expo/config-plugins';

import { DEVELOPERS_MACHINE, type Variant } from '../config/identity.ts';

const NAME = 'network_trust';
const AUTHORITY = 'test_authority';

export interface NetworkTrust {
  readonly variant: Variant;
  /** A certificate authority of a test, as a PEM file. For a preview build only (PA-49). */
  readonly testAuthority: string | undefined;
}

/** What Android lets the app talk to, beyond its own rule: https to servers the system trusts. */
export function networkRules({ variant, testAuthority }: NetworkTrust): string | null {
  if (testAuthority !== undefined && variant !== 'preview') {
    throw new Error('TEST_AUTHORITY is for a preview build only.');
  }
  if (testAuthority !== undefined) {
    return `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
  <base-config cleartextTrafficPermitted="false">
    <trust-anchors>
      <certificates src="system" />
      <certificates src="@raw/${AUTHORITY}" />
    </trust-anchors>
  </base-config>
</network-security-config>
`;
  }
  if (variant === 'development') {
    const hosts = DEVELOPERS_MACHINE.map(
      (host) => `    <domain includeSubdomains="false">${host}</domain>`,
    ).join('\n');
    return `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
  <domain-config cleartextTrafficPermitted="true">
${hosts}
  </domain-config>
</network-security-config>
`;
  }
  return null;
}

/**
 * Writes those rules into the Android project. A production build gets none, so it keeps the
 * system's own: no clear text, and the system's authorities only (the release checks of S29).
 * An iPhone simulator is given the test authority by its own command, `tools/phone/ios-smoke`.
 */
const withNetworkTrust: ConfigPlugin<NetworkTrust> = (config, trust) => {
  const rules = networkRules(trust);
  if (rules === null) return config;
  const withRules = withAndroidManifest(config, (mod) => {
    for (const application of mod.modResults.manifest.application ?? []) {
      application.$['android:networkSecurityConfig'] = `@xml/${NAME}`;
    }
    return mod;
  });
  return withDangerousMod(withRules, [
    'android',
    (mod) => {
      const resources = path.join(mod.modRequest.platformProjectRoot, 'app/src/main/res');
      const put = (folder: string) => {
        mkdirSync(path.join(resources, folder), { recursive: true });
        return path.join(resources, folder);
      };
      writeFileSync(path.join(put('xml'), `${NAME}.xml`), rules);
      if (trust.testAuthority !== undefined) {
        copyFileSync(trust.testAuthority, path.join(put('raw'), `${AUTHORITY}.pem`));
      }
      return mod;
    },
  ]);
};

export default withNetworkTrust;
