/**
 * No over-the-air updates (PA-46, ADR-0051): every change to the app reaches a phone in a store
 * build. This looks for an update client wherever one could slip in, and returns what it found.
 */
const UPDATE_PACKAGE = 'expo-updates';
const NATIVE_UPDATE_KEY = /^(expo\.modules\.updates\.|EXUpdates)/;
const CONFIG_KEYS = ['updates', 'runtimeVersion'] as const;

export interface Lockfile {
  packages?: Record<string, unknown>;
}

export interface PackageManifest {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
}

function findNativeKeys(value: unknown, found: Set<string>): void {
  if (Array.isArray(value)) {
    value.forEach((item) => findNativeKeys(item, found));
    return;
  }
  if (typeof value === 'string') {
    if (NATIVE_UPDATE_KEY.test(value)) found.add(value);
    return;
  }
  if (typeof value === 'object' && value !== null) {
    for (const [key, item] of Object.entries(value)) {
      if (NATIVE_UPDATE_KEY.test(key)) found.add(key);
      findNativeKeys(item, found);
    }
  }
}

export function findUpdateClientInPackages(
  manifest: PackageManifest,
  lockfile: Lockfile,
): string[] {
  const found: string[] = [];
  if (UPDATE_PACKAGE in { ...manifest.dependencies, ...manifest.devDependencies }) {
    found.push(`package.json: ${UPDATE_PACKAGE}`);
  }
  for (const installed of Object.keys(lockfile.packages ?? {})) {
    if (installed.endsWith(`node_modules/${UPDATE_PACKAGE}`)) found.push(`lockfile: ${installed}`);
  }
  return found;
}

/** `config` is the resolved app configuration, with the native files it would generate. */
export function findUpdateSettings(config: Record<string, unknown>): string[] {
  const found = CONFIG_KEYS.filter((key) => key in config).map((key) => `config: ${key}`);
  for (const platform of ['android', 'ios'] as const) {
    const section = config[platform];
    if (typeof section === 'object' && section !== null && 'runtimeVersion' in section) {
      found.push(`config: ${platform}.runtimeVersion`);
    }
  }
  const native = new Set<string>();
  findNativeKeys(config['_internal'], native);
  return [...found, ...[...native].map((key) => `native: ${key}`)];
}
