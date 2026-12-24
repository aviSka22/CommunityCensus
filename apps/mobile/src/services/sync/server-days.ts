/** Of Secured households the server is asked so many days later, whatever else it says. */
export const LEAST_TRIM_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;
/** The one form in which the server writes a time. The database compares two of them as texts. */
const SERVER_TIME = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{6}Z$/;

/** So many days after a time of the server, to its last decimal. Null where that is no such time. */
export function daysAfter(time: string, days: number): string | null {
  if (!SERVER_TIME.test(time)) return null;
  const day = new Date(Date.parse(time.slice(0, 10)) + days * DAY_MS);
  if (Number.isNaN(day.getTime())) return null;
  const later = `${day.toISOString().slice(0, 10)}${time.slice(10)}`;
  return later > time ? later : null;
}
