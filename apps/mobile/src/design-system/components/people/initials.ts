/** Signs that belong to the letter before them: Kannada and the other Indian scripts, and accents. */
const SIGN =
  /[\u0300-\u036F\u0900-\u0903\u093A-\u093C\u093E-\u094F\u0B82\u0BBE-\u0BCD\u0C00-\u0C04\u0C3C\u0C3E-\u0C56\u0C81-\u0C83\u0CBC\u0CBE-\u0CD6\u0CE2\u0CE3\u0D00-\u0D03\u0D3E-\u0D4D]/;
/** After one of these the next letter is written under or into this one. */
const JOINS = /[\u094D\u0C4D\u0CCD\u0D4D]/;
const JOINERS = /[\u200C\u200D]/;

/** The first whole written letter, so that ಸ್ತ್ರೀ is never cut to ಸ. */
export function firstLetter(word: string): string {
  let letter = '';
  let joins = false;
  for (const sign of word) {
    const belongs = letter === '' || joins || SIGN.test(sign) || JOINERS.test(sign);
    if (!belongs) break;
    joins = JOINS.test(sign) || (joins && JOINERS.test(sign));
    letter += sign;
  }
  return letter;
}

/** The first letters of the first two words of a name. */
export function initialsOf(name: string): string {
  return name.trim().split(/\s+/).slice(0, 2).map(firstLetter).join(' ');
}
