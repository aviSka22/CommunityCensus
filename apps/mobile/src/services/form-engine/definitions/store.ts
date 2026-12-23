import type { Answer } from '@/network/client';
import type { Rules } from '@/services/location/rule';
import { hashOf } from '@/services/record-store/hash';
import type { Transaction } from '@/storage/database';
import type { OpenMember } from '@/storage/member-files';
import type { Clock, Sha256 } from '@/storage/ports';

import type { DefinitionStore, StoredVersion } from '../understand';

import { BUNDLED } from './bundled';

/** What the server answers when it is asked for the versions that changed after a marker. */
export type FormsPage = Answer<'get', '/v1/reference/forms'>;
type Row = FormsPage['versions'][number] & { readonly fetched_at: string | null };
type RuleRow = FormsPage['location_rules'][number];

/** The versions of the form that the file of one member holds. */
export interface HeldDefinitions extends DefinitionStore {
  /**
   * Those that a new form may be begun on. One that is only tried out is among them while the
   * member is in the test group.
   */
  versions(): readonly StoredVersion[];
  /** Any version that is held, for a form that was begun on it. */
  get(versionNo: number): StoredVersion | null;
  /**
   * Whether phones look for their location, by the ID of a district or the state. The server sends
   * these with the versions, and one marker counts the changes of both.
   */
  locationRules(): Rules;
  /** The server's number of the last change that is held here. The next question starts from it. */
  marker(): number;
  inTestGroup(): boolean;
  /** False where the file has no place for them, and the form of the app is all there is. */
  readonly canKeep: boolean;
  /**
   * Everything on the page and its marker in one transaction, or nothing of it. It fails where a
   * text is not the one that its hash is of, and where the storage does.
   */
  apply(page: FormsPage): Promise<void>;
}

export interface DefinitionParts {
  readonly member: Pick<OpenMember, 'database' | 'structure'>;
  readonly clock: Clock;
  readonly sha256: Sha256;
}

interface State {
  readonly versions: ReadonlyMap<number, StoredVersion>;
  readonly rules: Rules;
  readonly marker: number;
  readonly inTestGroup: boolean;
}

/** The first structure with the versions and their marker, and the first with the rules. */
const STRUCTURE = 3;
const WITH_RULES = 6;

/** The version that comes with the app, until the server has said when it started. */
const OF_THE_APP: Row = {
  version_no: BUNDLED.versionNo,
  status: 'published',
  starts_at: null,
  definition_text: BUNDLED.text,
  definition_hash: BUNDLED.hash,
  change_seq: 0,
  fetched_at: null,
};

