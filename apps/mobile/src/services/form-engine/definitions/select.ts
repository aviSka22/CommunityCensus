import type { DefinitionStore, StoredVersion } from '../understand';

const hasStarted = ({ status, startsAt }: StoredVersion, now: Date) =>
  status === 'testing' ||
  (status === 'published' && startsAt !== null && Date.parse(startsAt) <= now.getTime());

/**
 * The version for a form that is begun now: the newest one that has started. Where there is none,
 * as on a phone whose clock is years behind, it is the oldest one. Version 1 comes with the app, so
 * a form never keeps anyone from collecting.
 *
 * This is the one rule by which a version is chosen. `usableVersion` asks it for those that this
 * build understands.
 */
export function versionForNewForm(store: DefinitionStore, now: Date): StoredVersion | undefined;
export function versionForNewForm<Usable extends StoredVersion>(
  store: DefinitionStore,
  now: Date,
  isUsable: (version: StoredVersion) => version is Usable,
): Usable | undefined;
export function versionForNewForm(
  store: DefinitionStore,
  now: Date,
  isUsable: (version: StoredVersion) => boolean = () => true,
): StoredVersion | undefined {
  const oldestFirst = [...store.versions()].sort((a, b) => a.versionNo - b.versionNo);
  // The newest first, so that no older one is looked at in vain.
  const started = oldestFirst.filter((version) => hasStarted(version, now)).reverse();
  return started.find(isUsable) ?? oldestFirst.find(isUsable);
}
