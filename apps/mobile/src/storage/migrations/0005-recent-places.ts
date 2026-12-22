import type { Step } from './runner';

/**
 * The villages that the member has chosen, so that those of a taluk stand first when they look for
 * one there again. A help and no record of anything: the database refuses no change of it.
 */
export const recentPlaces: Step = {
  to: 5,
  statements: [
    `CREATE TABLE place_recent (
      area_id TEXT PRIMARY KEY CHECK (area_id <> ''),
      taluk_id TEXT NOT NULL,
      used_at TEXT NOT NULL
    ) STRICT`,
  ],
};