/** What is no JSON is kept like any other text. This build does not understand it, and that is all. */
function parsed(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

type Told = Pick<Row, 'version_no' | 'status' | 'starts_at' | 'definition_text'>;
const versionIn = (row: Told): StoredVersion => ({
  versionNo: row.version_no,
  status: row.status,
  startsAt: row.starts_at,
  definition: parsed(row.definition_text),
});
const byNumber = (rows: readonly Told[]) =>
  rows.map((row) => [row.version_no, versionIn(row)] as const);
const byPlace = (rows: readonly Pick<RuleRow, 'area_id' | 'rule'>[]) =>
  rows.map(({ area_id, rule }) => [area_id, rule] as const);

/** As it stands now: another status or start takes the place of the one before. */
const write = (transaction: Transaction, row: Row) =>
  transaction.run(
    `INSERT INTO form_definition (version_no, status, starts_at, definition_text, definition_hash,
       change_seq, fetched_at) VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (version_no) DO UPDATE SET status = excluded.status,
       starts_at = excluded.starts_at, definition_text = excluded.definition_text,
       definition_hash = excluded.definition_hash, change_seq = excluded.change_seq,
       fetched_at = excluded.fetched_at`,
    row.version_no,
    row.status,
    row.starts_at,
    row.definition_text,
    row.definition_hash,
    row.change_seq,
    row.fetched_at,
  );

const writeRule = (transaction: Transaction, { area_id, rule, change_seq }: RuleRow) =>
  transaction.run(
    `INSERT INTO location_rule (area_id, rule, change_seq) VALUES (?, ?, ?)
     ON CONFLICT (area_id) DO UPDATE SET rule = excluded.rule, change_seq = excluded.change_seq`,
    area_id,
    rule,
    change_seq,
  );

async function read({ database, structure }: DefinitionParts['member']): Promise<State> {
  const rows = await database.all<Told>(
    'SELECT version_no, status, starts_at, definition_text FROM form_definition',
  );
  const [state] = await database.all<{ marker: number; test_group: number }>(
    'SELECT marker, test_group FROM form_state',
  );
  const rules =
    structure < WITH_RULES
      ? []
      : await database.all<RuleRow>('SELECT area_id, rule FROM location_rule');
  return {
    versions: new Map(byNumber(rows)),
    rules: new Map(byPlace(rules)),
    marker: state?.marker ?? 0,
    inTestGroup: state?.test_group === 1,
  };
}

function holding(first: State, keep: ((page: FormsPage) => Promise<void>) | null): HeldDefinitions {
  let state = first;
  return {
    versions: () =>
      [...state.versions.values()].filter((one) => one.status !== 'testing' || state.inTestGroup),
    get: (versionNo) => state.versions.get(versionNo) ?? null,
    locationRules: () => state.rules,
    marker: () => state.marker,
    inTestGroup: () => state.inTestGroup,
    canKeep: keep !== null,

    async apply(page) {
      if (keep === null) throw new Error('There is no place for a version of the form.');
      const { marker, test_group: inTestGroup, versions, location_rules: rules } = page;
      const isNews =
        versions.length + rules.length > 0 ||
        marker !== state.marker ||
        inTestGroup !== state.inTestGroup;
      if (!isNews) return;
      // Only what is on the storage is ever used.
      await keep(page);
      state = {
        ...{ marker, inTestGroup },
        versions: new Map([...state.versions, ...byNumber(versions)]),
        rules: new Map([...state.rules, ...byPlace(rules)]),
      };
    },
  };
}

/** The form of the app alone, where there is no file that can keep others. */
export const APP_FORM_ONLY: HeldDefinitions = holding(
  { versions: new Map(byNumber([OF_THE_APP])), rules: new Map(), marker: 0, inTestGroup: false },
  null,
);

/**
 * Reads what the file holds, and puts the version of the app into a file that does not have it. It
 * never fails: a file that could not be changed or read leaves the form of the app, so that a
 * household can always be written down.
 */
export async function openDefinitions(parts: DefinitionParts): Promise<HeldDefinitions> {
  const { member, clock, sha256 } = parts;
  const { database, structure } = member;
  if (structure < STRUCTURE) return APP_FORM_ONLY;

  let state: State;
  try {
    state = await read(member);
  } catch {
    return APP_FORM_ONLY;
  }
  if (!state.versions.has(OF_THE_APP.version_no)) {
    // On a full phone it is not written, and the next opening tries again.
    await database.write((transaction) => write(transaction, OF_THE_APP)).catch(() => undefined);
    const versions = new Map([...byNumber([OF_THE_APP]), ...state.versions]);
    state = { ...state, versions };
  }

  return holding(state, async (page) => {
    const { versions, location_rules: rules, marker, test_group: inTestGroup } = page;
    for (const { version_no, definition_text, definition_hash } of versions) {
      const hash = await hashOf(sha256, new TextEncoder().encode(definition_text));
      if (hash !== definition_hash) {
        throw new Error(`Version ${version_no} of the form did not come as it was sent.`);
      }
    }
    const fetchedAt = `${clock.now().toISOString().slice(0, 19)}Z`;
    await database.write(async (transaction) => {
      for (const version of versions) {
        await write(transaction, { ...version, fetched_at: fetchedAt });
      }
      // Without a place for them they are used until the app is closed. The step that makes the
      // place has them sent again.
      if (structure >= WITH_RULES) for (const rule of rules) await writeRule(transaction, rule);
      await transaction.run(
        'UPDATE form_state SET marker = ?, test_group = ?',
        marker,
        inTestGroup ? 1 : 0,
      );
    });
  });
}
