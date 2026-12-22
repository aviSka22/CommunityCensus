const INDIAN_TIME_MS = (5 * 60 + 30) * 60 * 1000;

/** The moment shifted, so that its UTC parts are the parts in India, whatever the phone's zone. */
export const inIndia = (moment: Date): Date => new Date(moment.getTime() + INDIAN_TIME_MS);
